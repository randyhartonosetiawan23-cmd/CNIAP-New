// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Reacquire and configure the publisher channel after RabbitMQ reconnects.
// REASON      : The previous publisher retained a concrete channel belonging to a closed connection.
// RISK        : A publish racing a transport failure can still return an error; the consumer retry/DLX policy bounds redelivery.
// MITIGATION  : Roll back the three queue source files using /tmp/cniap-coa-queue-backup-20260901/ before any deployment.
// TESTING     : Nil-channel, closed-channel recovery, focused CoA, race, vet, and broker integration tests.
// APPROVAL    : Pending reviewer approval.
// REF         : none
// ============================================================
// Package queue provides RabbitMQ publisher for Go Engine
//
// Responsibilities:
//   - Publish results to go.*.results queues
//   - Publisher confirms for reliability
//   - Reacquire channels after RabbitMQ transport replacement
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"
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
	mu   sync.Mutex
}

// NewPublisher creates a new message publisher
func NewPublisher(conn *Connection) (*Publisher, error) {
	if conn == nil {
		return nil, fmt.Errorf("publisher requires a connection manager")
	}

	publisher := &Publisher{conn: conn}
	publisher.mu.Lock()
	_, err := publisher.ensureChannelLocked()
	publisher.mu.Unlock()
	if err != nil {
		return nil, err
	}

	log.Println("[publisher] Publisher initialized")
	return publisher, nil
}

// configurePublisherChannel enables confirms and declares the exchange on a
// newly created channel. Both settings are scoped to the AMQP channel.
func configurePublisherChannel(ch *amqp.Channel) error {
	if ch == nil {
		return fmt.Errorf("publisher channel is nil")
	}

	// [SECURITY] Enable publisher confirms
	// Reference: https://www.rabbitmq.com/docs/confirms
	if err := ch.Confirm(false); err != nil {
		return fmt.Errorf("failed to enable publisher confirms: %w", err)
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
		return fmt.Errorf("failed to declare exchange: %w", err)
	}
	return nil
}

// ensureChannelLocked returns a usable publisher channel. The caller must
// hold p.mu so channel configuration and publishing remain serialized.
func (p *Publisher) ensureChannelLocked() (*amqp.Channel, error) {
	if p == nil || p.conn == nil {
		return nil, fmt.Errorf("publisher connection is unavailable")
	}

	ch, err := p.conn.GetChannel("publisher")
	if err != nil {
		return nil, fmt.Errorf("failed to get publisher channel: %w", err)
	}
	if p.ch == ch && !ch.IsClosed() {
		return ch, nil
	}

	if err := configurePublisherChannel(ch); err != nil {
		_ = ch.Close()
		return nil, err
	}
	p.ch = ch
	return ch, nil
}

func (p *Publisher) publishWithConfirm(ctx context.Context, exchange string, routingKey string, msg amqp.Publishing, errorPrefix string) error {
	if p == nil {
		return fmt.Errorf("publisher is nil")
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	ch, err := p.ensureChannelLocked()
	if err != nil {
		return err
	}

	confirm, err := ch.PublishWithDeferredConfirmWithContext(
		ctx,
		exchange,
		routingKey,
		false,
		false,
		msg,
	)
	if err != nil {
		// Force the next operation to ask Connection for a fresh channel. The
		// current message is returned to the caller so the delivery policy can
		// decide whether to retry or dead-letter it without duplicating here.
		if ch.IsClosed() && p.ch == ch {
			p.ch = nil
		}
		return fmt.Errorf("%s: %w", errorPrefix, err)
	}
	if confirm == nil {
		return fmt.Errorf("%s: broker confirmation is unavailable", errorPrefix)
	}
	if !confirm.Wait() {
		return fmt.Errorf("message not confirmed by broker")
	}
	return nil
}

// Publish sends a message to a queue with envelope wrapping
func (p *Publisher) Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error {
	messageID := uuid.New().String()

	// Create envelope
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

	// Create publishing context with timeout
	pubCtx, cancel := context.WithTimeout(ctx, publishTimeout)
	defer cancel()

	if err := p.publishWithConfirm(pubCtx, exchangeName, queue, amqp.Publishing{
		ContentType:     "application/json",
		ContentEncoding: "utf-8",
		DeliveryMode:    amqp.Persistent,
		MessageId:       messageID,
		Timestamp:       time.Now(),
		Body:            body,
	}, "failed to publish"); err != nil {
		return err
	}

	log.Printf("[publisher] Published message %s to %s", messageID, queue)
	return nil
}

// PublishResult is a helper for publishing result messages
func (p *Publisher) PublishResult(ctx context.Context, resultQueue string, taskID string, success bool, data any, errorMsg string) error {
	payload := map[string]any{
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

	if err := p.publishWithConfirm(pubCtx, exchange, routingKey, amqp.Publishing{
		ContentType:     "application/json",
		ContentEncoding: "utf-8",
		DeliveryMode:    amqp.Persistent,
		MessageId:       messageID,
		Timestamp:       time.Now(),
		Body:            body,
	}, "failed to publish raw"); err != nil {
		return err
	}

	log.Printf("[publisher] Published raw message %s to %s/%s", messageID, exchange, routingKey)
	return nil
}

// Close closes the publisher channel
func (p *Publisher) Close() error {
	if p == nil {
		return nil
	}

	p.mu.Lock()
	defer p.mu.Unlock()

	if p.ch != nil && !p.ch.IsClosed() {
		err := p.ch.Close()
		p.ch = nil
		return err
	}
	p.ch = nil
	return nil
}
