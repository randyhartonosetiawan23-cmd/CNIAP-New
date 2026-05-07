// Package accounting — unit tests for Handler.
//
// Tests use in-process stub implementations of messagePublisher and sessionCache
// so no real Redis or RabbitMQ connections are required.
package accounting

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// ──────────────────────────────────────────────────────────────────────────────
// Stub: messagePublisher
// ──────────────────────────────────────────────────────────────────────────────

type publishCall struct {
	exchange   string
	routingKey string
	body       []byte
}

type stubPublisher struct {
	mu       sync.Mutex
	calls    []publishCall
	failNext bool
}

func (p *stubPublisher) PublishRaw(_ context.Context, exchange, routingKey string, body []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.failNext {
		p.failNext = false
		return errors.New("simulated publish failure")
	}
	p.calls = append(p.calls, publishCall{exchange, routingKey, body})
	return nil
}

func (p *stubPublisher) lastCall() (publishCall, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.calls) == 0 {
		return publishCall{}, false
	}
	return p.calls[len(p.calls)-1], true
}

func (p *stubPublisher) callCount() int {
	p.mu.Lock()
	defer p.mu.Unlock()
	return len(p.calls)
}

// ──────────────────────────────────────────────────────────────────────────────
// Stub: sessionCache
// ──────────────────────────────────────────────────────────────────────────────

type stubCache struct {
	mu   sync.Mutex
	kv   map[string]string
	sets map[string]map[string]struct{}
}

func newStubCache() *stubCache {
	return &stubCache{
		kv:   make(map[string]string),
		sets: make(map[string]map[string]struct{}),
	}
}

func (c *stubCache) SetCache(key string, value any, _ time.Duration) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	switch v := value.(type) {
	case string:
		c.kv[key] = v
	default:
		b, _ := json.Marshal(v)
		c.kv[key] = string(b)
	}
	return nil
}

func (c *stubCache) GetCacheString(key string) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.kv[key], nil
}

func anyToStr(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	b, _ := json.Marshal(v)
	return string(b)
}

func (c *stubCache) SetAdd(key string, members ...any) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.sets[key]; !ok {
		c.sets[key] = make(map[string]struct{})
	}
	for _, m := range members {
		c.sets[key][anyToStr(m)] = struct{}{}
	}
	return nil
}

func (c *stubCache) SetRemove(key string, members ...any) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if s, ok := c.sets[key]; ok {
		for _, m := range members {
			delete(s, anyToStr(m))
		}
	}
	return nil
}

func (c *stubCache) Keys(pattern string) ([]string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	prefix := strings.TrimSuffix(pattern, "*")
	var out []string
	for k := range c.kv {
		if strings.HasPrefix(k, prefix) {
			out = append(out, k)
		}
	}
	return out, nil
}

func (c *stubCache) setContains(key, member string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	s, ok := c.sets[key]
	if !ok {
		return false
	}
	_, found := s[member]
	return found
}

func (c *stubCache) setCount(key string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.sets[key])
}

func (c *stubCache) get(key string) string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.kv[key]
}

// ──────────────────────────────────────────────────────────────────────────────
// Test helpers
// ──────────────────────────────────────────────────────────────────────────────

func newTestHandler(pub *stubPublisher, cache *stubCache) *Handler {
	return &Handler{
		publisher: pub,
		cache:     cache,
		logger:    slog.New(slog.NewTextHandler(io.Discard, nil)),
		secrets:   make(map[string]string),
	}
}

func baseRecord(statusType AccountingType) *AccountingRecord {
	return &AccountingRecord{
		AcctSessionID:    "sess-abc-123",
		Username:         "student01",
		NASIP:            "10.0.1.1",
		FramedIPAddress:  "172.16.0.50",
		CallingStationID: "AA:BB:CC:DD:EE:FF",
		CalledStationID:  "campus-wifi",
		AcctStatusType:   statusType,
		StatusTypeStr:    statusType.String(),
		EventTimestamp:   time.Now().UTC(),
	}
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: HandleRecord — routing key for all five status types
// ──────────────────────────────────────────────────────────────────────────────

func TestHandleRecord_RoutingKeys(t *testing.T) {
	tests := []struct {
		name           string
		statusType     AccountingType
		wantRoutingKey string
	}{
		{"Start", AccountingStart, "accounting.start"},
		{"Stop", AccountingStop, "accounting.stop"},
		{"InterimUpdate", AccountingInterimUpdate, "accounting.interim"},
		{"NAS-On", AccountingOn, "accounting.nas_on"},
		{"NAS-Off", AccountingOff, "accounting.nas_off"},
		{"Unknown/default", AccountingType(99), "accounting.update"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			pub := &stubPublisher{}
			h := newTestHandler(pub, newStubCache())
			h.HandleRecord(baseRecord(tc.statusType))

			call, ok := pub.lastCall()
			if !ok {
				t.Fatal("expected publish call but got none")
			}
			assert.Equal(t, "go.radius.accounting", call.exchange)
			assert.Equal(t, tc.wantRoutingKey, call.routingKey)
		})
	}
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: HandleRecord — JSON payload correctness
// ──────────────────────────────────────────────────────────────────────────────

func TestHandleRecord_PayloadIsValidJSON(t *testing.T) {
	pub := &stubPublisher{}
	h := newTestHandler(pub, newStubCache())

	record := baseRecord(AccountingStart)
	record.AcctInputOctets = 1024
	record.AcctOutputOctets = 2048
	h.HandleRecord(record)

	call, ok := pub.lastCall()
	if !ok {
		t.Fatal("no publish call")
	}
	var decoded AccountingRecord
	if err := json.Unmarshal(call.body, &decoded); err != nil {
		t.Fatalf("payload is not valid JSON: %v", err)
	}
	assert.Equal(t, "sess-abc-123", decoded.AcctSessionID)
	assert.Equal(t, "student01", decoded.Username)
	assert.Equal(t, uint64(1024), decoded.AcctInputOctets)
	assert.Equal(t, uint64(2048), decoded.AcctOutputOctets)
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: HandleRecord — edge cases
// ──────────────────────────────────────────────────────────────────────────────

func TestHandleRecord_EmptySessionID_StillPublishes(t *testing.T) {
	pub := &stubPublisher{}
	cache := newStubCache()
	h := newTestHandler(pub, cache)

	record := baseRecord(AccountingStart)
	record.AcctSessionID = ""
	h.HandleRecord(record)

	assert.Equal(t, 1, pub.callCount(), "must publish even with empty session ID")
	assert.Empty(t, cache.kv, "empty session ID must skip cache writes")
	assert.Empty(t, cache.sets)
}

func TestHandleRecord_PublishFailure_CacheStillUpdated(t *testing.T) {
	pub := &stubPublisher{failNext: true}
	cache := newStubCache()
	h := newTestHandler(pub, cache)

	assert.NotPanics(t, func() {
		h.HandleRecord(baseRecord(AccountingStart))
	})
	// Since cache update is intentionally done BEFORE publish for policy accuracy,
	// cache should still be populated even when Rabbit publish fails.
	assert.NotEmpty(t, cache.kv)
	assert.NotEmpty(t, cache.sets)
	assert.True(t, cache.setContains("radius:active_sessions", "sess-abc-123"))
	assert.True(t, cache.setContains("radius:user_sessions:student01", "sess-abc-123"))
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: updateSessionCache — Start writes correct Redis keys
// ──────────────────────────────────────────────────────────────────────────────

func TestSessionCache_Start_WritesCorrectKeys(t *testing.T) {
	pub := &stubPublisher{}
	cache := newStubCache()
	h := newTestHandler(pub, cache)
	h.HandleRecord(baseRecord(AccountingStart))

	raw := cache.get("radius:session:sess-abc-123")
	if raw == "" {
		t.Fatal("radius:session:sess-abc-123 key missing after Start")
	}
	var data map[string]any
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		t.Fatalf("invalid session JSON: %v", err)
	}
	assert.Equal(t, "student01", data["username"])
	assert.Equal(t, "active", data["status"])

	assert.True(t, cache.setContains("radius:active_sessions", "sess-abc-123"))
	assert.True(t, cache.setContains("radius:user_sessions:student01", "sess-abc-123"))
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: updateSessionCache — Stop removes from sets
// ──────────────────────────────────────────────────────────────────────────────

func TestSessionCache_Stop_RemovesFromSets(t *testing.T) {
	pub := &stubPublisher{}
	cache := newStubCache()
	h := newTestHandler(pub, cache)

	h.HandleRecord(baseRecord(AccountingStart))
	if !cache.setContains("radius:active_sessions", "sess-abc-123") {
		t.Fatal("session not in active_sessions after Start")
	}

	stop := baseRecord(AccountingStop)
	stop.AcctSessionTime = 3600
	stop.AcctInputOctets = 512
	stop.AcctOutputOctets = 1024
	h.HandleRecord(stop)

	assert.False(t, cache.setContains("radius:active_sessions", "sess-abc-123"),
		"must be removed from active_sessions on Stop")
	assert.False(t, cache.setContains("radius:user_sessions:student01", "sess-abc-123"),
		"must be removed from user_sessions on Stop")

	// kv key must still exist with stopped status
	raw := cache.get("radius:session:sess-abc-123")
	if raw == "" {
		t.Fatal("session kv key must still exist after Stop")
	}
	var data map[string]any
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		t.Fatal(err)
	}
	assert.Equal(t, "stopped", data["status"])
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: updateSessionCache — Interim keeps active, refreshes kv
// ──────────────────────────────────────────────────────────────────────────────

func TestSessionCache_InterimUpdate_KeepsSessionActive(t *testing.T) {
	pub := &stubPublisher{}
	cache := newStubCache()
	h := newTestHandler(pub, cache)

	h.HandleRecord(baseRecord(AccountingStart))
	before := cache.setCount("radius:active_sessions")

	interim := baseRecord(AccountingInterimUpdate)
	interim.AcctSessionTime = 300
	interim.AcctInputOctets = 256
	h.HandleRecord(interim)

	assert.Equal(t, before, cache.setCount("radius:active_sessions"),
		"InterimUpdate must NOT change set size")
	assert.True(t, cache.setContains("radius:active_sessions", "sess-abc-123"),
		"session must remain active on interim update")

	raw := cache.get("radius:session:sess-abc-123")
	if raw == "" {
		t.Fatal("session kv must exist after interim update")
	}
	var data map[string]any
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		t.Fatal(err)
	}
	assert.Equal(t, "active", data["status"])
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: NAS-On / NAS-Off do NOT touch session cache
// ──────────────────────────────────────────────────────────────────────────────

func TestSessionCache_NASOnOff_SkipCacheOps(t *testing.T) {
	pub := &stubPublisher{}
	cache := newStubCache()
	h := newTestHandler(pub, cache)

	h.HandleRecord(baseRecord(AccountingOn))
	h.HandleRecord(baseRecord(AccountingOff))

	assert.Empty(t, cache.kv, "NAS-On/Off must not write kv keys")
	assert.Empty(t, cache.sets, "NAS-On/Off must not write set keys")
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: LoadNASSecrets
// ──────────────────────────────────────────────────────────────────────────────

func TestLoadNASSecrets_ParsesIPsFromKeys(t *testing.T) {
	cache := newStubCache()
	h := newTestHandler(&stubPublisher{}, cache)

	cache.kv["nas:secret:10.0.1.1"] = "secret-A"
	cache.kv["nas:secret:10.0.1.2"] = "secret-B"
	cache.kv["nas:secret:192.168.10.1"] = "mikrotik-pw"

	if err := h.LoadNASSecrets(context.Background()); err != nil {
		t.Fatalf("LoadNASSecrets: %v", err)
	}

	assert.Equal(t, "secret-A", h.GetSecret("10.0.1.1"))
	assert.Equal(t, "secret-B", h.GetSecret("10.0.1.2"))
	assert.Equal(t, "mikrotik-pw", h.GetSecret("192.168.10.1"))
	assert.Equal(t, 3, len(h.secrets))
}

func TestLoadNASSecrets_EmptyValueSkipped(t *testing.T) {
	cache := newStubCache()
	h := newTestHandler(&stubPublisher{}, cache)

	cache.kv["nas:secret:10.0.1.1"] = "" // blank must be skipped
	cache.kv["nas:secret:10.0.1.2"] = "valid"

	if err := h.LoadNASSecrets(context.Background()); err != nil {
		t.Fatalf("LoadNASSecrets: %v", err)
	}

	assert.Empty(t, h.GetSecret("10.0.1.1"), "blank secret must not be stored")
	assert.Equal(t, "valid", h.GetSecret("10.0.1.2"))
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: AccountingType.String() covers all variants
// ──────────────────────────────────────────────────────────────────────────────

func TestAccountingTypeString(t *testing.T) {
	tests := []struct {
		t    AccountingType
		want string
	}{
		{AccountingStart, "Start"},
		{AccountingStop, "Stop"},
		{AccountingInterimUpdate, "Interim-Update"},
		{AccountingOn, "Accounting-On"},
		{AccountingOff, "Accounting-Off"},
		{AccountingType(999), "Unknown(999)"},
	}
	for _, tc := range tests {
		assert.Equal(t, tc.want, tc.t.String(), "AccountingType(%d)", tc.t)
	}
}

// ──────────────────────────────────────────────────────────────────────────────
// Tests: SetNASSecret / GetSecret
// ──────────────────────────────────────────────────────────────────────────────

func TestSetAndGetNASSecret(t *testing.T) {
	h := newTestHandler(&stubPublisher{}, newStubCache())
	h.SetNASSecret("192.168.10.1", "campus-secret")
	assert.Equal(t, "campus-secret", h.GetSecret("192.168.10.1"))
	assert.Equal(t, "", h.GetSecret("0.0.0.0"), "unknown IP must return empty")
}
