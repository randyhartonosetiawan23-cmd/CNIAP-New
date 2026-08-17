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
	"strconv"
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
	GetCacheString(key string) (string, error)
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
	Host         string   `json:"host"` // Unique ID (e.g. nasname)
	Name         string   `json:"name"` // Visible Name
	IP           string   `json:"ip"`
	Port         uint16   `json:"port"`
	Community    string   `json:"community"`
	Version      string   `json:"snmp_version"`       // [2026-05-16] added v3 support
	SecurityName string   `json:"snmp_security_name"` // v3
	AuthProtocol int      `json:"snmp_auth_protocol"` // v3
	AuthPassword string   `json:"snmp_auth_password"` // v3
	PrivProtocol int      `json:"snmp_priv_protocol"` // v3
	PrivPassword string   `json:"snmp_priv_password"` // v3
	Groups       []string `json:"groups"`
	Templates    []string `json:"templates"`
}

var authProtoMap = map[string]int{
	"MD5": 0, "SHA": 1, "SHA1": 1, "SHA224": 2, "SHA256": 3, "SHA384": 4, "SHA512": 5,
}

var privProtoMap = map[string]int{
	"DES": 0, "AES": 1, "AES128": 1, "AES192": 2, "AES256": 3, "AES192C": 4, "AES256C": 5,
}

func parseProto(val any, defaultVal int, strMap map[string]int) int {
	if val == nil {
		return defaultVal
	}
	switch v := val.(type) {
	case float64:
		return int(v)
	case int:
		return v
	case string:
		if num, err := strconv.Atoi(v); err == nil {
			return num
		}
		if mapped, ok := strMap[strings.ToUpper(strings.TrimSpace(v))]; ok {
			return mapped
		}
	}
	return defaultVal
}

// UnmarshalJSON provides flexible deserialization for HostSpec supporting either string or integer protocol definitions.
// [DATE: 2026-08-17] [Antigravity]
// CHANGE  : Added custom JSON unmarshaling to handle polymorphic string/integer SNMPv3 auth & priv protocols.
// REASON  : Prevent unmarshal failure when upstream services send string protocol names (e.g. "SHA", "AES").
// IMPACT  : Seamless compatibility and resilient parsing for all Zabbix sync requests.
// REF     : ZABBIX-SNMPV3-POLYMORPHIC-UNMARSHAL
func (h *HostSpec) UnmarshalJSON(data []byte) error {
	type Alias HostSpec
	aux := &struct {
		AuthProto any `json:"snmp_auth_protocol"`
		PrivProto any `json:"snmp_priv_protocol"`
		*Alias
	}{
		Alias: (*Alias)(h),
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}
	h.AuthProtocol = parseProto(aux.AuthProto, 1, authProtoMap)
	h.PrivProtocol = parseProto(aux.PrivProto, 1, privProtoMap)
	return nil
}

// SyncResponse contains sync results
type SyncResponse struct {
	RequestID string          `json:"request_id"`
	Status    string          `json:"status"` // success, partial, failed, not_configured
	Created   int             `json:"created"`
	Updated   int             `json:"updated"`
	Skipped   int             `json:"skipped"`
	Errors    []SyncError     `json:"errors,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Timestamp time.Time       `json:"timestamp"`
	Duration  float64         `json:"duration_ms"`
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
		// Decommissioned: SNMP polling is now handled natively by Rust Engine
		resp = SyncResponse{Status: "polling_decommissioned_handled_by_rust"}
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
		// [2026-05-16] Antigravity
		// CHANGE  : Removed skip on existing host.
		// REASON  : Ensure host configuration (especially SNMP version) is synchronized even if host already exists in Zabbix.
		existingHost, exists := existingMap[spec.Host]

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

		// Build interface details based on SNMP version
		iface := Interface{
			Type:  2, // SNMP
			Main:  1,
			UseIP: 1,
			IP:    spec.IP,
			Port:  fmt.Sprintf("%d", spec.Port),
		}

		details := make(map[string]any)
		if spec.Version == "v3" {
			details["version"] = 3
			details["bulk"] = 1
			details["securityname"] = spec.SecurityName
			details["securitylevel"] = 2 // authPriv (Hardened Standard)
			details["authprotocol"] = spec.AuthProtocol
			details["authpassphrase"] = spec.AuthPassword
			details["privprotocol"] = spec.PrivProtocol
			details["privpassphrase"] = spec.PrivPassword
		} else {
			details["version"] = 2 // Default to v2c
			if spec.Version == "v1" {
				details["version"] = 1
			}
			details["bulk"] = 1
			details["community"] = spec.Community
		}
		iface.Details = details

		if exists && len(existingHost.Interfaces) > 0 {
			iface.InterfaceID = existingHost.Interfaces[0].InterfaceID
		}

		if exists {
			// Update existing host
			updates := map[string]any{
				"interfaces": []Interface{iface},
			}
			err := h.client.UpdateHost(existingHost.HostID, updates)
			if err != nil {
				resp.Errors = append(resp.Errors, SyncError{
					Host:  spec.Name,
					Error: fmt.Sprintf("update host: %v", err),
				})
				continue
			}
			resp.Updated++
		} else {
			// Create new host
			host := &Host{
				Host:       spec.Host,
				Name:       spec.Name,
				Groups:     groups,
				Interfaces: []Interface{iface},
				Macros: []Macro{
					{Macro: "{$SNMP_COMMUNITY}", Value: spec.Community},
				},
				Templates: spec.Templates,
			}

			_, err := h.client.CreateHost(host)
			if err != nil {
				resp.Errors = append(resp.Errors, SyncError{
					Host:  spec.Name,
					Error: fmt.Sprintf("create host: %v", err),
				})
				continue
			}
			resp.Created++
		}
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
