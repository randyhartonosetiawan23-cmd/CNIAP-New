// Package main — root-level integration flow tests for the Go Engine.
//
// These tests exercise multi-package flows without requiring live
// infrastructure (RabbitMQ, Redis) by using in-process stubs that implement
// the exported accounting.MessagePublisher and accounting.SessionCache interfaces.
package main

import (
	"context"
	"encoding/json"
	"sync"
	"testing"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/accounting"
	"github.com/stretchr/testify/assert"
)

// ── In-process stubs (implement accounting exported interfaces) ───────────

type capturePublisher struct {
	mu       sync.Mutex
	exchange string
	keys     []string
	bodies   [][]byte
}

func (p *capturePublisher) PublishRaw(_ context.Context, exchange, routingKey string, body []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.exchange = exchange
	p.keys = append(p.keys, routingKey)
	p.bodies = append(p.bodies, body)
	return nil
}

// Verify compile-time conformance.
var _ accounting.MessagePublisher = (*capturePublisher)(nil)

type noopCache struct{}

func (c *noopCache) SetCache(_ string, _ any, _ time.Duration) error { return nil }
func (c *noopCache) GetCacheString(_ string) (string, error)         { return "", nil }
func (c *noopCache) SetAdd(_ string, _ ...any) error                 { return nil }
func (c *noopCache) SetRemove(_ string, _ ...any) error              { return nil }
func (c *noopCache) Keys(_ string) ([]string, error)                 { return nil, nil }

var _ accounting.SessionCache = (*noopCache)(nil)

// ── Integration: full accounting lifecycle flow ───────────────────────────

// TestAccountingLifecycle_StartToStop exercises the complete
// Start → Interim → Stop message flow through the accounting handler,
// verifying routing keys and JSON payloads without live infrastructure.
func TestAccountingLifecycle_StartToStop(t *testing.T) {
	pub := &capturePublisher{}
	h := accounting.NewHandlerWithDeps(pub, &noopCache{})

	records := []*accounting.AccountingRecord{
		{
			AcctSessionID:  "cycle-001",
			Username:       "bob",
			NASIP:          "10.0.1.1",
			AcctStatusType: accounting.AccountingStart,
			StatusTypeStr:  "Start",
		},
		{
			AcctSessionID:    "cycle-001",
			Username:         "bob",
			NASIP:            "10.0.1.1",
			AcctStatusType:   accounting.AccountingInterimUpdate,
			StatusTypeStr:    "Interim-Update",
			AcctInputOctets:  1_000_000,
			AcctOutputOctets: 500_000,
		},
		{
			AcctSessionID:    "cycle-001",
			Username:         "bob",
			NASIP:            "10.0.1.1",
			AcctStatusType:   accounting.AccountingStop,
			StatusTypeStr:    "Stop",
			AcctInputOctets:  5_000_000,
			AcctOutputOctets: 2_500_000,
		},
	}

	for _, r := range records {
		h.HandleRecord(r)
	}

	pub.mu.Lock()
	defer pub.mu.Unlock()

	assert.Equal(t, 3, len(pub.keys), "expected 3 published messages")
	assert.Equal(t, "accounting.start", pub.keys[0])
	assert.Equal(t, "accounting.interim", pub.keys[1])
	assert.Equal(t, "accounting.stop", pub.keys[2])

	// Verify each body is valid JSON with correct session_id.
	for i, body := range pub.bodies {
		var m map[string]any
		assert.NoError(t, json.Unmarshal(body, &m), "body %d must be valid JSON", i)
		assert.Equal(t, "cycle-001", m["acct_session_id"], "session_id in body %d", i)
	}
}

// TestAccountingMultipleUsers_IndependentSessions checks that messages for
// different users are independently published without cross-contamination.
func TestAccountingMultipleUsers_IndependentSessions(t *testing.T) {
	pub := &capturePublisher{}
	h := accounting.NewHandlerWithDeps(pub, &noopCache{})

	users := []struct{ session, user, nas string }{
		{"sess-alice", "alice", "10.0.0.1"},
		{"sess-bob", "bob", "10.0.0.2"},
		{"sess-carol", "carol", "10.0.0.3"},
	}
	for _, u := range users {
		h.HandleRecord(&accounting.AccountingRecord{
			AcctSessionID:  u.session,
			Username:       u.user,
			NASIP:          u.nas,
			AcctStatusType: accounting.AccountingStart,
			StatusTypeStr:  "Start",
		})
	}

	pub.mu.Lock()
	defer pub.mu.Unlock()

	assert.Equal(t, 3, len(pub.keys))
	for _, key := range pub.keys {
		assert.Equal(t, "accounting.start", key)
	}

	expectedUsers := []string{"alice", "bob", "carol"}
	for i, body := range pub.bodies {
		var m map[string]any
		assert.NoError(t, json.Unmarshal(body, &m))
		assert.Equal(t, expectedUsers[i], m["username"],
			"payload %d must carry user %s", i, expectedUsers[i])
	}
}

// TestNASEvents_NoSessionSideEffects verifies that NAS-On/Off events are
// published and carry distinct routing keys.
func TestNASEvents_NoSessionSideEffects(t *testing.T) {
	pub := &capturePublisher{}
	h := accounting.NewHandlerWithDeps(pub, &noopCache{})

	h.HandleRecord(&accounting.AccountingRecord{
		AcctStatusType: accounting.AccountingOn,
		StatusTypeStr:  "Accounting-On",
		NASIP:          "10.10.10.1",
	})
	h.HandleRecord(&accounting.AccountingRecord{
		AcctSessionID:  "sess-after-nas",
		Username:       "dave",
		NASIP:          "10.10.10.1",
		AcctStatusType: accounting.AccountingStart,
		StatusTypeStr:  "Start",
	})

	pub.mu.Lock()
	defer pub.mu.Unlock()

	assert.Equal(t, 2, len(pub.keys))
	assert.Equal(t, "accounting.nas_on", pub.keys[0])
	assert.Equal(t, "accounting.start", pub.keys[1])
}

// TestInterim_PayloadCarriesUsageStats verifies that Interim-Update payloads
// include bandwidth usage data that Python's consumer relies on for live monitoring.
func TestInterim_PayloadCarriesUsageStats(t *testing.T) {
	pub := &capturePublisher{}
	h := accounting.NewHandlerWithDeps(pub, &noopCache{})

	h.HandleRecord(&accounting.AccountingRecord{
		AcctSessionID:    "sess-interim",
		Username:         "eve",
		NASIP:            "10.0.5.1",
		AcctStatusType:   accounting.AccountingInterimUpdate,
		StatusTypeStr:    "Interim-Update",
		AcctInputOctets:  8_388_608,
		AcctOutputOctets: 4_194_304,
	})

	pub.mu.Lock()
	defer pub.mu.Unlock()

	assert.Equal(t, 1, len(pub.bodies))
	var m map[string]any
	assert.NoError(t, json.Unmarshal(pub.bodies[0], &m))
	assert.Equal(t, float64(8_388_608), m["acct_input_octets"])
	assert.Equal(t, float64(4_194_304), m["acct_output_octets"])
}

// TestTimeout_ChannelDoesNotBlock ensures the handler doesn't block the
// caller even under high load (tests that publishing is non-blocking).
func TestTimeout_HandlerDoesNotBlock(t *testing.T) {
	pub := &capturePublisher{}
	h := accounting.NewHandlerWithDeps(pub, &noopCache{})

	done := make(chan bool, 1)
	go func() {
		for i := range 50 {
			h.HandleRecord(&accounting.AccountingRecord{
				AcctSessionID:   "load-test",
				Username:        "user",
				NASIP:           "10.0.0.1",
				AcctStatusType:  accounting.AccountingInterimUpdate,
				StatusTypeStr:   "Interim-Update",
				AcctInputOctets: uint64(i) * 1000,
			})
		}
		done <- true
	}()

	select {
	case <-done:
		assert.True(t, true, "50 HandleRecord calls completed without blocking")
	case <-time.After(5 * time.Second):
		assert.Fail(t, "HandleRecord blocked for >5 seconds on 50 calls")
	}
}
