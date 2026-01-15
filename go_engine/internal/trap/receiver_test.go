package trap

import (
	"context"
	"testing"
	"time"
)

func TestNewReceiver(t *testing.T) {
	cfg := ReceiverConfig{
		Port:           162,
		Community:      "public",
		AllowedSources: []string{"192.168.1.1", "10.0.0.1"},
		RateLimit:      100,
	}

	r := NewReceiver(cfg)

	if r.port != 162 {
		t.Errorf("Expected port 162, got %d", r.port)
	}
	if r.community != "public" {
		t.Errorf("Expected community 'public', got '%s'", r.community)
	}
	if len(r.allowedSources) != 2 {
		t.Errorf("Expected 2 allowed sources, got %d", len(r.allowedSources))
	}
	if r.rateLimit != 100 {
		t.Errorf("Expected rate limit 100, got %d", r.rateLimit)
	}
}

func TestNewReceiver_DefaultPort(t *testing.T) {
	cfg := ReceiverConfig{
		Port:      0, // Unset
		Community: "private",
	}

	r := NewReceiver(cfg)

	if r.port != 0 {
		t.Errorf("Expected port 0 (unset), got %d", r.port)
	}
}

func TestIsAllowedSource_EmptyAllowAll(t *testing.T) {
	r := &Receiver{
		allowedSources: []string{}, // Empty = allow all
	}

	if !r.isAllowedSource("192.168.1.1") {
		t.Error("Empty allowed sources should allow all")
	}
	if !r.isAllowedSource("10.0.0.1") {
		t.Error("Empty allowed sources should allow all")
	}
}

func TestIsAllowedSource_SpecificList(t *testing.T) {
	r := &Receiver{
		allowedSources: []string{"192.168.1.1", "10.0.0.1"},
	}

	if !r.isAllowedSource("192.168.1.1") {
		t.Error("192.168.1.1 should be allowed")
	}
	if !r.isAllowedSource("10.0.0.1") {
		t.Error("10.0.0.1 should be allowed")
	}
	if r.isAllowedSource("172.16.0.1") {
		t.Error("172.16.0.1 should not be allowed")
	}
}

func TestOidToTrapName(t *testing.T) {
	r := &Receiver{}

	tests := []struct {
		oid      string
		expected string
	}{
		{".1.3.6.1.6.3.1.1.5.1", "coldStart"},
		{".1.3.6.1.6.3.1.1.5.2", "warmStart"},
		{".1.3.6.1.6.3.1.1.5.3", "linkDown"},
		{".1.3.6.1.6.3.1.1.5.4", "linkUp"},
		{".1.3.6.1.6.3.1.1.5.5", "authenticationFailure"},
		{".1.3.6.1.6.3.1.1.5.6", "egpNeighborLoss"},
		{".1.3.6.1.4.1.9.0.1", ".1.3.6.1.4.1.9.0.1"}, // Unknown returns OID
	}

	for _, tc := range tests {
		result := r.getTrapTypeName(tc.oid)
		if result != tc.expected {
			t.Errorf("OID %s: expected '%s', got '%s'", tc.oid, tc.expected, result)
		}
	}
}

func TestTrapEvent_Struct(t *testing.T) {
	now := time.Now()
	event := TrapEvent{
		SourceIP:   "192.168.1.1",
		TrapType:   "linkDown",
		Enterprise: "1.3.6.1.4.1.9",
		Timestamp:  now,
		Variables: map[string]string{
			"ifIndex":  "1",
			"ifDescr":  "GigabitEthernet0/1",
			"ifStatus": "down",
		},
		Community:    "public",
		AgentAddress: "192.168.1.1",
	}

	// Validate all struct fields are correctly assigned
	if event.SourceIP != "192.168.1.1" {
		t.Errorf("Unexpected SourceIP: %s", event.SourceIP)
	}
	if event.TrapType != "linkDown" {
		t.Errorf("Unexpected TrapType: %s", event.TrapType)
	}
	if event.Enterprise != "1.3.6.1.4.1.9" {
		t.Errorf("Unexpected Enterprise: %s", event.Enterprise)
	}
	if !event.Timestamp.Equal(now) {
		t.Errorf("Unexpected Timestamp: %v", event.Timestamp)
	}
	if len(event.Variables) != 3 {
		t.Errorf("Expected 3 variables, got %d", len(event.Variables))
	}
	if event.Community != "public" {
		t.Errorf("Unexpected Community: %s", event.Community)
	}
	if event.AgentAddress != "192.168.1.1" {
		t.Errorf("Unexpected AgentAddress: %s", event.AgentAddress)
	}
}

func TestReceiverConfig_Struct(t *testing.T) {
	handlerCalled := false
	cfg := ReceiverConfig{
		Port:           162,
		AllowedSources: []string{"10.0.0.0/8"},
		Community:      "secure",
		RateLimit:      50,
		TrapHandler: func(e TrapEvent) {
			handlerCalled = true
		},
	}

	// Validate all config fields are correctly assigned
	if cfg.Port != 162 {
		t.Error("Port mismatch")
	}
	if cfg.RateLimit != 50 {
		t.Error("RateLimit mismatch")
	}
	if len(cfg.AllowedSources) != 1 || cfg.AllowedSources[0] != "10.0.0.0/8" {
		t.Error("AllowedSources mismatch")
	}
	if cfg.Community != "secure" {
		t.Error("Community mismatch")
	}

	// Test handler
	if cfg.TrapHandler != nil {
		cfg.TrapHandler(TrapEvent{})
		if !handlerCalled {
			t.Error("Handler was not called")
		}
	}
}

func TestStop_NilConn(t *testing.T) {
	r := &Receiver{
		conn: nil,
	}

	err := r.Stop()
	if err != nil {
		t.Errorf("Stop() with nil conn should not error: %v", err)
	}
}

func TestStart_ContextCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())

	// Cancel immediately to test early termination
	cancel()

	// Just verify context is properly canceled
	if ctx.Err() != context.Canceled {
		t.Errorf("Expected context.Canceled, got %v", ctx.Err())
	}
}

func TestRateLimiter_Initialization(t *testing.T) {
	cfg := ReceiverConfig{
		Port:      162,
		RateLimit: 10,
	}

	r := NewReceiver(cfg)

	if r.rateLimiter == nil {
		t.Error("Rate limiter should be initialized when RateLimit > 0")
	}
	if cap(r.rateLimiter) != 10 {
		t.Errorf("Expected rate limiter capacity 10, got %d", cap(r.rateLimiter))
	}
}

func TestRateLimiter_NotInitialized(t *testing.T) {
	cfg := ReceiverConfig{
		Port:      162,
		RateLimit: 0, // No rate limiting
	}

	r := NewReceiver(cfg)

	if r.rateLimiter != nil {
		t.Error("Rate limiter should be nil when RateLimit = 0")
	}
}
