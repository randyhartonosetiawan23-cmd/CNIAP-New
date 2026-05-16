// Package topology - Handler for topology crawling requests.
package topology

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"
)

// Publisher defines the interface for reporting results.
type Publisher interface {
	Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error
	PublishNats(subject string, data any) error
}

// Handler processes topology crawl requests.
type Handler struct {
	crawler   *Crawler
	publisher Publisher
}

// NewHandler creates a new topology handler.
func NewHandler(community string, version string, publisher Publisher) *Handler {
	return &Handler{
		crawler:   NewCrawler(community, version),
		publisher: publisher,
	}
}

// CrawlRequest represents a request to start topology discovery.
type CrawlRequest struct {
	RequestID string `json:"request_id"`
	SeedIP    string `json:"seed_ip"`
}

// Handle processes a topology crawl request.
func (h *Handler) Handle(ctx context.Context, body []byte) error {
	var req CrawlRequest
	if err := json.Unmarshal(body, &req); err != nil {
		return fmt.Errorf("failed to parse crawl request: %w", err)
	}

	slog.Info("[topology] Starting automated discovery", "seed_ip", req.SeedIP, "request_id", req.RequestID)

	start := time.Now()
	nodes, err := h.crawler.Crawl(ctx, req.SeedIP)
	if err != nil {
		return fmt.Errorf("topology crawl failed: %w", err)
	}

	duration := time.Since(start)
	slog.Info("[topology] Discovery completed", 
		"nodes_found", len(nodes), 
		"duration_ms", duration.Milliseconds())

	// 1. Report to RabbitMQ (Control Plane)
	result := map[string]any{
		"request_id":  req.RequestID,
		"nodes":       nodes,
		"nodes_count": len(nodes),
		"status":      "success",
		"duration_ms": duration.Milliseconds(),
	}

	_ = h.publisher.Publish(ctx, "go.topology.results", "TopologyDiscoveryResult", result, "")

	// 2. Publish to NATS (Data Plane / Real-time UI)
	// Subject: telemetry.topology.update
	_ = h.publisher.PublishNats("telemetry.topology.update", result)

	return nil
}
