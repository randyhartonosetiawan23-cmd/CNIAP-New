package queue

import (
	"context"
	"testing"


	"github.com/rabbitmq/amqp091-go"
)

// MockConnection simulates an AMQP connection
type MockConnection struct{}

func (m *MockConnection) Channel() (*amqp091.Channel, error) {
	return nil, nil // We won't use this directly in this mock test
}

func (m *MockConnection) Close() error {
	return nil
}

func (m *MockConnection) IsClosed() bool {
	return false
}

// TestIntegration_ConsumerWorkflow simulates the full consumer lifecycle
func TestIntegration_ConsumerWorkflow(t *testing.T) {
	// 1. Setup
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Create consumer with mocked connection (nil is fine for internal struct logic if we mock methods)
	// NOTE: In a real integration test, we would use a local RabbitMQ or a detailed mock.
	// Here we verify the handler registration and execution flow.
	consumer := &Consumer{
		conn:     nil, // We are testing the handler dispatch logic primarily here
		handlers: make(map[string]MessageHandler),
		ctx:      ctx,
		cancel:   cancel,
	}

	// 2. Register Handlers representing different domains
	results := make(chan string, 10)

	consumer.RegisterHandler("policy.update", func(ctx context.Context, body []byte) error {
		results <- "policy_updated"
		return nil
	})

	consumer.RegisterHandler("device.scan", func(ctx context.Context, body []byte) error {
		results <- "scan_started"
		return nil
	})

	// 3. Simulate Message Consumption (Directly invoking handler logic)
	// Since we can't easily mock the amqp.Consume channel without an interface,
	// we will manually trigger the handlers as if a message arrived.

	// Scenario A: Policy Update
	handler, exists := consumer.handlers["policy.update"]
	if !exists {
		t.Fatal("Handler 'policy.update' not registered")
	}
	err := handler(ctx, []byte(`{"id": 1}`))
	if err != nil {
		t.Errorf("Handler execution failed: %v", err)
	}

	// Scenario B: Device Scan
	handler, exists = consumer.handlers["device.scan"]
	if !exists {
		t.Fatal("Handler 'device.scan' not registered")
	}
	err = handler(ctx, []byte(`{"ip": "10.0.0.1"}`))
	if err != nil {
		t.Errorf("Handler execution failed: %v", err)
	}

	// 4. Verify Results
	close(results)
	
	usageCount := 0
	for res := range results {
		if res == "policy_updated" || res == "scan_started" {
			usageCount++
		}
	}

	if usageCount != 2 {
		t.Errorf("Expected 2 successful handler executions, got %d", usageCount)
	}
}
