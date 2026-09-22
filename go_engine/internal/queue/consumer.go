// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Bound handler-error redelivery before dead-lettering.
// REASON      : A CoA side effect may complete before result publication fails; unconditional requeue caused an infinite repeat loop.
// RISK        : A second handler failure is routed to the configured DLX instead of being retried again.
// MITIGATION  : Inspect/replay the DLQ message after fixing the dependency; roll back this file from the captured remote backup if required.
// TESTING     : Redelivered and first-failure regression tests; full Go race, vet, and broker integration validation remain required.
// APPROVAL    : Pending reviewer approval.
// REF         : none
// ============================================================
// Package queue provides RabbitMQ consumer for Go Engine
//
// Responsibilities:
//   - Consume messages from go.* queues
//   - Manual acknowledgment for reliability
//   - Concurrent message processing with goroutines
//   - Error handling with Dead Letter Queue (DLQ)
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sync"

	amqp "github.com/rabbitmq/amqp091-go"
)

// MessageHandler processes incoming messages
type MessageHandler func(ctx context.Context, body []byte) error

// Consumer consumes messages from RabbitMQ queues
type Consumer struct {
	conn     *Connection
	handlers map[string]MessageHandler
	wg       sync.WaitGroup
	ctx      context.Context
	cancel   context.CancelFunc
}

// NewConsumer creates a new queue consumer
func NewConsumer(conn *Connection) *Consumer {
	ctx, cancel := context.WithCancel(context.Background())

	return &Consumer{
		conn:     conn,
		handlers: make(map[string]MessageHandler),
		ctx:      ctx,
		cancel:   cancel,
	}
}

// RegisterHandler registers a message handler for a queue
func (c *Consumer) RegisterHandler(queue string, handler MessageHandler) {
	c.handlers[queue] = handler
	log.Printf("[consumer] Registered handler for queue: %s", queue)
}

// Start begins consuming from all registered queues
func (c *Consumer) Start() error {
	for queue, handler := range c.handlers {
		if err := c.startQueueConsumer(queue, handler); err != nil {
			return fmt.Errorf("failed to start consumer for %s: %w", queue, err)
		}
	}

	log.Printf("[consumer] Started consuming from %d queues", len(c.handlers))
	return nil
}

// startQueueConsumer starts a consumer for a specific queue
func (c *Consumer) startQueueConsumer(queue string, handler MessageHandler) error {
	ch, err := c.conn.GetChannel(fmt.Sprintf("consumer-%s", queue))
	if err != nil {
		return err
	}

	// [PERF] Set QoS (prefetch) to prevent message floods
	// Reference: https://www.rabbitmq.com/docs/consumer-prefetch
	if err := ch.Qos(
		10,    // prefetch count
		0,     // prefetch size (0 = unlimited)
		false, // global (false = per-consumer)
	); err != nil {
		return fmt.Errorf("failed to set QoS: %w", err)
	}

	// Declare queue (idempotent)
	q, err := ch.QueueDeclare(
		queue, // name
		true,  // durable
		false, // delete when unused
		false, // exclusive
		false, // no-wait
		nil,   // arguments
	)
	if err != nil {
		return fmt.Errorf("failed to declare queue: %w", err)
	}

	// Declare exchange to ensure it exists
	if err := ch.ExchangeDeclare(
		"cniap.direct", // name
		"direct",       // type
		true,           // durable
		false,          // auto-deleted
		false,          // internal
		false,          // no-wait
		nil,            // arguments
	); err != nil {
		return fmt.Errorf("failed to declare exchange: %w", err)
	}

	// Bind queue to the correct exchange
	if err := ch.QueueBind(
		q.Name,         // queue name
		queue,          // routing key (same as queue name)
		"cniap.direct", // exchange
		false,
		nil,
	); err != nil {
		return fmt.Errorf("failed to bind queue to exchange: %w", err)
	}

	// Start consuming
	msgs, err := ch.Consume(
		q.Name, // queue
		"",     // consumer tag (auto-generated)
		false,  // auto-ack (FALSE for manual ack)
		false,  // exclusive
		false,  // no-local
		false,  // no-wait
		nil,    // args
	)
	if err != nil {
		return fmt.Errorf("failed to start consumer: %w", err)
	}

	// Process messages in goroutine
	c.wg.Add(1)
	go c.processMessages(queue, msgs, handler)

	log.Printf("[consumer] Started consumer for queue: %s", queue)
	return nil
}

// processMessages processes incoming messages from a queue
func (c *Consumer) processMessages(queue string, msgs <-chan amqp.Delivery, handler MessageHandler) {
	defer c.wg.Done()

	for {
		select {
		case msg, ok := <-msgs:
			if !ok {
				log.Printf("[consumer] Channel closed for queue: %s", queue)
				return
			}

			// Process message
			c.handleMessage(msg, handler)

		case <-c.ctx.Done():
			log.Printf("[consumer] Stopping consumer for queue: %s", queue)
			return
		}
	}
}

// handleMessage processes a single message
func (c *Consumer) handleMessage(msg amqp.Delivery, handler MessageHandler) {
	log.Printf("[consumer] Received message: %s (type: %s)", msg.MessageId, msg.Type)

	// Parse message envelope
	var envelope struct {
		MessageID     string          `json:"message_id"`
		Source        string          `json:"source"`
		Destination   string          `json:"destination"`
		MessageType   string          `json:"message_type"`
		Timestamp     string          `json:"timestamp"`
		Payload       json.RawMessage `json:"payload"`
		CorrelationID string          `json:"correlation_id,omitempty"`
	}

	if err := json.Unmarshal(msg.Body, &envelope); err != nil {
		log.Printf("[consumer] Failed to parse envelope: %v", err)
		// [SECURITY] Reject malformed messages (won't be requeued)
		if err := msg.Reject(false); err != nil {
			log.Printf("[consumer] Failed to reject message: %v", err)
		}
		return
	}

	// Call handler with payload
	if err := handler(c.ctx, envelope.Payload); err != nil {
		log.Printf("[consumer] Handler error: %v", err)

		// Retry a first failure once. A requeued AMQP delivery is marked as
		// redelivered; do not requeue it again or a poison message can repeat an
		// already-completed CoA/PoD side effect indefinitely. Requeue=false lets
		// the configured dead-letter policy handle the failed delivery.
		requeue := !msg.Redelivered
		if err := msg.Nack(false, requeue); err != nil {
			log.Printf("[consumer] Failed to nack message: %v", err)
		}
		return
	}

	// [AUDIT] Acknowledge successful processing
	if err := msg.Ack(false); err != nil {
		log.Printf("[consumer] Failed to ack message: %v", err)
	}

	log.Printf("[consumer] Processed message: %s", envelope.MessageID)
}

// Stop gracefully stops all consumers
func (c *Consumer) Stop() {
	log.Println("[consumer] Stopping all consumers...")
	c.cancel()
	c.wg.Wait()
	log.Println("[consumer] All consumers stopped")
}
