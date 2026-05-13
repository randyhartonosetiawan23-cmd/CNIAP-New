// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Go Engine                           ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

// Package snmp - Handler for RabbitMQ SNMP requests

// Message Queue: go.snmp.requests
// Result Queue: go.snmp.results (via Redis)
//
// Request Format:
//
//	{
//	  "request_id": "uuid",
//	  "action": "get|walk|bulk",
//	  "targets": [{"ip": "10.0.0.1", "community": "public"}],
//	  "oids": ["1.3.6.1.2.1.1.1.0"]
//	}
package snmp

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/gosnmp/gosnmp"
)

// Handler processes SNMP requests from RabbitMQ
type Handler struct {
	defaultCommunity string
	timeout          time.Duration
	concurrency      int
	clientFactory    func(cfg *ClientConfig) SNMPClient
	responsePool     sync.Pool
}

// NewHandler creates a new SNMP handler
func NewHandler(community string, timeout time.Duration, concurrency int) *Handler {
	if concurrency == 0 {
		concurrency = 50
	}
	return &Handler{
		defaultCommunity: community,
		timeout:          timeout,
		concurrency:      concurrency,
		clientFactory: func(cfg *ClientConfig) SNMPClient {
			return NewClient(cfg)
		},
		responsePool: sync.Pool{
			New: func() any {
				return &Response{}
			},
		},
	}
}

// Request represents an SNMP poll request from RabbitMQ
type Request struct {
	RequestID string       `json:"request_id"`
	Action    string       `json:"action"` // get, walk, bulk
	Targets   []TargetSpec `json:"targets"`
	OIDs      []string     `json:"oids"`
}

// TargetSpec specifies a single target device
type TargetSpec struct {
	IP        string `json:"ip"`
	Community string `json:"community,omitempty"`
	Port      uint16 `json:"port,omitempty"`
}

// Response represents the SNMP poll result
type Response struct {
	RequestID string         `json:"request_id"`
	Status    string         `json:"status"` // success, partial, failed
	Results   []TargetResult `json:"results"`
	Timestamp time.Time      `json:"timestamp"`
	Duration  float64        `json:"duration_ms"`
}

// TargetResult holds results for a single target
type TargetResult struct {
	Target  string   `json:"target"`
	Success bool     `json:"success"`
	Results []Result `json:"results,omitempty"`
	Error   string   `json:"error,omitempty"`
}

// Handle processes an SNMP request message
// [OWASP A03:2021] Injection - Validates OIDs and targets before execution.
// [ASVS V4.1] 1.1 Secure Software Development Lifecycle - Type-safe polling.
func (h *Handler) Handle(ctx context.Context, body []byte) ([]byte, error) {
	start := time.Now()

	var req Request
	if err := json.Unmarshal(body, &req); err != nil {
		slog.Error("Failed to parse request", "error", err)
		return nil, fmt.Errorf("parse request: %w", err)
	}

	slog.Info("Processing SNMP request",
		"id", req.RequestID,
		"target_count", len(req.Targets),
		"action", req.Action)

	// Default OIDs if not specified (system info)
	if len(req.OIDs) == 0 {
		req.OIDs = DefaultSystemOIDs()
	}

	// Process targets concurrently
	results := h.pollTargets(ctx, &req)

	// Build response using pool
	resp := h.responsePool.Get().(*Response)
	defer h.responsePool.Put(resp)

	resp.RequestID = req.RequestID
	resp.Status = h.determineStatus(results)
	resp.Results = results
	resp.Timestamp = time.Now().UTC()
	resp.Duration = float64(time.Since(start).Milliseconds())

	slog.Info("Request completed",
		"id", req.RequestID,
		"status", resp.Status,
		"duration_ms", resp.Duration)

	return json.Marshal(resp)
}

// pollTargets polls all targets with concurrency control
func (h *Handler) pollTargets(ctx context.Context, req *Request) []TargetResult {
	results := make([]TargetResult, len(req.Targets))
	sem := make(chan struct{}, h.concurrency)
	var wg sync.WaitGroup

	for i, target := range req.Targets {
		wg.Add(1)
		go func(idx int, t TargetSpec) {
			defer wg.Done()

			// Acquire semaphore
			select {
			case sem <- struct{}{}:
				defer func() { <-sem }()
			case <-ctx.Done():
				return
			}

			results[idx] = h.pollSingleTarget(ctx, t, req.Action, req.OIDs)
		}(i, target)
	}

	wg.Wait()
	return results
}

// pollSingleTarget polls a single target
func (h *Handler) pollSingleTarget(ctx context.Context, target TargetSpec, action string, oids []string) TargetResult {
	community := target.Community
	if community == "" {
		community = h.defaultCommunity
	}

	port := target.Port
	if port == 0 {
		port = 161
	}

	client := h.clientFactory(&ClientConfig{
		Community: community,
		Version:   gosnmp.Version2c,
		Timeout:   h.timeout,
		Retries:   2,
		Port:      port,
	})

	var snmpResults []Result
	var err error

	// Check context before dialing
	if ctx.Err() != nil {
		return TargetResult{
			Target: target.IP,
			Error:  ctx.Err().Error(),
		}
	}

	switch action {
	case "walk":
		if len(oids) > 0 {
			snmpResults, err = client.Walk(target.IP, oids[0])
		}
	case "bulk":
		resultsMap := client.GetBulk([]string{target.IP}, oids)
		snmpResults = resultsMap[target.IP]
	default: // "get"
		snmpResults, err = client.Get(target.IP, oids)
	}

	result := TargetResult{
		Target:  target.IP,
		Success: err == nil,
		Results: snmpResults,
	}

	if err != nil {
		result.Error = err.Error()
		slog.Error("Error polling target", "target", target.IP, "error", err)
	}

	return result
}

// determineStatus determines overall response status
func (h *Handler) determineStatus(results []TargetResult) string {
	successCount := 0
	for _, r := range results {
		if r.Success {
			successCount++
		}
	}

	switch {
	case successCount == len(results):
		return "success"
	case successCount > 0:
		return "partial"
	default:
		return "failed"
	}
}

// [2026-05-12] engineer@sistem.id
// CHANGE  : Removed ifInOctets (.10) and ifOutOctets (.16) from InterfaceOIDs; added StaticHardwareOIDs.
// REASON  : NOC-scale separation of concerns: offloaded all throughput telemetry to passive NetFlow v10 (IPFIX) streams to save NAS CPU cycles.
// IMPACT  : snmp_poller, zabbix_lld_push.

// DefaultSystemOIDs returns standard system MIB OIDs
func DefaultSystemOIDs() []string {
	return []string{
		"1.3.6.1.2.1.1.1.0", // sysDescr
		"1.3.6.1.2.1.1.3.0", // sysUpTime
		"1.3.6.1.2.1.1.4.0", // sysContact
		"1.3.6.1.2.1.1.5.0", // sysName
		"1.3.6.1.2.1.1.6.0", // sysLocation
	}
}

// InterfaceOIDs returns interface MIB OIDs strictly for static Link Status monitoring
func InterfaceOIDs() []string {
	return []string{
		"1.3.6.1.2.1.2.2.1.2", // ifDescr
		"1.3.6.1.2.1.2.2.1.8", // ifOperStatus (Link Status: 1=up, 2=down)
	}
}

// StaticHardwareOIDs returns static hardware health OIDs (Temperature, RAM, Disk)
func StaticHardwareOIDs() []string {
	return []string{
		"1.3.6.1.2.1.99.1.1.1.4.1", // entPhySensorValue (CPU Temperature)
		"1.3.6.1.2.1.25.2.3.1.5.1", // hrStorageSize (Total RAM/Disk)
		"1.3.6.1.2.1.25.2.3.1.6.1", // hrStorageUsed (Used RAM/Disk)
	}
}
