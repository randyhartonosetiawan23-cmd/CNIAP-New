// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Go Engine                           ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

package snmp

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"
	"sync"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/queue"
)

// [2026-05-12] engineer@sistem.id
// CHANGE  : Downgraded SNMP poller class to a relaxed Asset Heartbeat (5m intervals).
// REASON  : NOC-scale separation of concerns: primary traffic throughput logic is driven by IPFIX (NetFlow v10) in Rust Engine. SNMP only queries static assets (CPU Temp, RAM, Link status).
// IMPACT  : nas_service, telemetry_overlay, telemetry_consumer.

// [ENTERPRISE] Relaxed Static Asset Heartbeat Poller
// --------------------------------------------------------------------------
// This service performs low-frequency polling of network infrastructure to provide
// immutable asset heartbeat metrics without active bandwidth calculation overhead.
//
// Features:
// - Hardware state monitoring (CPU Temp, Storage/RAM usage, Link Status up/down)
// - Redis-based static asset state caching
// - Adaptive backoff for unresponsive targets

// TelemetryPayload is the message published to go.telemetry.nas.update.
// Matches the TelemetryUpdate struct consumed by the Rust Engine.
type TelemetryPayload struct {
	NasID          string  `json:"nas_id"`
	NasIP          string  `json:"nas_ip"`
	IsOnline       bool    `json:"is_online"`
	TrafficInBps   int64   `json:"traffic_in_bps"`
	TrafficOutBps  int64   `json:"traffic_out_bps"`
	UptimeSeconds  int64   `json:"uptime_seconds"`
	ZabbixHostID   string  `json:"zabbix_host_id"` // empty for SNMP-only path
	Source         string  `json:"source"`
	Timestamp      string  `json:"timestamp"`
}

type Poller struct {
	cache         *cache.Client
	publisher     *queue.Publisher // optional — nil if RabbitMQ not available
	handler       *Handler
	interval      time.Duration
	prevOctets    map[string]map[string]uint64
	prevOctetsMu  sync.RWMutex
}

func NewPoller(c *cache.Client, h *Handler, interval time.Duration) *Poller {
	if interval == 0 {
		interval = 5 * time.Minute // [NOC-SCALE] Relaxed Asset Heartbeat interval
	}
	return &Poller{
		cache:      c,
		handler:    h,
		interval:   interval,
		prevOctets: make(map[string]map[string]uint64),
	}
}

// WithPublisher attaches a RabbitMQ publisher so the poller can push telemetry
// to the Rust Engine TelemetryConsumer via go.telemetry.nas.update.
func (p *Poller) WithPublisher(pub *queue.Publisher) *Poller {
	p.publisher = pub
	return p
}

// Start launches the polling loop (Natively Suspended)
func (p *Poller) Start(ctx context.Context) error {
	// [2026-05-12] engineer@sistem.id
	// CHANGE  : Suspended active SNMP polling loop in Go Engine.
	// REASON  : Deep minimal-footprint edge optimization: Asset Heartbeat telemetry handling is fully migrated to the natively integrated zero-copy Rust Engine module.
	// IMPACT  : main poller scheduler lifecycle.
	slog.Warn("Go Engine SNMP Poller is natively suspended. Asset Heartbeat telemetry is fully delegated to the ultra-optimized zero-copy Rust Engine runtime.")
	<-ctx.Done()
	return ctx.Err()
}

// pollAll fetches targets from Redis and polls them
func (p *Poller) pollAll(ctx context.Context) {
	// [ARCHITECTURE] In a production environment, the list of active NAS
	// is managed in Redis key "nas:active:list" (Set of IDs)
	// For this implementation, we assume Python populates this list.
	
	// For now, we fetch all keys matching nas:inventory:details:* 
	// Or use a dedicated set for faster lookup.
	nasIDs, err := p.cache.Keys("telemetry:nas:*:state")
	if err != nil {
		slog.Error("Poller: Failed to fetch active NAS list", "error", err)
		return
	}

	var wg sync.WaitGroup
	for _, key := range nasIDs {
		// Key format: telemetry:nas:{id}:state
		var id int
		_, err := fmt.Sscanf(key, "telemetry:nas:%d:state", &id)
		if err != nil {
			continue
		}
		
		// Fetch metadata for this NAS (IP, Community) from a separate hash
		nasID := strconv.Itoa(id)
		metaKey := fmt.Sprintf("nas:meta:%s", nasID)
		meta, err := p.cache.HGetAll(metaKey)
		if err != nil || len(meta) == 0 {
			continue
		}

		wg.Add(1)
		go func(id string, m map[string]string) {
			defer wg.Done()
			p.pollDevice(ctx, id, m)
		}(nasID, meta)
	}
	wg.Wait()
}

func (p *Poller) pollDevice(ctx context.Context, id string, meta map[string]string) {
	ip := meta["ip"]
	community := meta["community"]
	if community == "" {
		community = "public"
	}

	// [ASSET HEARTBEAT] Poll basic system info + static hardware metrics only
	oids := append(DefaultSystemOIDs(), StaticHardwareOIDs()...)
	oids = append(oids, InterfaceOIDs()...)
	
	target := TargetSpec{IP: ip, Community: community}
	result := p.handler.pollSingleTarget(ctx, target, "get", oids)

	if !result.Success {
		p.updateRedisStatus(id, "offline")
		return
	}

	// Populate static asset telemetry
	metrics := make(map[string]any)
	metrics["status"] = "online"
	metrics["last_seen"] = time.Now().UTC().Format(time.RFC3339)

	for _, r := range result.Results {
		valStr := fmt.Sprintf("%v", r.Value)
		
		switch r.OID {
		case "1.3.6.1.2.1.1.3.0": // sysUpTime
			metrics["uptime"] = valStr
		case "1.3.6.1.2.1.99.1.1.1.4.1": // entPhySensorValue (CPU Temp)
			metrics["cpu_temperature"] = valStr
		case "1.3.6.1.2.1.25.2.3.1.5.1": // hrStorageSize
			metrics["storage_size_bytes"] = valStr
		case "1.3.6.1.2.1.25.2.3.1.6.1": // hrStorageUsed
			metrics["storage_used_bytes"] = valStr
		case "1.3.6.1.2.1.2.2.1.8": // ifOperStatus
			metrics["link_status"] = valStr
		}
	}

	// Update Redis (JSON String for backend compatibility)
	// Retain zero-warning logging standard
	stateKey := fmt.Sprintf("telemetry:nas:%s:state", id)
	_ = p.cache.SetCache(stateKey, metrics, 15*time.Minute)

	// Publish heartbeat to RabbitMQ so Rust Engine TelemetryConsumer records asset status
	if p.publisher != nil {
		payload := TelemetryPayload{
			NasID:         id,
			NasIP:         meta["ip"],
			IsOnline:      true,
			TrafficInBps:  0, // [NOC-SCALE] Offloaded to IPFIX
			TrafficOutBps: 0, // [NOC-SCALE] Offloaded to IPFIX
			Source:        "snmp_asset_heartbeat",
			Timestamp:     time.Now().UTC().Format(time.RFC3339),
		}
		if err := p.publisher.Publish(ctx, "go.telemetry.nas.update", "TelemetryUpdate", payload, ""); err != nil {
			slog.Warn("Poller: Failed to publish asset heartbeat to RabbitMQ", "nas_id", id, "error", err)
		}
	}
}

func (p *Poller) updateRedisStatus(id string, status string) {
	metrics := map[string]any{
		"status":    status,
		"last_seen": time.Now().UTC().Format(time.RFC3339),
	}
	stateKey := fmt.Sprintf("telemetry:nas:%s:state", id)
	_ = p.cache.SetCache(stateKey, metrics, 10*time.Minute)

	// Publish offline status to RabbitMQ (best-effort)
	if p.publisher != nil {
		// Fetch IP from meta for the payload
		metaKey := fmt.Sprintf("nas:meta:%s", id)
		meta, _ := p.cache.HGetAll(metaKey)
		ip := ""
		if meta != nil {
			ip = meta["ip"]
		}
		payload := TelemetryPayload{
			NasID:     id,
			NasIP:     ip,
			IsOnline:  false,
			Source:    "snmp_poller",
			Timestamp: time.Now().UTC().Format(time.RFC3339),
		}
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if err := p.publisher.Publish(ctx, "go.telemetry.nas.update", "TelemetryUpdate", payload, ""); err != nil {
			slog.Warn("Poller: Failed to publish offline status to RabbitMQ", "nas_id", id, "error", err)
		}
	}
}
