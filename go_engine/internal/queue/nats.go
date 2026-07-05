// Package queue provides NATS Jetstream publisher for Go Engine
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/google/uuid"
	"github.com/nats-io/nats.go"
)

// NatsPublisher publishes messages to NATS Jetstream
type NatsPublisher struct {
	nc *nats.Conn
	js nats.JetStreamContext
}

// NewNatsPublisher creates a new NATS publisher
func NewNatsPublisher(url string, token string) (*NatsPublisher, error) {
	opts := []nats.Option{
		nats.Name("cniap-go-engine"),
		nats.Timeout(10 * time.Second),
		nats.MaxReconnects(60),
		nats.ReconnectWait(2 * time.Second),
	}

	if token != "" {
		opts = append(opts, nats.Token(token))
	}

	nc, err := nats.Connect(url, opts...)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to NATS: %w", err)
	}

	js, err := nc.JetStream()
	if err != nil {
		nc.Close()
		return nil, fmt.Errorf("failed to initialize Jetstream: %w", err)
	}

	log.Printf("[nats] Publisher initialized on %s", url)

	return &NatsPublisher{
		nc: nc,
		js: js,
	}, nil
}

// Publish sends a message to a NATS subject with envelope wrapping
// Fulfills the Publisher interface expected by XDP service
func (p *NatsPublisher) Publish(ctx context.Context, subject string, messageType string, payload any, correlationID string) error {
	messageID := uuid.New().String()

	// Create envelope matching RabbitMQ pattern for consistency
	envelope := map[string]any{
		"message_id":   messageID,
		"source":       "go_engine",
		"destination":  "fastapi",
		"message_type": messageType,
		"timestamp":    time.Now().UTC().Format(time.RFC3339),
		"payload":      payload,
	}

	if correlationID != "" {
		envelope["correlation_id"] = correlationID
	}

	// Serialize to JSON
	body, err := json.Marshal(envelope)
	if err != nil {
		return fmt.Errorf("failed to marshal message: %w", err)
	}

	// Publish to Jetstream
	_, err = p.js.Publish(subject, body, nats.Context(ctx))
	if err != nil {
		return fmt.Errorf("nats jetstream publish failed: %w", err)
	}

	return nil
}

// GetConn returns the underlying NATS connection for direct access.
func (p *NatsPublisher) GetConn() *nats.Conn {
	return p.nc
}

// Close closes the NATS connection
func (p *NatsPublisher) Close() {
	if p.nc != nil {
		p.nc.Close()
	}
}
