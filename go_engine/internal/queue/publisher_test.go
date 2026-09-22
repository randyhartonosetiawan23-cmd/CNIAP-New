// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Replace panic expectations with safe publisher error coverage.
// REASON      : A transient RabbitMQ channel failure must not crash or panic the CoA worker.
// RISK        : Test-only change; no runtime or data contract is modified.
// MITIGATION  : Revert this test change; production rollback remains the captured remote backup.
// TESTING     : RED phase; focused queue tests must fail before the implementation change.
// APPROVAL    : Pending reviewer approval.
// REF         : none
// ============================================================
package queue

import (
	"context"
	"os"
	"testing"

	"github.com/google/uuid"
)

func TestNewPublisher_NilConnection(t *testing.T) {
	conn := NewConnection("amqp://localhost")

	_, err := NewPublisher(conn)
	if err == nil {
		t.Fatal("expected an error when RabbitMQ connection is unavailable")
	}
}

func TestPublisher_Close_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}
	err := p.Close()
	if err != nil {
		t.Errorf("Expected nil error %v", err)
	}
}

func TestPublisher_Publish_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}

	if err := p.Publish(context.Background(), "test.queue", "TestMsg", map[string]string{"foo": "bar"}, "corr-1"); err == nil {
		t.Fatal("expected an error when publisher channel is unavailable")
	}
}

func TestPublisher_PublishResult_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}

	if err := p.PublishResult(context.Background(), "test.result", "task-1", true, nil, ""); err == nil {
		t.Fatal("expected an error when publisher channel is unavailable")
	}
}

func TestPublisher_PublishRaw_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}

	if err := p.PublishRaw(context.Background(), "exchange", "routingKey", []byte("raw message")); err == nil {
		t.Fatal("expected an error when publisher channel is unavailable")
	}
}

func TestPublisher_ReinitializesClosedChannel(t *testing.T) {
	url := os.Getenv("CNIAP_TEST_RABBITMQ_URL")
	if url == "" {
		t.Skip("CNIAP_TEST_RABBITMQ_URL is not set")
	}

	conn := NewConnection(url)
	if err := conn.Connect(); err != nil {
		t.Fatalf("failed to connect to RabbitMQ test broker: %v", err)
	}
	defer func() { _ = conn.Close() }()

	publisher, err := NewPublisher(conn)
	if err != nil {
		t.Fatalf("failed to create publisher: %v", err)
	}
	defer func() { _ = publisher.Close() }()

	oldChannel := publisher.ch
	if oldChannel == nil {
		t.Fatal("expected publisher to own an initialized channel")
	}
	if err := oldChannel.Close(); err != nil {
		t.Fatalf("failed to close test channel: %v", err)
	}

	// Use an unbound routing key so the regression test cannot enqueue a
	// synthetic result into a production consumer queue.
	err = publisher.Publish(
		context.Background(),
		"go.coa.regression."+uuid.NewString(),
		"QueueReconnectRegression",
		map[string]string{"test": "publisher-channel-refresh"},
		uuid.NewString(),
	)
	if err != nil {
		t.Fatalf("publisher did not recover from a closed channel: %v", err)
	}
	if publisher.ch == oldChannel {
		t.Fatal("publisher retained the closed channel")
	}
}

func TestPublisher_ReinitializesAfterConnectionReconnect(t *testing.T) {
	url := os.Getenv("CNIAP_TEST_RABBITMQ_URL")
	if url == "" {
		t.Skip("CNIAP_TEST_RABBITMQ_URL is not set")
	}

	conn := NewConnection(url)
	if err := conn.Connect(); err != nil {
		t.Fatalf("failed to connect to RabbitMQ test broker: %v", err)
	}
	defer func() { _ = conn.Close() }()

	publisher, err := NewPublisher(conn)
	if err != nil {
		t.Fatalf("failed to create publisher: %v", err)
	}
	defer func() { _ = publisher.Close() }()

	oldChannel := publisher.ch
	if err := conn.Connect(); err != nil {
		t.Fatalf("failed to reconnect to RabbitMQ test broker: %v", err)
	}

	err = publisher.Publish(
		context.Background(),
		"go.coa.regression."+uuid.NewString(),
		"QueueConnectionReconnectRegression",
		map[string]string{"test": "publisher-connection-refresh"},
		uuid.NewString(),
	)
	if err != nil {
		t.Fatalf("publisher did not recover after connection replacement: %v", err)
	}
	if publisher.ch == oldChannel {
		t.Fatal("publisher retained a channel from the replaced connection")
	}
}
