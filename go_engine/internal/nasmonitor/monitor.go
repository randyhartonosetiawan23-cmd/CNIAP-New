// Package nasmonitor provides NAS health monitoring via ICMP ping.
//
// Architecture Role: Proactive NAS reachability detection.
//   - Periodically pings monitored NAS devices via ICMP
//   - Writes state to Redis canonical channels (cniap:nas:{id}:{signal})
//   - Publishes nas.status_changed.v1 events to NATS JetStream on transitions
//   - Feeds the backend outage detection pipeline in real-time (Phase 2 push)
//
// Phase 1 (polling): Backend polls Redis canonical channels every 60s.
// Phase 2 (push):    Go engine writes to Redis AND pushes transitions via NATS.
//
// The backend's NasOutageService.TransitionDetector reads from the same Redis
// keys, so both polling and push paths converge on the same canonical state.
package nasmonitor

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"os/exec"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/nats-io/nats.go"
	"github.com/redis/go-redis/v9"
)

// ─── Signal sources matching Phase 1 constants ────────────────────────────
const (
	SignalICMP  = "icmp"
	SignalSNMP  = "snmp"  // placeholder for future SNMP checks
	SignalRADIUS = "radius" // placeholder for future RADIUS checks
)

// Redis key patterns (must match backend REDIS_CHANNEL_PATTERN)
const (
	redisChannelPattern = "cniap:nas:%d:%s"     // cniap:nas:{nas_id}:{signal}
	redisMonitoredKey   = "cniap:nas:monitored"  // Hash: nas_id -> ip_address
)

// State values matching backend TelemetryChannelState
const (
	StateHealthy  = "healthy"
	StateDegraded = "degraded"
	StateInactive = "inactive"
	StateUnknown  = "unknown"
)

// ─── Configuration ─────────────────────────────────────────────────────────

// Config holds NAS monitor configuration.
type Config struct {
	PingInterval    time.Duration // How often to ping all NAS devices
	PingTimeout     time.Duration // ICMP ping timeout per device
	StaleThreshold  time.Duration // How long without data before "stale"
	NATSSubject     string        // NATS subject for status changes
}

// DefaultConfig returns production defaults.
func DefaultConfig() Config {
	return Config{
		PingInterval:   30 * time.Second,
		PingTimeout:    3 * time.Second,
		StaleThreshold: 5 * time.Minute,
		NATSSubject:    "nas.status_changed.v1",
	}
}

// ─── NAS Device ────────────────────────────────────────────────────────────

// NasDevice represents a monitored NAS device.
type NasDevice struct {
	ID       int    `json:"id"`
	IP       string `json:"ip"`
	Hostname string `json:"hostname"`
}

// ─── State Record ──────────────────────────────────────────────────────────

// channelState tracks the last known state for a NAS signal channel.
type channelState struct {
	State     string    `json:"state"`
	Reason    string    `json:"reason,omitempty"`
	LastSeen  time.Time `json:"last_seen"`
	IsOnline  bool      `json:"is_online"`
	UpdatedAt time.Time `json:"updated_at"`
}

// ─── Status Change Event ───────────────────────────────────────────────────

// StatusChangedEvent is published to NATS when a NAS state transitions.
type StatusChangedEvent struct {
	NASID         int       `json:"nas_id"`
	SignalSource  string    `json:"signal_source"`
	PreviousState string    `json:"previous_state"`
	NewState      string    `json:"new_state"`
	ReasonCode    string    `json:"reason_code"`
	Confidence    float64   `json:"confidence"`
	IP            string    `json:"ip"`
	Hostname      string    `json:"hostname"`
	ObservedAt    time.Time `json:"observed_at"`
	Evidence      any       `json:"evidence,omitempty"`
}

// ─── Monitor ───────────────────────────────────────────────────────────────

// Monitor performs periodic ICMP health checks on NAS devices.
type Monitor struct {
	cfg    Config
	rdb    *redis.Client
	nc     *nats.Conn
	logger *slog.Logger

	mu           sync.Mutex
	lastStates   map[string]string // key: "nas_id:signal" -> last state value
}

// New creates a new NAS health monitor.
func New(cfg Config, rdb *redis.Client, nc *nats.Conn, logger *slog.Logger) *Monitor {
	return &Monitor{
		cfg:        cfg,
		rdb:        rdb,
		nc:         nc,
		logger:     logger,
		lastStates: make(map[string]string),
	}
}

// Start begins the monitoring loop. Blocks until ctx is cancelled.
func (m *Monitor) Start(ctx context.Context) {
	m.logger.Info("nas_monitor.starting",
		"interval", m.cfg.PingInterval,
		"timeout", m.cfg.PingTimeout,
		"nats_subject", m.cfg.NATSSubject,
	)

	ticker := time.NewTicker(m.cfg.PingInterval)
	defer ticker.Stop()

	// Run immediately on start
	m.checkAll(ctx)

	for {
		select {
		case <-ctx.Done():
			m.logger.Info("nas_monitor.stopping")
			return
		case <-ticker.C:
			m.checkAll(ctx)
		}
	}
}

// ─── Core Check Loop ───────────────────────────────────────────────────────

// checkAll reads the monitored NAS list from Redis and pings each one.
func (m *Monitor) checkAll(ctx context.Context) {
	devices, err := m.loadMonitoredDevices(ctx)
	if err != nil {
		m.logger.Error("nas_monitor.load_devices_failed", "error", err)
		return
	}

	if len(devices) == 0 {
		m.logger.Debug("nas_monitor.no_devices")
		return
	}

	startTime := time.Now()

	// Check each device concurrently (bounded)
	var wg sync.WaitGroup
	sem := make(chan struct{}, 20) // max 20 concurrent pings

	for _, dev := range devices {
		wg.Add(1)
		sem <- struct{}{}
		go func(d NasDevice) {
			defer wg.Done()
			defer func() { <-sem }()
			m.checkDevice(ctx, d)
		}(dev)
	}

	wg.Wait()

	// Periodic heartbeat log at INFO level
	elapsed := time.Since(startTime)
	m.logger.Info("nas_monitor.cycle_complete",
		"devices", len(devices),
		"elapsed_ms", elapsed.Milliseconds(),
		"interval_sec", int(m.cfg.PingInterval.Seconds()),
	)
}

// checkDevice pings a single NAS device and processes state transitions.
func (m *Monitor) checkDevice(ctx context.Context, dev NasDevice) {
	isOnline, rtt, err := m.pingICMP(dev.IP)

	// Derive state
	var newState, reason string
	var confidence float64

	if err != nil {
		newState = StateInactive
		reason = fmt.Sprintf("ping_failed:%s", err.Error())
		confidence = 0.9
	} else if !isOnline {
		newState = StateInactive
		reason = "host_unreachable"
		confidence = 0.95
	} else if rtt > 500*time.Millisecond {
		newState = StateDegraded
		reason = fmt.Sprintf("high_latency:%dms", rtt.Milliseconds())
		confidence = 0.85
	} else {
		newState = StateHealthy
		reason = "ping_ok"
		confidence = 0.95
	}

	now := time.Now().UTC()
	signal := SignalICMP
	stateKey := fmt.Sprintf("%d:%s", dev.ID, signal)

	// Write to Redis canonical channel (always, for Phase 1 polling compatibility)
	channelState := channelState{
		State:     newState,
		Reason:    reason,
		LastSeen:  now,
		IsOnline:  isOnline,
		UpdatedAt: now,
	}
	m.writeRedisChannel(ctx, dev.ID, signal, channelState)

	// Detect transition
	m.mu.Lock()
	prevState, exists := m.lastStates[stateKey]
	m.lastStates[stateKey] = newState
	m.mu.Unlock()

	// First time seeing this device — record baseline, don't publish transition
	if !exists {
		m.logger.Info("nas_monitor.baseline",
			"nas_id", dev.ID,
			"ip", dev.IP,
			"state", newState,
			"reason", reason,
		)
		return
	}

	// No change — skip (debug log for troubleshooting)
	if prevState == newState {
		m.logger.Debug("nas_monitor.state_unchanged",
			"nas_id", dev.ID,
			"ip", dev.IP,
			"state", newState,
		)
		return
	}

	// STATE TRANSITION DETECTED
	m.logger.Info("nas_monitor.state_changed",
		"nas_id", dev.ID,
		"ip", dev.IP,
		"hostname", dev.Hostname,
		"previous", prevState,
		"new", newState,
		"reason", reason,
	)

	// Publish to NATS
	event := StatusChangedEvent{
		NASID:         dev.ID,
		SignalSource:  signal,
		PreviousState: prevState,
		NewState:      newState,
		ReasonCode:    reason,
		Confidence:    confidence,
		IP:            dev.IP,
		Hostname:      dev.Hostname,
		ObservedAt:    now,
		Evidence: map[string]any{
			"ping_rtt_ms": rtt.Milliseconds(),
			"method":      "icmp",
		},
	}

	if err := m.publishStatusChange(ctx, event); err != nil {
		m.logger.Error("nas_monitor.publish_failed",
			"nas_id", dev.ID,
			"error", err,
		)
	}
}

// ─── ICMP Ping ─────────────────────────────────────────────────────────────

// pingICMP performs an ICMP ping and returns (reachable, rtt, error).
func (m *Monitor) pingICMP(ip string) (bool, time.Duration, error) {
	ctx, cancel := context.WithTimeout(context.Background(), m.cfg.PingTimeout)
	defer cancel()

	// Use system ping - works in Alpine Linux containers
	cmd := exec.CommandContext(ctx, "ping", "-c", "1", "-W", "2", ip)
	output, err := cmd.CombinedOutput()
	if err != nil {
		return false, 0, fmt.Errorf("ping failed: %w", err)
	}

	// Parse RTM from output (e.g., "time=1.23 ms")
	rtt, parseErr := m.parsePingRTT(string(output))
	if parseErr != nil {
		// Ping succeeded but couldn't parse RTT — still reachable
		return true, 0, nil
	}

	return true, rtt, nil
}

// parsePingRTT extracts RTM from ping output.
func (m *Monitor) parsePingRTT(output string) (time.Duration, error) {
	// Look for "time=X.XX ms" or "time<X.XX ms"
	for _, line := range strings.Split(output, "\n") {
		if strings.Contains(line, "time=") || strings.Contains(line, "time<") {
			parts := strings.Split(line, "time=")
			if len(parts) < 2 {
				parts = strings.Split(line, "time<")
			}
			if len(parts) < 2 {
				continue
			}
			valStr := strings.Fields(parts[1])[0] // "1.23" from "1.23 ms"
			var ms float64
			if _, err := fmt.Sscanf(valStr, "%f", &ms); err == nil {
				return time.Duration(ms * float64(time.Millisecond)), nil
			}
		}
	}
	return 0, fmt.Errorf("could not parse RTT from ping output")
}

// ─── Redis Operations ──────────────────────────────────────────────────────

// loadMonitoredDevices reads the NAS list from Redis Hash.
func (m *Monitor) loadMonitoredDevices(ctx context.Context) ([]NasDevice, error) {
	result, err := m.rdb.HGetAll(ctx, redisMonitoredKey).Result()
	if err != nil {
		return nil, fmt.Errorf("redis hgetall failed: %w", err)
	}

	var devices []NasDevice
	for idStr, ip := range result {
		var id int
		if _, err := fmt.Sscanf(idStr, "%d", &id); err != nil {
			continue
		}
		if ip == "" || net.ParseIP(ip) == nil {
			continue
		}
		devices = append(devices, NasDevice{
			ID: id,
			IP: ip,
		})
	}

	return devices, nil
}

// writeRedisChannel writes the channel state to Redis (Phase 1 compatibility).
func (m *Monitor) writeRedisChannel(ctx context.Context, nasID int, signal string, state channelState) {
	key := fmt.Sprintf(redisChannelPattern, nasID, signal)

	data, err := json.Marshal(state)
	if err != nil {
		m.logger.Error("nas_monitor.redis_marshal_failed", "nas_id", nasID, "error", err)
		return
	}

	// Write with TTL (5 minutes — stale if not refreshed)
	if err := m.rdb.Set(ctx, key, data, 5*time.Minute).Err(); err != nil {
		m.logger.Error("nas_monitor.redis_write_failed", "nas_id", nasID, "key", key, "error", err)
	}
}

// ─── NATS Publishing ──────────────────────────────────────────────────────

// publishStatusChange publishes a nas.status_changed.v1 event to NATS.
func (m *Monitor) publishStatusChange(ctx context.Context, event StatusChangedEvent) error {
	if m.nc == nil || !m.nc.IsConnected() {
		return fmt.Errorf("NATS not connected")
	}

	// Wrap in standard envelope
	envelope := map[string]any{
		"message_id":   uuid.New().String(),
		"source":       "go_engine",
		"destination":  "fastapi",
		"message_type": "NasStatusChanged",
		"timestamp":    time.Now().UTC().Format(time.RFC3339),
		"payload":      event,
	}

	body, err := json.Marshal(envelope)
	if err != nil {
		return fmt.Errorf("marshal failed: %w", err)
	}

	err = m.nc.Publish(m.cfg.NATSSubject, body)
	if err != nil {
		return fmt.Errorf("nats publish failed: %w", err)
	}

	m.logger.Info("nas_monitor.published",
		"subject", m.cfg.NATSSubject,
		"nas_id", event.NASID,
		"previous", event.PreviousState,
		"new", event.NewState,
	)

	return nil
}

// ─── Public API: Seed Redis from Backend ───────────────────────────────────

// SeedMonitoredDevices writes the NAS device list to Redis.
// Called by the backend or on startup.
func (m *Monitor) SeedMonitoredDevices(ctx context.Context, devices []NasDevice) error {
	if len(devices) == 0 {
		return nil
	}

	pipe := m.rdb.Pipeline()
	for _, d := range devices {
		pipe.HSet(ctx, redisMonitoredKey, fmt.Sprintf("%d", d.ID), d.IP)
	}

	// Set TTL (1 hour — backend should refresh before expiry)
	pipe.Expire(ctx, redisMonitoredKey, 1*time.Hour)

	_, err := pipe.Exec(ctx)
	if err != nil {
		return fmt.Errorf("seed devices failed: %w", err)
	}

	m.logger.Info("nas_monitor.seeded", "count", len(devices))
	return nil
}
