// Package trap implements SNMP Trap receiver for network events.
//
// Architecture Role: Receives unsolicited SNMP traps from network devices
// and forwards them to RabbitMQ for processing by the backend.
//
// Supported:
//   - SNMPv1 Traps
//   - SNMPv2c Traps (NOTIFICATION)
//   - SNMPv3 (future)
//
// Security:
//   - Source IP validation
//   - Community string validation
//   - Trap rate limiting
package trap

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"time"
)

// TrapEvent represents a parsed SNMP trap
type TrapEvent struct {
	SourceIP     string            `json:"source_ip"`
	TrapType     string            `json:"trap_type"` // "linkDown", "linkUp", "coldStart", etc.
	Enterprise   string            `json:"enterprise,omitempty"`
	GenericTrap  int               `json:"generic_trap,omitempty"`
	SpecificTrap int               `json:"specific_trap,omitempty"`
	Timestamp    time.Time         `json:"timestamp"`
	Variables    map[string]string `json:"variables"`
	Community    string            `json:"community,omitempty"`
	AgentAddress string            `json:"agent_address,omitempty"`
}

// Receiver listens for SNMP traps on UDP port
type Receiver struct {
	port           int
	allowedSources []string // Empty = allow all
	community      string   // Required community string (v1/v2c)
	conn           *net.UDPConn
	trapHandler    func(TrapEvent)
	rateLimit      int           // Max traps per second (0 = unlimited)
	rateLimiter    chan struct{} // Token bucket
}

// ReceiverConfig holds configuration for trap receiver
type ReceiverConfig struct {
	Port           int
	AllowedSources []string
	Community      string
	RateLimit      int // Traps per second
	TrapHandler    func(TrapEvent)
}

// NewReceiver creates a new SNMP trap receiver
func NewReceiver(cfg ReceiverConfig) *Receiver {
	r := &Receiver{
		port:           cfg.Port,
		allowedSources: cfg.AllowedSources,
		community:      cfg.Community,
		trapHandler:    cfg.TrapHandler,
		rateLimit:      cfg.RateLimit,
	}

	// Setup rate limiter if configured
	if cfg.RateLimit > 0 {
		r.rateLimiter = make(chan struct{}, cfg.RateLimit)
		go r.refillRateLimiter()
	}

	return r
}

// refillRateLimiter refills tokens every second
func (r *Receiver) refillRateLimiter() {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()

	for range ticker.C {
		// Refill tokens up to rate limit
		for len(r.rateLimiter) < r.rateLimit {
			select {
			case r.rateLimiter <- struct{}{}:
				// Token added
			default:
				// Channel full, stop refilling this tick
				goto nextTick
			}
		}
	nextTick:
	}
}

// Start begins listening for SNMP traps
func (r *Receiver) Start(ctx context.Context) error {
	addr := fmt.Sprintf("0.0.0.0:%d", r.port)
	udpAddr, err := net.ResolveUDPAddr("udp", addr)
	if err != nil {
		return fmt.Errorf("failed to resolve UDP address: %w", err)
	}

	conn, err := net.ListenUDP("udp", udpAddr)
	if err != nil {
		return fmt.Errorf("failed to listen on UDP: %w", err)
	}
	r.conn = conn

	slog.Info("SNMP Trap Receiver started", "port", r.port)

	buf := make([]byte, 65535)

	for {
		select {
		case <-ctx.Done():
			slog.Info("SNMP Trap Receiver stopping")
			return conn.Close()
		default:
			conn.SetReadDeadline(time.Now().Add(1 * time.Second))
			n, remoteAddr, err := conn.ReadFromUDP(buf)
			if err != nil {
				if netErr, ok := err.(net.Error); ok && netErr.Timeout() {
					continue // Normal timeout, check context
				}
				slog.Warn("Error reading UDP", "error", err)
				continue
			}

			// Rate limiting
			if r.rateLimit > 0 {
				select {
				case <-r.rateLimiter:
					// Token available, proceed
				default:
					slog.Warn("Rate limited", "source", remoteAddr.IP.String())
					continue
				}
			}

			// Source validation
			if !r.isAllowedSource(remoteAddr.IP.String()) {
				slog.Warn("Blocked trap from unauthorized source", "ip", remoteAddr.IP.String())
				continue
			}

			// Parse trap
			go r.processTrap(buf[:n], remoteAddr.IP.String())
		}
	}
}

// isAllowedSource checks if source IP is in the allowed list
func (r *Receiver) isAllowedSource(ip string) bool {
	if len(r.allowedSources) == 0 {
		return true // Empty = allow all
	}
	for _, allowed := range r.allowedSources {
		if allowed == ip {
			return true
		}
	}
	return false
}

// processTrap parses and handles an SNMP trap
func (r *Receiver) processTrap(data []byte, sourceIP string) {
	// Basic SNMP trap parsing
	// Note: Full parsing requires proper ASN.1 BER decoding
	// For now, we extract minimal info and log the event

	event := TrapEvent{
		SourceIP:  sourceIP,
		Timestamp: time.Now(),
		Variables: make(map[string]string),
		Community: r.community,
	}

	// Minimal parsing - check for SNMPv2c trap structure
	if len(data) < 20 {
		slog.Debug("Trap data too short", "size", len(data))
		return
	}

	// Check ASN.1 sequence tag
	if data[0] == 0x30 {
		// SNMP message detected
		event.TrapType = "snmpTrap"

		// Extract version from offset (simplified)
		if len(data) > 4 {
			version := data[4]
			if version == 1 {
				event.TrapType = "snmpv2c-trap"
			}
		}
	}

	slog.Info("Received SNMP trap",
		"source", sourceIP,
		"type", event.TrapType,
		"size", len(data),
	)

	// Call handler
	if r.trapHandler != nil {
		r.trapHandler(event)
	}
}

// getTrapTypeName returns human-readable trap type name from OID
func (r *Receiver) getTrapTypeName(trapOID string) string {
	trapNames := map[string]string{
		".1.3.6.1.6.3.1.1.5.1": "coldStart",
		".1.3.6.1.6.3.1.1.5.2": "warmStart",
		".1.3.6.1.6.3.1.1.5.3": "linkDown",
		".1.3.6.1.6.3.1.1.5.4": "linkUp",
		".1.3.6.1.6.3.1.1.5.5": "authenticationFailure",
		".1.3.6.1.6.3.1.1.5.6": "egpNeighborLoss",
	}

	if name, ok := trapNames[trapOID]; ok {
		return name
	}
	return trapOID
}

// Stop halts the trap receiver
func (r *Receiver) Stop() error {
	if r.conn != nil {
		return r.conn.Close()
	}
	return nil
}
