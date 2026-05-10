// Package zabbix - Handler for RabbitMQ Zabbix sync requests
//
// Message Queue: go.zabbix.sync
//
// Sync Flow:
//  1. Receive sync request with host list
//  2. Get existing hosts from Zabbix
//  3. Create/update hosts as needed
//  4. Create missing host groups
//  5. Report results to Redis
package zabbix

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"time"
)

// Publisher interface for dependency injection
type Publisher interface {
	Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error
}

// Handler processes Zabbix sync requests
type Handler struct {
	config      *Config
	client      *Client
	publisher   Publisher
	cacheClient CacheClient
}

// CacheClient interface for Redis interactions
type CacheClient interface {
	SetCache(key string, value any, expiration time.Duration) error
	GetCache(key string, target any) error
}

// NewHandler creates a new Zabbix sync handler
func NewHandler(cfg *Config, publisher Publisher, cacheClient CacheClient) (*Handler, error) {
	var client *Client
	var err error

	// Only create client if URL is configured
	if cfg.URL != "" {
		client, err = NewClient(cfg)
		if err != nil {
			log.Printf("[zabbix] Warning: Could not connect to Zabbix: %v", err)
		}
	}

	return &Handler{
		config:      cfg,
		client:      client,
		publisher:   publisher,
		cacheClient: cacheClient,
	}, nil
}

// SyncRequest represents a host sync request
type SyncRequest struct {
	RequestID string     `json:"request_id"`
	Action    string     `json:"action"` // sync_hosts, sync_groups, get_hosts
	Hosts     []HostSpec `json:"hosts,omitempty"`
	Groups    []string   `json:"groups,omitempty"`
}

// HostSpec specifies a host to sync with Zabbix monitoring.
// Each host represents a network device (NAS, switch, AP) to be monitored.
type HostSpec struct {
	Host      string   `json:"host"` // Unique ID (e.g. nasname)
	Name      string   `json:"name"` // Visible Name
	IP        string   `json:"ip"`
	Port      uint16   `json:"port"`
	Community string   `json:"community"`
	Groups    []string `json:"groups"`
	Templates []string `json:"templates"`
}

// SyncResponse contains sync results
type SyncResponse struct {
	RequestID string      `json:"request_id"`
	Status    string      `json:"status"` // success, partial, failed, not_configured
	Created   int         `json:"created"`
	Updated   int         `json:"updated"`
	Skipped   int         `json:"skipped"`
	Errors    []SyncError     `json:"errors,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Timestamp time.Time       `json:"timestamp"`
	Duration  float64     `json:"duration_ms"`
}

// SyncError represents a sync error for a specific host
type SyncError struct {
	Host  string `json:"host"`
	Error string `json:"error"`
}

// Handle processes a Zabbix sync request
func (h *Handler) Handle(ctx context.Context, body []byte) ([]byte, error) {
	start := time.Now()

	var req SyncRequest
	if err := json.Unmarshal(body, &req); err != nil {
		return nil, fmt.Errorf("parse request: %w", err)
	}

	log.Printf("[zabbix] Processing request %s: action=%s", req.RequestID, req.Action)

	// Check if Zabbix is configured
	if h.client == nil {
		resp := SyncResponse{
			RequestID: req.RequestID,
			Status:    "not_configured",
			Timestamp: time.Now().UTC(),
			Duration:  float64(time.Since(start).Milliseconds()),
		}
		return json.Marshal(resp)
	}

	var resp SyncResponse
	var err error

	switch req.Action {
	case "get_hosts":
		resp, err = h.getHosts(ctx, &req)
	case "sync_hosts":
		resp, err = h.syncHosts(ctx, &req)
	case "get_items":
		resp, err = h.getItems(ctx, &req)
	case "get_host_by_ip":
		resp, err = h.getHostByIP(ctx, &req)
	case "poll_now":
		// Immediate poll for specific IPs or all
		go h.RunMetricPoll(ctx)
		resp = SyncResponse{Status: "polling_started"}
	default:
		return nil, fmt.Errorf("unknown action: %s", req.Action)
	}

	if err != nil {
		return nil, err
	}

	resp.RequestID = req.RequestID
	resp.Timestamp = time.Now().UTC()
	resp.Duration = float64(time.Since(start).Milliseconds())

	log.Printf("[zabbix] Request %s completed: %s (created=%d, updated=%d) in %.2fms",
		req.RequestID, resp.Status, resp.Created, resp.Updated, resp.Duration)

	return json.Marshal(resp)
}

// HandleMetrics processes metrics (e.g. from XDP) and pushes them to Zabbix
func (h *Handler) HandleMetrics(ctx context.Context, body []byte) error {
	var payload struct {
		Passed    uint64 `json:"passed"`
		Dropped   uint64 `json:"dropped"`
		Timestamp string `json:"timestamp"`
	}

	if err := json.Unmarshal(body, &payload); err != nil {
		return fmt.Errorf("parse metrics: %w", err)
	}

	// [OBSERVABILITY] Push to Zabbix 7.0+
	if h.client != nil {
		// Use configured host name (falls back to "GoAutomationEngine" if unset)
		host := h.config.HostName
		if host == "" {
			host = "GoAutomationEngine"
		}

		history := []HistoryValue{
			{Host: host, Key: "cniap.xdp.passed", Value: payload.Passed},
			{Host: host, Key: "cniap.xdp.dropped", Value: payload.Dropped},
		}

		_, err := h.client.PushHistory(ctx, history)
		if err != nil {
			log.Printf("[zabbix] Failed to push XDP metrics: %v", err)
			return err
		}
		log.Printf("[zabbix] Successfully pushed XDP metrics (passed=%d, dropped=%d)", payload.Passed, payload.Dropped)
	}

	return nil
}

// syncHosts synchronizes hosts to Zabbix
func (h *Handler) syncHosts(_ context.Context, req *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{}

	// Get existing hosts
	existingHosts, err := h.client.GetHosts(nil)
	if err != nil {
		return resp, fmt.Errorf("get existing hosts: %w", err)
	}

	// Build lookup map
	existingMap := make(map[string]Host)
	for _, host := range existingHosts {
		existingMap[host.Host] = host
	}

	// Get existing groups
	existingGroups, err := h.client.GetHostGroups()
	if err != nil {
		return resp, fmt.Errorf("get existing groups: %w", err)
	}

	groupMap := make(map[string]string) // name -> groupid
	for _, g := range existingGroups {
		groupMap[g.Name] = g.GroupID
	}

	// Process each host
	for _, spec := range req.Hosts {
		if _, exists := existingMap[spec.Name]; exists {
			resp.Skipped++
			continue
		}

		// Ensure groups exist
		groups := make([]Group, 0, len(spec.Groups))
		for _, groupName := range spec.Groups {
			groupID, ok := groupMap[groupName]
			if !ok {
				// Create group
				newID, err := h.client.CreateHostGroup(groupName)
				if err != nil {
					resp.Errors = append(resp.Errors, SyncError{
						Host:  spec.Name,
						Error: fmt.Sprintf("create group %s: %v", groupName, err),
					})
					continue
				}
				groupID = newID
				groupMap[groupName] = newID
			}
			groups = append(groups, Group{GroupID: groupID})
		}

		// Create host
		host := &Host{
			Host:   spec.Name,
			Name:   spec.Name,
			Groups: groups,
			Interfaces: []Interface{{
				Type:  2, // SNMP
				Main:  1,
				UseIP: 1,
				IP:    spec.IP,
				Port:  fmt.Sprintf("%d", spec.Port),
			}},
			Macros: []Macro{
				{Macro: "{$SNMP_COMMUNITY}", Value: spec.Community},
			},
		}

		_, err := h.client.CreateHost(host)
		if err != nil {
			resp.Errors = append(resp.Errors, SyncError{
				Host:  spec.Name,
				Error: err.Error(),
			})
			continue
		}

		resp.Created++
	}

	// Determine status
	if len(resp.Errors) == 0 {
		resp.Status = "success"
	} else if resp.Created > 0 {
		resp.Status = "partial"
	} else {
		resp.Status = "failed"
	}

	return resp, nil
}

// syncGroups synchronizes host groups
func (h *Handler) syncGroups(_ context.Context, req *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{}

	existingGroups, err := h.client.GetHostGroups()
	if err != nil {
		return resp, err
	}

	existingMap := make(map[string]bool)
	for _, g := range existingGroups {
		existingMap[g.Name] = true
	}

	for _, groupName := range req.Groups {
		if existingMap[groupName] {
			resp.Skipped++
			continue
		}

		_, err := h.client.CreateHostGroup(groupName)
		if err != nil {
			resp.Errors = append(resp.Errors, SyncError{
				Host:  groupName,
				Error: err.Error(),
			})
			continue
		}
		resp.Created++
	}

	resp.Status = "success"
	if len(resp.Errors) > 0 {
		resp.Status = "partial"
	}

	return resp, nil
}

// getHosts retrieves hosts from Zabbix
func (h *Handler) getHosts(_ context.Context, req *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{Status: "success"}
	
	// Default filter or use from request if expanded in future
	hosts, err := h.client.GetHosts(nil)
	if err != nil {
		return resp, err
	}

	resp.Data, _ = json.Marshal(hosts)
	log.Printf("[zabbix] Retrieved %d hosts", len(hosts))
	return resp, nil
}

// getItems retrieves items for a host
func (h *Handler) getItems(_ context.Context, req *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{Status: "success"}
	if len(req.Hosts) == 0 {
		return resp, fmt.Errorf("missing host spec")
	}

	// We use the first host IP to find hostid if needed, or assume first host spec has ID
	// For now, let's assume spec.Host is the hostid or name
	hostID := req.Hosts[0].Host
	items, err := h.client.GetItems(hostID)
	if err != nil {
		return resp, err
	}
	resp.Data, _ = json.Marshal(items)
	log.Printf("[zabbix] Retrieved %d items for host %s", len(items), hostID)
	return resp, nil
}

// getHostByIP retrieves a host by IP
func (h *Handler) getHostByIP(_ context.Context, req *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{Status: "success"}
	if len(req.Hosts) == 0 || req.Hosts[0].IP == "" {
		return resp, fmt.Errorf("missing host IP")
	}

	host, err := h.client.GetHostByIP(req.Hosts[0].IP)
	if err != nil {
		return resp, err
	}
	if host == nil {
		resp.Status = "not_found"
		return resp, nil
	}
	resp.Data, _ = json.Marshal(host)
	return resp, nil
}

// StartAlertPolling starts the alert polling loop (every 60s)
func (h *Handler) StartAlertPolling(ctx context.Context) {
	if h.client == nil {
		log.Println("[zabbix] Client not configured, alert polling disabled")
		return
	}

	log.Println("[zabbix] Starting alert polling")
	ticker := time.NewTicker(60 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			alerts, err := h.client.FetchActiveAlerts(ctx)
			if err != nil {
				log.Printf("[zabbix] Alert fetch failed: %v", err)
				continue
			}
			if h.publisher != nil && len(alerts) > 0 {
				payload := map[string]any{
					"alerts":    alerts,
					"timestamp": time.Now().UTC().Format(time.RFC3339),
				}
				_ = h.publisher.Publish(ctx, "go.zabbix.alerts", "ZabbixAlerts", payload, "")
			}
		}
	}
}

// StartMetricPolling starts the periodic metric polling (every 30s)
func (h *Handler) StartMetricPolling(ctx context.Context) {
	if h.client == nil {
		log.Println("[zabbix] Client not configured, metric polling disabled")
		return
	}

	log.Println("[zabbix] Starting NAS metric polling")
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	// Initial run
	go h.RunMetricPoll(ctx)

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			h.RunMetricPoll(ctx)
		}
	}
}

// RunMetricPoll performs a full metric sync for all Zabbix hosts
func (h *Handler) RunMetricPoll(ctx context.Context) {
	hosts, err := h.client.GetHosts(nil)
	if err != nil {
		log.Printf("[zabbix] Metric poll failed (get hosts): %v", err)
		return
	}

	for _, host := range hosts {
		// Only poll hosts with an IP (interfaces[0])
		if len(host.Interfaces) == 0 || host.Interfaces[0].IP == "" {
			continue
		}

		ip := host.Interfaces[0].IP
		items, err := h.client.GetItems(host.HostID)
		if err != nil {
			log.Printf("[zabbix] Failed to get items for %s: %v", ip, err)
			continue
		}

		telemetry := h.processItems(items)
		telemetry["zabbix_host_id"] = host.HostID
		telemetry["last_seen"] = time.Now().UTC().Format(time.RFC3339)
		telemetry["is_online"] = true // If we got items, it's online

		// [2026-05-10] engineer@sistem.id
		// CHANGE  : Unified telemetry key to use ID instead of IP.
		// REASON  : Consistency with SNMP poller and single source of truth in backend.
		nasID := ""
		lookupKey := fmt.Sprintf("nas:lookup:ip:%s", ip)
		if err := h.cacheClient.GetCache(lookupKey, &nasID); err == nil && nasID != "" {
			// Store in Redis: telemetry:nas:{id}:state
			data, _ := json.Marshal(telemetry)
			key := fmt.Sprintf("telemetry:nas:%s:state", nasID)
			_ = h.cacheClient.SetCache(key, string(data), 10*time.Minute)
			
			// Attach ID for RabbitMQ payload
			telemetry["nas_id"] = nasID
			telemetry["nas_ip"] = ip
		} else {
			// Fallback to IP if ID lookup fails (legacy or unmapped device)
			data, _ := json.Marshal(telemetry)
			key := fmt.Sprintf("telemetry:nas:%s:state", ip)
			_ = h.cacheClient.SetCache(key, string(data), 10*time.Minute)
			telemetry["nas_ip"] = ip
		}

		// [2026-05-09] Antigravity
		// CHANGE  : Added RabbitMQ publishing for TelemetryUpdate
		// REASON  : Decoupling polling (Go) from persistence (Rust/Timescale)
		// IMPACT  : rust_engine, timescale_db, nas_dashboard
		if h.publisher != nil {
			_ = h.publisher.Publish(ctx, "go.telemetry.nas.update", "TelemetryUpdate", telemetry, "")
		}
	}
}

func (h *Handler) processItems(items []Item) map[string]any {
	data := make(map[string]any)
	itemMap := make(map[string]string)
	for _, it := range items {
		itemMap[it.Key] = it.LastValue
	}

	// 1. CPU Load
	var cpuTotal float64
	var cpuCount int
	for k, v := range itemMap {
		if (contains(k, "hrProcessorLoad") || contains(k, "cpu.load") || contains(k, "cpu.util")) && v != "" {
			var val float64
			fmt.Sscanf(v, "%f", &val)
			cpuTotal += val
			cpuCount++
		}
	}
	if cpuCount > 0 {
		data["cpu_percent"] = cpuTotal / float64(cpuCount)
	}

	// 2. Aggregate Traffic (Fallback/Total)
	var inTraffic, outTraffic int64
	for k, v := range itemMap {
		if (contains(k, "ifInOctets") || contains(k, "traffic_in")) && v != "" {
			var val int64
			fmt.Sscanf(v, "%d", &val)
			inTraffic += val
		}
		if (contains(k, "ifOutOctets") || contains(k, "traffic_out")) && v != "" {
			var val int64
			fmt.Sscanf(v, "%d", &val)
			outTraffic += val
		}
	}
	if inTraffic > 0 { data["traffic_in_bps"] = inTraffic }
	if outTraffic > 0 { data["traffic_out_bps"] = outTraffic }

	// 3. Memory & Latency
	if v, ok := itemMap["icmppingsec"]; ok && v != "" {
		var val float64
		fmt.Sscanf(v, "%f", &val)
		data["latency_ms"] = val * 1000
	}
	var totalMem, usedMem float64
	for k, v := range itemMap {
		if contains(k, "vm.memory.total") && v != "" { fmt.Sscanf(v, "%f", &totalMem) }
		if contains(k, "vm.memory.used") && v != "" { fmt.Sscanf(v, "%f", &usedMem) }
	}
	if totalMem > 0 { data["memory_percent"] = (usedMem / totalMem) * 100 }

	// 4. Asset Discovery (Model/Firmware/MAC/Vendor)
	for k, v := range itemMap {
		if contains(k, "system.uptime") && v != "" {
			var val int64
			fmt.Sscanf(v, "%d", &val)
			data["uptime_seconds"] = val
		}
	}
	if mac, ok := itemMap["chassis.mac"]; ok && mac != "" { data["mac_address"] = mac }
	if model, ok := itemMap["system.hw.model"]; ok && model != "" { data["model"] = model }
	if fw, ok := itemMap["system.sw.os"]; ok && fw != "" { data["firmware_version"] = fw }
	
	// Vendor Detection
	if desc, ok := itemMap["system.descr"]; ok && desc != "" {
		lowerDesc := strings.ToLower(desc)
		if strings.Contains(lowerDesc, "mikrotik") {
			data["vendor"] = "MikroTik"
		} else if strings.Contains(lowerDesc, "cisco") {
			data["vendor"] = "Cisco"
		}
	}

	// 5. PER-PORT INTERFACE METRICS
	interfaceMap := make(map[string]map[string]any)
	for k, v := range itemMap {
		if v == "" { continue }
		if strings.HasPrefix(k, "net.if.") {
			parts := strings.SplitN(k, "[", 2)
			if len(parts) < 2 { continue }
			metricName := parts[0]
			ifName := strings.TrimSuffix(parts[1], "]")
			
			if _, ok := interfaceMap[ifName]; !ok {
				interfaceMap[ifName] = make(map[string]any)
				interfaceMap[ifName]["name"] = ifName
			}
			var val float64
			fmt.Sscanf(v, "%f", &val)
			switch metricName {
			case "net.if.in": interfaceMap[ifName]["traffic_in_bps"] = int64(val)
			case "net.if.out": interfaceMap[ifName]["traffic_out_bps"] = int64(val)
			case "net.if.speed": interfaceMap[ifName]["speed_bps"] = int64(val)
			case "net.if.status":
				statusStr := "unknown"
				if val == 1 { statusStr = "up" } else if val == 2 { statusStr = "down" }
				interfaceMap[ifName]["status"] = statusStr
			}
		}
	}
	if len(interfaceMap) > 0 {
		interfaces := make([]any, 0, len(interfaceMap))
		for _, ifData := range interfaceMap { interfaces = append(interfaces, ifData) }
		data["interfaces"] = interfaces
	}

	return data
}

func contains(s, substr string) bool {
	return strings.Contains(s, substr)
}
