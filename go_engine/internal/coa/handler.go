// Package coa implements RADIUS Change of Authorization handlers.
package coa

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"log/slog"
)

// Publisher defines the interface for sending results to the queue.
type Publisher interface {
	PublishResult(ctx context.Context, resultQueue string, taskID string, success bool, data any, errorMsg string) error
}

// Cache defines the interface for storing results.
type Cache interface {
	SetResult(taskID string, result any) error
}

// Handler processes CoA requests from RabbitMQ.
type Handler struct {
	client    *Client
	publisher Publisher
	cache     Cache
}

// NewHandler creates a new CoA handler.
func NewHandler(publisher Publisher, cacheClient Cache) *Handler {
	return &Handler{
		client:    NewClient(),
		publisher: publisher,
		cache:     cacheClient,
	}
}

// HandlePacketOfDisconnect processes a PoD (Packet of Disconnect) request.
// This is the "Kill Switch" that forcibly terminates a user session.
func (h *Handler) HandlePacketOfDisconnect(ctx context.Context, body []byte) error {
	slog.Info("[pod] Processing Packet of Disconnect (PoD) request")
	return h.HandleDisconnect(ctx, body)
}

// HandleDisconnect processes a disconnect request from the queue.
// [OWASP A01:2021] Broken Access Control - Enforces session termination at NAS level.
// [ASVS V4.1] 1.1 Secure Software Development Lifecycle - Deterministic enforcement.
func (h *Handler) HandleDisconnect(ctx context.Context, body []byte) error {
	log.Printf("[coa] Processing disconnect request")

	// Parse request
	var req DisconnectRequest
	if err := json.Unmarshal(body, &req); err != nil {
		return fmt.Errorf("failed to parse request: %w", err)
	}

	slog.Info("[coa] Disconnecting session",
		"user", req.Username,
		"session", req.AcctSessionID,
		"nas", req.NASIP,
		"framed_ip", req.FramedIP,
		"mac", req.CallingStationID)

	// Execute disconnect
	result, err := h.client.Disconnect(ctx, &req)
	if err != nil {
		slog.Error("[coa] Disconnect failed", "error", err, "task_id", req.TaskID)
		// Still publish result with error
		result = &DisconnectResult{
			TaskID:  req.TaskID,
			Success: false,
			Error:   err.Error(),
		}
	}

	// Publish result to response queue
	if err := h.publishResult(ctx, result); err != nil {
		slog.Error("[coa] Failed to publish result", "error", err)
		return err
	}

	// Cache result for FastAPI polling
	if h.cache != nil && req.TaskID != "" {
		if err := h.cache.SetResult(req.TaskID, result); err != nil {
			slog.Warn("[coa] Failed to cache result", "error", err)
		}
	}

	slog.Info("[coa] Disconnect complete",
		"success", result.Success,
		"latency_ms", result.LatencyMs,
		"task_id", result.TaskID)

	return nil
}

// publishResult sends the result to the response queue.
func (h *Handler) publishResult(ctx context.Context, result *DisconnectResult) error {
	resultMap := map[string]any{
		"success":    result.Success,
		"latency_ms": result.LatencyMs,
	}
	if result.Error != "" {
		resultMap["error"] = result.Error
	}

	return h.publisher.PublishResult(
		ctx,
		"go.coa.results",
		result.TaskID,
		result.Success,
		resultMap,
		result.Error,
	)
}

// HandleMassDisconnect processes a mass disconnect request
func (h *Handler) HandleMassDisconnect(ctx context.Context, body []byte) error {
	slog.Info("[coa] Processing mass disconnect request")

	var req MassDisconnectRequest
	if err := json.Unmarshal(body, &req); err != nil {
		return fmt.Errorf("failed to parse mass request: %w", err)
	}

	// Execute mass disconnect
	result, err := h.client.ExecuteMassDisconnect(ctx, &req)
	if err != nil {
		return err
	}

	// Publish main result
	// The payload is slightly different for mass results
	return h.publisher.PublishResult(
		ctx,
		"go.coa.results",
		result.TaskID,
		result.Failed == 0, // Success only if 0 failed? Or partial? Let's say partial success is OK
		result,             // Send full struct as payload
		"",
	)
}

// HandleCoAGeneric processes a generic CoA request.
func (h *Handler) HandleCoAGeneric(ctx context.Context, body []byte) error {
	log.Printf("[coa] Processing generic request")

	// The struct now contains []RawAttribute, so Unmarshal handles the list automatically.
	var req GenericCoARequest
	if err := json.Unmarshal(body, &req); err != nil {
		return fmt.Errorf("failed to parse generic request: %w", err)
	}

	result, err := h.client.SendGenericCoA(ctx, &req)

	errMsg := ""
	if err != nil {
		errMsg = err.Error()
		if result == nil {
			result = &DisconnectResult{
				TaskID:  req.TaskID,
				Success: false,
			}
		}
		result.Error = errMsg
	}

	// Cache result for polling
	if h.cache != nil && req.TaskID != "" {
		if err := h.cache.SetResult(req.TaskID, result); err != nil {
			log.Printf("[coa] Warning: failed to cache result: %v", err)
		}
	}

	return h.publisher.PublishResult(
		ctx,
		"go.coa.results",
		result.TaskID,
		result.Success,
		result,
		errMsg,
	)
}
