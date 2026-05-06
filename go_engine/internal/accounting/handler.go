// Package accounting - Handler for RADIUS accounting integration
package accounting

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/queue"
)

// Handler manages accounting records and publishes to RabbitMQ.
type Handler struct {
	publisher messagePublisher
	cache     sessionCache
	logger    *slog.Logger

	// NAS secrets cache (NAS IP -> Secret)
	secrets map[string]string
}

// NewHandler creates a new accounting handler.
// The concrete *queue.Publisher and *cache.Client satisfy the internal
// interfaces automatically — no casting required.
func NewHandler(publisher *queue.Publisher, cacheClient *cache.Client) *Handler {
	return &Handler{
		publisher: publisher,
		cache:     cacheClient,
		logger:    slog.Default().WithGroup("accounting.handler"),
		secrets:   make(map[string]string),
	}
}

// NewHandlerWithDeps creates a Handler with interface-level dependencies.
// Use this in tests or when concrete queue/cache clients are unavailable.
func NewHandlerWithDeps(pub MessagePublisher, cache SessionCache) *Handler {
	return &Handler{
		publisher: pub,
		cache:     cache,
		logger:    slog.Default().WithGroup("accounting.handler"),
		secrets:   make(map[string]string),
	}
}

// SetNASSecret sets the shared secret for a NAS IP.
func (h *Handler) SetNASSecret(nasIP, secret string) {
	h.secrets[nasIP] = secret
}

// GetSecret returns the shared secret for a NAS IP (SecretProvider implementation).
func (h *Handler) GetSecret(nasIP string) string {
	return h.secrets[nasIP]
}

// HandleRecord processes an accounting record and publishes to RabbitMQ.
func (h *Handler) HandleRecord(record *AccountingRecord) {
	ctx := context.Background()

	// Serialize record
	payload, err := json.Marshal(record)
	if err != nil {
		h.logger.Error("Failed to marshal accounting record",
			"error", err,
			"session_id", record.AcctSessionID)
		return
	}

	// Determine routing key based on status type
	routingKey := "accounting.update"
	switch record.AcctStatusType {
	case AccountingStart:
		routingKey = "accounting.start"
	case AccountingStop:
		routingKey = "accounting.stop"
	case AccountingInterimUpdate:
		routingKey = "accounting.interim"
	case AccountingOn:
		routingKey = "accounting.nas_on"
	case AccountingOff:
		routingKey = "accounting.nas_off"
	}

	// [2026-05-06] Antigravity
	// CHANGE  : Update session cache in Redis BEFORE publishing to RabbitMQ
	// REASON  : Ensure Python backend sees the updated session count in Redis when it receives the event.
	// IMPACT  : Real-time policy accuracy (Dynamic Bandwidth Split)
	h.updateSessionCache(ctx, record)

	// Publish to RabbitMQ
	err = h.publisher.PublishRaw(ctx, "go.radius.accounting", routingKey, payload)
	if err != nil {
		h.logger.Error("Failed to publish accounting record",
			"error", err,
			"routing_key", routingKey,
			"session_id", record.AcctSessionID)
		return
	}

	h.logger.Info("Accounting record published",
		"type", record.StatusTypeStr,
		"username", record.Username,
		"session_id", record.AcctSessionID,
		"routing_key", routingKey)
}

func (h *Handler) updateSessionCache(_ context.Context, record *AccountingRecord) {
	if record.AcctSessionID == "" {
		return
	}

	// Create session key
	sessionKey := "radius:session:" + record.AcctSessionID

	switch record.AcctStatusType {
	case AccountingStart:
		// Store new session
		sessionData := map[string]any{
			"username":           record.Username,
			"nas_ip":             record.NASIP,
			"framed_ip":          record.FramedIPAddress,
			"calling_station_id": record.CallingStationID,
			"called_station_id":  record.CalledStationID,
			"start_time":         record.EventTimestamp.Format(time.RFC3339),
			"status":             "active",
		}
		data, _ := json.Marshal(sessionData)
		_ = h.cache.SetCache(sessionKey, string(data), 24*time.Hour)

		// Add to active sessions set
		_ = h.cache.SetAdd("radius:active_sessions", record.AcctSessionID)

		// Track user's sessions
		userSessionKey := "radius:user_sessions:" + record.Username
		_ = h.cache.SetAdd(userSessionKey, record.AcctSessionID)

	case AccountingStop:
		// Remove from active sessions
		_ = h.cache.SetRemove("radius:active_sessions", record.AcctSessionID)

		// Update session with final stats
		inputBytes, outputBytes := record.CalculateTotalBytes()
		sessionData := map[string]any{
			"username":           record.Username,
			"nas_ip":             record.NASIP,
			"framed_ip":          record.FramedIPAddress,
			"calling_station_id": record.CallingStationID,
			"stop_time":          record.EventTimestamp.Format(time.RFC3339),
			"session_time":       record.AcctSessionTime,
			"input_bytes":        inputBytes,
			"output_bytes":       outputBytes,
			"terminate_cause":    record.TerminateCauseStr,
			"status":             "stopped",
		}
		data, _ := json.Marshal(sessionData)
		_ = h.cache.SetCache(sessionKey, string(data), 1*time.Hour) // Keep for 1 hour after stop

		// Remove from user's sessions
		userSessionKey := "radius:user_sessions:" + record.Username
		_ = h.cache.SetRemove(userSessionKey, record.AcctSessionID)

	case AccountingInterimUpdate:
		// Update session usage stats
		inputBytes, outputBytes := record.CalculateTotalBytes()
		sessionData := map[string]any{
			"username":           record.Username,
			"nas_ip":             record.NASIP,
			"framed_ip":          record.FramedIPAddress,
			"calling_station_id": record.CallingStationID,
			"session_time":       record.AcctSessionTime,
			"input_bytes":        inputBytes,
			"output_bytes":       outputBytes,
			"last_update":        record.EventTimestamp.Format(time.RFC3339),
			"status":             "active",
		}
		data, _ := json.Marshal(sessionData)
		_ = h.cache.SetCache(sessionKey, string(data), 24*time.Hour)
	}
}

// LoadNASSecrets loads NAS secrets from Redis cache.
// This is called periodically to refresh the secrets cache.
func (h *Handler) LoadNASSecrets(ctx context.Context) error {
	// Get all NAS secrets from Redis (set by Python backend)
	keys, err := h.cache.Keys("nas:secret:*")
	if err != nil {
		return err
	}

	for _, key := range keys {
		secret, err := h.cache.GetCacheString(key)
		if err != nil || secret == "" {
			continue
		}

		// Extract NAS IP from key (nas:secret:192.168.1.1)
		if len(key) > 11 {
			nasIP := key[11:]
			h.secrets[nasIP] = secret
			h.logger.Debug("Loaded NAS secret", "nas_ip", nasIP)
		}
	}

	h.logger.Info("NAS secrets loaded", "count", len(h.secrets))
	return nil
}

// StartSecretRefresh periodically refreshes NAS secrets from Redis.
func (h *Handler) StartSecretRefresh(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	// Initial load
	if err := h.LoadNASSecrets(ctx); err != nil {
		h.logger.Error("Failed to initial load secrets", "error", err)
	}

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := h.LoadNASSecrets(ctx); err != nil {
				h.logger.Error("Failed to refresh NAS secrets", "error", err)
			}
		}
	}
}
