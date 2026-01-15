// Package queue provides RabbitMQ publisher for Go Engine
//
// Responsibilities:
//   - Publish results to go.*.results queues
//   - Publisher confirms for reliability
//   - Retry logic for failed publishes
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	exchangeName   = "cniap.direct"
	publishTimeout = 5 * time.Second
)

// Publisher publishes messages to RabbitMQ
type Publisher struct {
	conn *Connection
	ch   *amqp.Channel
}

// NewPublisher creates a new message publisher
func NewPublisher(conn *Connection) (*Publisher, error) {
	ch, err := conn.GetChannel("publisher")
	if err != nil {
		return nil, err
	}

	// [SECURITY] Enable publisher confirms
	// Reference: https://www.rabbitmq.com/docs/confirms
	if err := ch.Confirm(false); err != nil {
		return nil, fmt.Errorf("failed to enable publisher confirms: %w", err)
	}

	// Declare exchange (idempotent)
	if err := ch.ExchangeDeclare(
		exchangeName, // name
		"direct",     // type
		true,         // durable
		false,        // auto-deleted
		false,        // internal
		false,        // no-wait
		nil,          // arguments
	); err != nil {
		return nil, fmt.Errorf("failed to declare exchange: %w", err)
	}

	log.Println("[publisher] Publisher initialized")

	return &Publisher{
		conn: conn,
		ch:   ch,
	}, nil
}

// Publish sends a message to a queue with envelope wrapping
func (p *Publisher) Publish(ctx context.Context, queue string, messageType string, payload interface{}, correlationID string) error {
	messageID := uuid.New().String()

	// Create envelope
	envelope := map[string]interface{}{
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

	// Create publishing context with timeout
	pubCtx, cancel := context.WithTimeout(ctx, publishTimeout)
	defer cancel()

	// Publish with confirms
	confirm, err := p.ch.PublishWithDeferredConfirmWithContext(
		pubCtx,
		exchangeName, // exchange
		queue,        // routing key
		false,        // mandatory
		false,        // immediate
		amqp.Publishing{
			ContentType:     "application/json",
			ContentEncoding: "utf-8",
			DeliveryMode:    amqp.Persistent,
			MessageId:       messageID,
			Timestamp:       time.Now(),
			Body:            body,
		},
	)
	if err != nil {
		return fmt.Errorf("failed to publish: %w", err)
	}

	// Wait for confirm
	if !confirm.Wait() {
		return fmt.Errorf("message not confirmed by broker")
	}

	log.Printf("[publisher] Published message %s to %s", messageID, queue)
	return nil
}

// PublishResult is a helper for publishing result messages
func (p *Publisher) PublishResult(ctx context.Context, resultQueue string, taskID string, success bool, data interface{}, errorMsg string) error {
	payload := map[string]interface{}{
		"task_id":   taskID,
		"success":   success,
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	}

	if data != nil {
		payload["data"] = data
	}

	if errorMsg != "" {
		payload["error"] = errorMsg
	}

	return p.Publish(ctx, resultQueue, "GoEngineResult", payload, taskID)
}

// PublishRaw publishes raw JSON bytes to a specific exchange and routing key
// Used for accounting records that don't need envelope wrapping
func (p *Publisher) PublishRaw(ctx context.Context, exchange string, routingKey string, body []byte) error {
	// Create publishing context with timeout
	pubCtx, cancel := context.WithTimeout(ctx, publishTimeout)
	defer cancel()

	messageID := uuid.New().String()

	// Publish with confirms
	confirm, err := p.ch.PublishWithDeferredConfirmWithContext(
		pubCtx,
		exchange,   // exchange
		routingKey, // routing key
		false,      // mandatory
		false,      // immediate
		amqp.Publishing{
			ContentType:     "application/json",
			ContentEncoding: "utf-8",
			DeliveryMode:    amqp.Persistent,
			MessageId:       messageID,
			Timestamp:       time.Now(),
			Body:            body,
		},
	)
	if err != nil {
		return fmt.Errorf("failed to publish raw: %w", err)
	}

	// Wait for confirm
	if !confirm.Wait() {
		return fmt.Errorf("message not confirmed by broker")
	}

	log.Printf("[publisher] Published raw message %s to %s/%s", messageID, exchange, routingKey)
	return nil
}

// Close closes the publisher channel
func (p *Publisher) Close() error {
	if p.ch != nil && !p.ch.IsClosed() {
		return p.ch.Close()
	}
	return nil
}
