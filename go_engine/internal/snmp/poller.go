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

// [ENTERPRISE] High-Frequency SNMP Poller
// --------------------------------------------------------------------------
// This service performs continuous polling of network infrastructure to provide
// sub-10s refresh rates for the NOC dashboard.
//
// Features:
// - Automatic throughput calculation (bps)
// - Redis-based state sharing
// - RabbitMQ publish for Rust Engine TelemetryConsumer
// - Concurrent device polling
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
		interval = 10 * time.Second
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

// Start launches the polling loop
func (p *Poller) Start(ctx context.Context) error {
	slog.Info("Starting high-frequency SNMP poller", "interval", p.interval)
	ticker := time.NewTicker(p.interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			p.pollAll(ctx)
		}
	}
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

	// [PERF] Poll basic metrics + interface traffic
	oids := append(DefaultSystemOIDs(), InterfaceOIDs()...)
	
	target := TargetSpec{IP: ip, Community: community}
	result := p.handler.pollSingleTarget(ctx, target, "get", oids)

	if !result.Success {
		p.updateRedisStatus(id, "offline")
		return
	}

	// [CALCULATION] Parse octets for speed calculation
	metrics := make(map[string]any)
	metrics["status"] = "online"
	metrics["last_seen"] = time.Now().UTC().Format(time.RFC3339)

	var currentIn, currentOut uint64
	var sysUptime string
	for _, r := range result.Results {
		valStr := fmt.Sprintf("%v", r.Value)
		
		switch r.OID {
		case "1.3.6.1.2.1.1.3.0": // sysUpTime (in hundredths of a second)
			sysUptime = valStr
			metrics["uptime"] = valStr
		case "1.3.6.1.2.1.2.2.1.10.1": // ifInOctets.1 (Assumes interface 1 for now)
			currentIn, _ = strconv.ParseUint(valStr, 10, 64)
		case "1.3.6.1.2.1.2.2.1.16.1": // ifOutOctets.1
			currentOut, _ = strconv.ParseUint(valStr, 10, 64)
		}
	}
	_ = sysUptime // used above

	// Calculate bps
	p.prevOctetsMu.Lock()
	if prev, ok := p.prevOctets[id]; ok {
		duration := p.interval.Seconds()
		if duration > 0 {
			inBps := uint64(float64(currentIn-prev["in"]) * 8 / duration)
			outBps := uint64(float64(currentOut-prev["out"]) * 8 / duration)
			// [FIX] Use traffic_in_bps / traffic_out_bps to match backend NasService
			// mapping in _overlay_telemetry(). The old keys (in_bps/out_bps) were
			// silently dropped by the backend because the mapping only reads
			// traffic_in_bps and traffic_out_bps.
			metrics["traffic_in_bps"] = strconv.FormatUint(inBps, 10)
			metrics["traffic_out_bps"] = strconv.FormatUint(outBps, 10)
		}
	}
	p.prevOctets[id] = map[string]uint64{"in": currentIn, "out": currentOut}
	p.prevOctetsMu.Unlock()

	// Update Redis (JSON String for backend compatibility)
	// [2026-05-10] engineer@sistem.id
	// CHANGE  : Switched from HSet to JSON string via SetCache.
	// REASON  : Unify with Zabbix poller and match backend expectation (zabbix_rpc_service).
	// IMPACT  : nas_service, telemetry_overlay.
	stateKey := fmt.Sprintf("telemetry:nas:%s:state", id)
	_ = p.cache.SetCache(stateKey, metrics, 10*time.Minute)

	// [INTEGRATION] Publish to RabbitMQ so Rust Engine TelemetryConsumer
	// can persist to device_status / device_metrics (TimescaleDB).
	// This is a best-effort publish — failure does not affect Redis state.
	if p.publisher != nil {
		inBps := int64(0)
		outBps := int64(0)
		if v, ok := metrics["traffic_in_bps"].(string); ok {
			if n, err := strconv.ParseInt(v, 10, 64); err == nil {
				inBps = n
			}
		}
		if v, ok := metrics["traffic_out_bps"].(string); ok {
			if n, err := strconv.ParseInt(v, 10, 64); err == nil {
				outBps = n
			}
		}
		payload := TelemetryPayload{
			NasID:         id,
			NasIP:         meta["ip"],
			IsOnline:      true,
			TrafficInBps:  inBps,
			TrafficOutBps: outBps,
			Source:        "snmp_poller",
			Timestamp:     time.Now().UTC().Format(time.RFC3339),
		}
		if err := p.publisher.Publish(ctx, "go.telemetry.nas.update", "TelemetryUpdate", payload, ""); err != nil {
			slog.Warn("Poller: Failed to publish telemetry to RabbitMQ", "nas_id", id, "error", err)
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
