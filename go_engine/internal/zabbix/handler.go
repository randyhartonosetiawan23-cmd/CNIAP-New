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
	"time"
)

// Publisher interface for dependency injection
type Publisher interface {
	Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error
}

// Handler processes Zabbix sync requests
type Handler struct {
	config    *Config
	client    *Client
	publisher Publisher
}

// NewHandler creates a new Zabbix sync handler
func NewHandler(cfg *Config, publisher Publisher) (*Handler, error) {
	var client *Client
	var err error

	// Only create client if URL is configured
	if cfg.URL != "" {
		client, err = NewClient(cfg)
		if err != nil {
			log.Printf("[zabbix] Warning: Could not connect to Zabbix: %v", err)
			// Continue without client - will report not configured
		}
	}

	return &Handler{
		config:    cfg,
		client:    client,
		publisher: publisher,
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
	Errors    []SyncError `json:"errors,omitempty"`
	Timestamp time.Time   `json:"timestamp"`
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
	case "sync_hosts":
		resp, err = h.syncHosts(ctx, &req)
	case "sync_groups":
		resp, err = h.syncGroups(ctx, &req)
	case "get_hosts":
		resp, err = h.getHosts(ctx, &req)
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
func (h *Handler) getHosts(_ context.Context, _ *SyncRequest) (SyncResponse, error) {
	resp := SyncResponse{Status: "success"}
	// Just validate connection works
	_, err := h.client.GetHosts(nil)
	if err != nil {
		return resp, err
	}
	return resp, nil
}

// StartPolling starts the alert polling loop
func (h *Handler) StartPolling(ctx context.Context) {
	if h.client == nil {
		log.Println("[zabbix] Client not configured, polling disabled")
		return
	}

	log.Println("[zabbix] Starting alert polling")

	ticker := time.NewTicker(60 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			log.Println("[zabbix] Polling stopped")
			return
		case <-ticker.C:
			alerts, err := h.client.FetchActiveAlerts(ctx)
			if err != nil {
				log.Printf("[zabbix] Failed to fetch alerts: %v", err)
				continue
			}
			log.Printf("[zabbix] Fetched %d active alerts", len(alerts))

			// Publish alerts to queue for FastAPI to process
			if h.publisher != nil && len(alerts) > 0 {
				payload := map[string]any{
					"alerts":    alerts,
					"count":     len(alerts),
					"timestamp": time.Now().UTC().Format(time.RFC3339),
				}
				if err := h.publisher.Publish(ctx, "go.zabbix.alerts", "ZabbixAlerts", payload, ""); err != nil {
					log.Printf("[zabbix] Failed to publish alerts: %v", err)
				}
			}
		}
	}
}
