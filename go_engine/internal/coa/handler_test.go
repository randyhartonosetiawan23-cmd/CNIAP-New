package coa

import (
	"context"
	"encoding/json"
	"testing"
)

func TestHandler_HandleDisconnect_InvalidJSON(t *testing.T) {
	handler := &Handler{
		client: NewClient(),
	}

	invalidJSON := []byte(`{invalid json}`)
	err := handler.HandleDisconnect(context.Background(), invalidJSON)

	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

// Note: TestHandler_HandleDisconnect_ValidJSON removed because it requires
// a real NAS connection and publisher, which causes panic in unit tests.
// Integration testing is done via real infrastructure.

func TestHandler_HandleMassDisconnect_InvalidJSON(t *testing.T) {
	handler := &Handler{
		client: NewClient(),
	}

	invalidJSON := []byte(`not valid`)
	err := handler.HandleMassDisconnect(context.Background(), invalidJSON)

	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

func TestHandler_HandleCoAGeneric_InvalidJSON(t *testing.T) {
	handler := &Handler{
		client: NewClient(),
	}

	invalidJSON := []byte(`{broken`)
	err := handler.HandleCoAGeneric(context.Background(), invalidJSON)

	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

func TestDisconnectRequestJSON(t *testing.T) {
	req := DisconnectRequest{
		TaskID:        "task-001",
		Username:      "test@edu",
		NASIP:         "10.0.0.1",
		Secret:        "secret",
		AcctSessionID: "sess-123",
		NASPort:       3799,
	}

	data, err := json.Marshal(req)
	if err != nil {
		t.Fatalf("Failed to marshal: %v", err)
	}

	var parsed DisconnectRequest
	if err := json.Unmarshal(data, &parsed); err != nil {
		t.Fatalf("Failed to unmarshal: %v", err)
	}

	if parsed.TaskID != req.TaskID {
		t.Errorf("TaskID mismatch: got %s, want %s", parsed.TaskID, req.TaskID)
	}
	if parsed.Username != req.Username {
		t.Errorf("Username mismatch: got %s, want %s", parsed.Username, req.Username)
	}
}

func TestGenericCoARequestJSON(t *testing.T) {
	req := GenericCoARequest{
		TaskID: "coa-001",
		NASIP:  "10.0.0.1",
		Secret: "secret",
		Attributes: []RawAttribute{
			{ID: 1, Value: "username", DataType: "string"},
			{ID: 44, Value: "session-id", DataType: "string"},
		},
	}

	data, err := json.Marshal(req)
	if err != nil {
		t.Fatalf("Failed to marshal: %v", err)
	}

	var parsed GenericCoARequest
	if err := json.Unmarshal(data, &parsed); err != nil {
		t.Fatalf("Failed to unmarshal: %v", err)
	}

	if len(parsed.Attributes) != 2 {
		t.Errorf("Expected 2 attributes, got %d", len(parsed.Attributes))
	}
}

func TestRawAttribute_VSA(t *testing.T) {
	// Mikrotik VSA example
	attr := RawAttribute{
		ID:         26,    // VSA type
		VendorID:   14988, // Mikrotik
		VendorType: 8,     // Mikrotik-Rate-Limit
		Value:      "10M/10M",
		DataType:   "string",
	}

	if attr.VendorID != 14988 {
		t.Errorf("Expected VendorID 14988, got %d", attr.VendorID)
	}
	if attr.VendorType != 8 {
		t.Errorf("Expected VendorType 8, got %d", attr.VendorType)
	}
}

func TestClient_WithTimeout(t *testing.T) {
	c := NewClient()
	c.WithTimeout(10 * 1000000000) // 10 seconds in nanoseconds

	if c.timeout != 10*1000000000 {
		t.Errorf("Expected timeout 10s, got %v", c.timeout)
	}
}

func TestClient_WithRetries(t *testing.T) {
	c := NewClient()
	c.WithRetries(5)

	if c.retries != 5 {
		t.Errorf("Expected retries 5, got %d", c.retries)
	}
}
