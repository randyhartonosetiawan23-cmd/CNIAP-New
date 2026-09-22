// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Add regression coverage for bounded consumer redelivery.
// REASON      : CoA side effects can already be sent when result publishing fails; infinite requeue repeats them.
// RISK        : Test-only change; no runtime or data contract is modified.
// MITIGATION  : Revert this test change; production rollback remains the captured remote backup.
// TESTING     : RED phase; the redelivered handler-error test must fail before implementation.
// APPROVAL    : Pending reviewer approval.
// REF         : none
// ============================================================
package queue

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	amqp "github.com/rabbitmq/amqp091-go"
)

type recordingAcknowledger struct {
	ackCalls    int
	nackCalls   int
	rejectCalls int
	requeue     []bool
}

func (a *recordingAcknowledger) Ack(_ uint64, _ bool) error {
	a.ackCalls++
	return nil
}

func (a *recordingAcknowledger) Nack(_ uint64, _ bool, requeue bool) error {
	a.nackCalls++
	a.requeue = append(a.requeue, requeue)
	return nil
}

func (a *recordingAcknowledger) Reject(_ uint64, _ bool) error {
	a.rejectCalls++
	return nil
}

// =============================================================================
// Consumer Creation Tests
// =============================================================================

func TestNewConsumer_Initialization(t *testing.T) {
	// Create consumer without actual connection (for struct testing)
	consumer := &Consumer{
		handlers: make(map[string]MessageHandler),
	}

	if consumer.handlers == nil {
		t.Error("Expected handlers map to be initialized")
	}

	if len(consumer.handlers) != 0 {
		t.Errorf("Expected 0 handlers, got %d", len(consumer.handlers))
	}
}

// =============================================================================
// Handler Registration Tests
// =============================================================================

func TestRegisterHandler(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	consumer := &Consumer{
		conn:     nil,
		handlers: make(map[string]MessageHandler),
		ctx:      ctx,
		cancel:   cancel,
	}

	// Register handler
	handler := func(ctx context.Context, body []byte) error {
		return nil
	}

	consumer.RegisterHandler("go.test.queue", handler)

	if _, exists := consumer.handlers["go.test.queue"]; !exists {
		t.Error("Expected handler to be registered")
	}

	if len(consumer.handlers) != 1 {
		t.Errorf("Expected 1 handler, got %d", len(consumer.handlers))
	}
}

func TestRegisterHandler_Multiple(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	consumer := &Consumer{
		conn:     nil,
		handlers: make(map[string]MessageHandler),
		ctx:      ctx,
		cancel:   cancel,
	}

	// Register multiple handlers
	consumer.RegisterHandler("go.coa.disconnect", func(ctx context.Context, body []byte) error { return nil })
	consumer.RegisterHandler("go.snmp.poll", func(ctx context.Context, body []byte) error { return nil })
	consumer.RegisterHandler("go.zabbix.sync", func(ctx context.Context, body []byte) error { return nil })

	if len(consumer.handlers) != 3 {
		t.Errorf("Expected 3 handlers, got %d", len(consumer.handlers))
	}
}

// =============================================================================
// Message Envelope Tests
// =============================================================================

func TestMessageEnvelope_Parse(t *testing.T) {
	envelope := struct {
		MessageID     string          `json:"message_id"`
		Source        string          `json:"source"`
		Destination   string          `json:"destination"`
		MessageType   string          `json:"message_type"`
		Timestamp     string          `json:"timestamp"`
		Payload       json.RawMessage `json:"payload"`
		CorrelationID string          `json:"correlation_id,omitempty"`
	}{}

	data := []byte(`{
		"message_id": "msg-001",
		"source": "backend",
		"destination": "go_engine",
		"message_type": "coa.disconnect",
		"timestamp": "2026-12-21T17:00:00Z",
		"payload": {"username": "testuser", "nas_ip": "192.168.1.1"},
		"correlation_id": "corr-001"
	}`)

	if err := json.Unmarshal(data, &envelope); err != nil {
		t.Fatalf("Failed to parse envelope: %v", err)
	}

	if envelope.MessageID != "msg-001" {
		t.Errorf("Expected MessageID='msg-001', got '%s'", envelope.MessageID)
	}

	if envelope.Source != "backend" {
		t.Errorf("Expected Source='backend', got '%s'", envelope.Source)
	}

	if envelope.MessageType != "coa.disconnect" {
		t.Errorf("Expected MessageType='coa.disconnect', got '%s'", envelope.MessageType)
	}
}

func TestMessageEnvelope_InvalidJSON(t *testing.T) {
	envelope := struct {
		MessageID string `json:"message_id"`
	}{}

	data := []byte(`{invalid json}`)

	err := json.Unmarshal(data, &envelope)
	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

// =============================================================================
// Handler Error Handling Tests
// =============================================================================

func TestHandler_Success(t *testing.T) {
	successHandler := func(_ context.Context, _ []byte) error {
		return nil
	}

	err := successHandler(context.Background(), []byte(`{"test": "data"}`))
	if err != nil {
		t.Errorf("Expected no error, got %v", err)
	}
}

func TestHandler_Error(t *testing.T) {
	errorHandler := func(_ context.Context, _ []byte) error {
		return errors.New("processing failed")
	}

	err := errorHandler(context.Background(), []byte(`{"test": "data"}`))
	if err == nil {
		t.Error("Expected error, got nil")
	}
	if err.Error() != "processing failed" {
		t.Errorf("Expected 'processing failed', got '%s'", err.Error())
	}
}

func TestConsumer_RedeliveredHandlerErrorDoesNotRequeue(t *testing.T) {
	consumer := NewConsumer(nil)
	acknowledger := &recordingAcknowledger{}
	message := amqp.Delivery{
		Acknowledger: acknowledger,
		DeliveryTag:  1,
		MessageId:    "coa-result-publish-failure",
		Redelivered:  true,
		Body:         []byte(`{"message_id":"msg-1","payload":{}}`),
	}

	consumer.handleMessage(message, func(context.Context, []byte) error {
		return errors.New("result publish failed after side effect")
	})

	if acknowledger.nackCalls != 1 {
		t.Fatalf("expected one nack, got %d", acknowledger.nackCalls)
	}
	if len(acknowledger.requeue) != 1 || acknowledger.requeue[0] {
		t.Fatalf("expected redelivered failure to be dead-lettered, requeue history: %v", acknowledger.requeue)
	}
}

func TestConsumer_FirstHandlerErrorRequeues(t *testing.T) {
	consumer := NewConsumer(nil)
	acknowledger := &recordingAcknowledger{}
	message := amqp.Delivery{
		Acknowledger: acknowledger,
		DeliveryTag:  1,
		MessageId:    "transient-handler-failure",
		Body:         []byte(`{"message_id":"msg-1","payload":{}}`),
	}

	consumer.handleMessage(message, func(context.Context, []byte) error {
		return errors.New("transient failure")
	})

	if acknowledger.nackCalls != 1 {
		t.Fatalf("expected one nack, got %d", acknowledger.nackCalls)
	}
	if len(acknowledger.requeue) != 1 || !acknowledger.requeue[0] {
		t.Fatalf("expected first failure to be requeued, requeue history: %v", acknowledger.requeue)
	}
}

// =============================================================================
// Consumer Stop Tests
// =============================================================================

func TestConsumer_Stop(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())

	consumer := &Consumer{
		conn:     nil,
		handlers: make(map[string]MessageHandler),
		ctx:      ctx,
		cancel:   cancel,
	}

	// Stop should not panic
	consumer.Stop()

	select {
	case <-consumer.ctx.Done():
		// Expected - context should be cancelled
	default:
		t.Error("Expected context to be cancelled after Stop")
	}
}

// =============================================================================
// Payload Parsing Tests
// =============================================================================

func TestPayload_CoADisconnect(t *testing.T) {
	type CoAPayload struct {
		Username  string `json:"username"`
		NasIP     string `json:"nas_ip"`
		SessionID string `json:"session_id,omitempty"`
		NasSecret string `json:"nas_secret,omitempty"`
	}

	data := []byte(`{
		"username": "student@campus.edu",
		"nas_ip": "192.168.100.1",
		"session_id": "sess-12345"
	}`)

	var payload CoAPayload
	if err := json.Unmarshal(data, &payload); err != nil {
		t.Fatalf("Failed to parse payload: %v", err)
	}

	if payload.Username != "student@campus.edu" {
		t.Errorf("Expected Username='student@campus.edu', got '%s'", payload.Username)
	}

	if payload.NasIP != "192.168.100.1" {
		t.Errorf("Expected NasIP='192.168.100.1', got '%s'", payload.NasIP)
	}
}

func TestPayload_SNMPPoll(t *testing.T) {
	type SNMPPayload struct {
		Target    string   `json:"target"`
		Community string   `json:"community"`
		OIDs      []string `json:"oids"`
	}

	data := []byte(`{
		"target": "192.168.1.1",
		"community": "cniap_dev_2026",
		"oids": [".1.3.6.1.2.1.1.1.0", ".1.3.6.1.2.1.1.3.0"]
	}`)

	var payload SNMPPayload
	if err := json.Unmarshal(data, &payload); err != nil {
		t.Fatalf("Failed to parse payload: %v", err)
	}

	if payload.Target != "192.168.1.1" {
		t.Errorf("Expected Target='192.168.1.1', got '%s'", payload.Target)
	}

	if len(payload.OIDs) != 2 {
		t.Errorf("Expected 2 OIDs, got %d", len(payload.OIDs))
	}
}
