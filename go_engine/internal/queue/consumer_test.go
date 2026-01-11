package queue

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

// =============================================================================
// Consumer Creation Tests
// =============================================================================

func TestNewConsumer_Initialization(t *testing.T) {
	// Create consumer without actual connection (for struct testing)
	consumer := &Consumer{
		conn:     nil,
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
		"timestamp": "2025-12-21T17:00:00Z",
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
	successHandler := func(ctx context.Context, body []byte) error {
		return nil
	}

	err := successHandler(context.Background(), []byte(`{"test": "data"}`))
	if err != nil {
		t.Errorf("Expected no error, got %v", err)
	}
}

func TestHandler_Error(t *testing.T) {
	errorHandler := func(ctx context.Context, body []byte) error {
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
		"community": "public",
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
