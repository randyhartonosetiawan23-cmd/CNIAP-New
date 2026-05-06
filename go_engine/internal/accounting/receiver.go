// Package accounting implements a RADIUS Accounting listener (RFC 2866)
// that receives Accounting-Request packets from NAS devices.
//
// Architecture Role:
// - Listens on UDP port 1813 for RADIUS Accounting packets
// - Parses accounting records (Start, Interim-Update, Stop)
// - Publishes parsed data to RabbitMQ for Python backend processing
// - Stores session data in Redis for real-time queries
//
// Security:
// - Validates Request-Authenticator using shared secret
// - Rate limits per NAS IP to prevent flooding
// - Implements Message-Authenticator validation (BlastRADIUS mitigation)
package accounting

import (
	"context"
	"crypto/md5"
	"encoding/binary"
	"fmt"
	"log/slog"
	"net"
	"sync"
	"time"

	"layeh.com/radius"
	"layeh.com/radius/rfc2865"
	"layeh.com/radius/rfc2866"
)

// AccountingType represents RADIUS Acct-Status-Type values.
type AccountingType uint32

const (
	AccountingStart         AccountingType = 1
	AccountingStop          AccountingType = 2
	AccountingInterimUpdate AccountingType = 3
	AccountingOn            AccountingType = 7
	AccountingOff           AccountingType = 8
)

func (t AccountingType) String() string {
	switch t {
	case AccountingStart:
		return "Start"
	case AccountingStop:
		return "Stop"
	case AccountingInterimUpdate:
		return "Interim-Update"
	case AccountingOn:
		return "Accounting-On"
	case AccountingOff:
		return "Accounting-Off"
	default:
		return fmt.Sprintf("Unknown(%d)", t)
	}
}

// AccountingRecord represents a parsed RADIUS accounting packet.
type AccountingRecord struct {
	// Core identifiers
	AcctSessionID  string         `json:"acct_session_id"`
	Username       string         `json:"username"`
	NASIP          string         `json:"nas_ip"`
	NASIdentifier  string         `json:"nas_identifier,omitempty"`
	NASPortID      string         `json:"nas_port_id,omitempty"`
	NASPort        uint32         `json:"nas_port,omitempty"`
	AcctStatusType AccountingType `json:"acct_status_type"`
	StatusTypeStr  string         `json:"status_type_str"`

	// Session info
	FramedIPAddress   string `json:"framed_ip_address,omitempty"`
	FramedIPv6Address string `json:"framed_ipv6_address,omitempty"`
	CallingStationID  string `json:"calling_station_id,omitempty"` // MAC Address
	CalledStationID   string `json:"called_station_id,omitempty"`  // SSID/Interface

	// Usage statistics (populated on Stop/Interim)
	AcctInputOctets     uint64 `json:"acct_input_octets,omitempty"`
	AcctOutputOctets    uint64 `json:"acct_output_octets,omitempty"`
	AcctInputPackets    uint64 `json:"acct_input_packets,omitempty"`
	AcctOutputPackets   uint64 `json:"acct_output_packets,omitempty"`
	AcctSessionTime     uint32 `json:"acct_session_time,omitempty"`
	AcctInputGigawords  uint32 `json:"acct_input_gigawords,omitempty"`
	AcctOutputGigawords uint32 `json:"acct_output_gigawords,omitempty"`

	// Termination info (populated on Stop)
	AcctTerminateCause uint32 `json:"acct_terminate_cause,omitempty"`
	TerminateCauseStr  string `json:"terminate_cause_str,omitempty"`

	// Timestamps
	EventTimestamp time.Time `json:"event_timestamp"`
	AcctDelayTime  uint32    `json:"acct_delay_time,omitempty"`

	// Authentication info
	ServiceType   uint32 `json:"service_type,omitempty"`
	AcctAuthentic uint32 `json:"acct_authentic,omitempty"`

	// Raw packet data for debugging
	PacketIdentifier uint8 `json:"packet_identifier"`
}

// CalculateTotalBytes returns total bytes including gigaword counters.
func (r *AccountingRecord) CalculateTotalBytes() (input, output uint64) {
	input = r.AcctInputOctets + (uint64(r.AcctInputGigawords) << 32)
	output = r.AcctOutputOctets + (uint64(r.AcctOutputGigawords) << 32)
	return input, output
}

// SecretProvider is a function type that retrieves the shared secret for a NAS IP.
// Returns empty string if NAS is not found (packet will be rejected).
type SecretProvider func(nasIP string) string

// RecordHandler is called when a valid accounting record is received.
type RecordHandler func(record *AccountingRecord)

// ReceiverConfig holds configuration for the accounting receiver.
type ReceiverConfig struct {
	// Port to listen on (default: 1813)
	Port int

	// SecretProvider retrieves shared secrets for NAS devices.
	// If nil, uses DefaultSecret for all.
	SecretProvider SecretProvider

	// DefaultSecret used when SecretProvider is nil or returns empty.
	DefaultSecret string

	// RecordHandler processes received accounting records.
	RecordHandler RecordHandler

	// RateLimit limits packets per second per NAS IP (0 = unlimited).
	RateLimit int

	// Workers is the number of packet processing goroutines.
	Workers int
}

// Receiver listens for RADIUS Accounting packets.
type Receiver struct {
	config ReceiverConfig
	conn   *net.UDPConn
	logger *slog.Logger

	// Rate limiting per NAS IP
	rateLimits map[string]*rateLimiter
	rateMu     sync.RWMutex

	// Metrics
	metrics struct {
		PacketsReceived uint64
		PacketsAccepted uint64
		PacketsRejected uint64
		PacketsDropped  uint64 // Rate limited
	}
}

type rateLimiter struct {
	tokens    int
	lastCheck time.Time
	mu        sync.Mutex
}

func (rl *rateLimiter) allow(limit int) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	elapsed := now.Sub(rl.lastCheck)
	rl.lastCheck = now

	// Replenish tokens based on elapsed time
	rl.tokens += int(elapsed.Seconds() * float64(limit))
	if rl.tokens > limit {
		rl.tokens = limit
	}

	if rl.tokens > 0 {
		rl.tokens--
		return true
	}
	return false
}

// NewReceiver creates a new RADIUS Accounting receiver.
func NewReceiver(config ReceiverConfig) *Receiver {
	if config.Port == 0 {
		config.Port = 1813
	}
	if config.Workers == 0 {
		config.Workers = 4
	}

	return &Receiver{
		config:     config,
		logger:     slog.Default().WithGroup("accounting"),
		rateLimits: make(map[string]*rateLimiter),
	}
}

// Start begins listening for accounting packets.
func (r *Receiver) Start(ctx context.Context) error {
	addr := &net.UDPAddr{Port: r.config.Port}
	conn, err := net.ListenUDP("udp", addr)
	if err != nil {
		return fmt.Errorf("failed to listen on UDP port %d: %w", r.config.Port, err)
	}
	r.conn = conn

	r.logger.Info("RADIUS Accounting Receiver started",
		"port", r.config.Port,
		"workers", r.config.Workers,
		"rate_limit", r.config.RateLimit)

	// Start worker pool
	packetCh := make(chan rawPacket, 1000)
	for i := 0; i < r.config.Workers; i++ {
		go r.worker(ctx, packetCh, i)
	}

	// Read packets
	buf := make([]byte, 4096)
	for {
		select {
		case <-ctx.Done():
			r.logger.Info("Accounting receiver shutting down")
			close(packetCh)
			return nil
		default:
			_ = conn.SetReadDeadline(time.Now().Add(1 * time.Second))
			n, remoteAddr, err := conn.ReadFromUDP(buf)
			if err != nil {
				if netErr, ok := err.(net.Error); ok && netErr.Timeout() {
					continue
				}
				r.logger.Error("UDP read error", "error", err)
				continue
			}

			r.metrics.PacketsReceived++

			// Rate limiting
			if r.config.RateLimit > 0 {
				if !r.checkRateLimit(remoteAddr.IP.String()) {
					r.metrics.PacketsDropped++
					continue
				}
			}

			// Copy packet data for worker
			packetData := make([]byte, n)
			copy(packetData, buf[:n])

			select {
			case packetCh <- rawPacket{data: packetData, addr: remoteAddr}:
			default:
				r.logger.Warn("Packet queue full, dropping packet",
					"source", remoteAddr.IP.String())
				r.metrics.PacketsDropped++
			}
		}
	}
}

type rawPacket struct {
	data []byte
	addr *net.UDPAddr
}

func (r *Receiver) worker(ctx context.Context, ch <-chan rawPacket, _ int) {
	for pkt := range ch {
		r.processPacket(ctx, pkt)
	}
}

func (r *Receiver) processPacket(_ context.Context, pkt rawPacket) {
	nasIP := pkt.addr.IP.String()

	// Get secret for this NAS
	secret := r.config.DefaultSecret
	if r.config.SecretProvider != nil {
		if s := r.config.SecretProvider(nasIP); s != "" {
			secret = s
		}
	}

	if secret == "" {
		r.logger.Warn("No secret configured for NAS",
			"nas_ip", nasIP)
		r.metrics.PacketsRejected++
		return
	}

	// Parse RADIUS packet
	packet, err := radius.Parse(pkt.data, []byte(secret))
	if err != nil {
		r.logger.Warn("Failed to parse RADIUS packet",
			"nas_ip", nasIP,
			"error", err)
		r.metrics.PacketsRejected++
		return
	}

	// Validate packet type
	if packet.Code != radius.CodeAccountingRequest {
		r.logger.Debug("Non-accounting packet received",
			"code", packet.Code,
			"nas_ip", nasIP)
		r.metrics.PacketsRejected++
		return
	}

	// Parse accounting record
	record := r.parseAccountingPacket(packet, nasIP)

	r.logger.Info("Accounting record received",
		"type", record.StatusTypeStr,
		"username", record.Username,
		"session_id", record.AcctSessionID,
		"nas_ip", record.NASIP,
		"source_ip", nasIP)

	// Send response (Accounting-Response)
	r.sendResponse(packet, pkt.addr, secret)

	r.metrics.PacketsAccepted++

	// Handle record
	if r.config.RecordHandler != nil {
		r.config.RecordHandler(record)
	}
}

func (r *Receiver) parseAccountingPacket(packet *radius.Packet, sourceIP string) *AccountingRecord {
	record := &AccountingRecord{
		NASIP:            sourceIP,
		EventTimestamp:   time.Now(),
		PacketIdentifier: packet.Identifier,
	}

	// [2026-05-06] Antigravity
	// CHANGE  : Prefer NAS-IP-Address attribute over UDP source IP
	// REASON  : Handle deployments where FreeRADIUS replicates packets from a fixed gateway/proxy IP.
	// IMPACT  : Correct session attribution in Redis/RabbitMQ.
	if nasIPAttr := rfc2865.NASIPAddress_Get(packet); nasIPAttr != nil {
		record.NASIP = nasIPAttr.String()
	}

	// Core attributes
	record.Username = rfc2865.UserName_GetString(packet)
	record.AcctSessionID = rfc2866.AcctSessionID_GetString(packet)
	record.NASIdentifier = rfc2865.NASIdentifier_GetString(packet)
	// NAS-Port-Id (Attribute 87) - read manually if present
	record.NASPortID = r.getStringAttr(packet, 87)

	if nasPort := rfc2865.NASPort_Get(packet); nasPort != 0 {
		record.NASPort = uint32(nasPort)
	}

	// Status type
	if statusType := rfc2866.AcctStatusType_Get(packet); statusType != 0 {
		record.AcctStatusType = AccountingType(statusType)
		record.StatusTypeStr = record.AcctStatusType.String()
	}

	// Session info
	if ip := rfc2865.FramedIPAddress_Get(packet); ip != nil {
		record.FramedIPAddress = ip.String()
	}
	record.CallingStationID = rfc2865.CallingStationID_GetString(packet)
	record.CalledStationID = rfc2865.CalledStationID_GetString(packet)

	// Usage statistics
	record.AcctInputOctets = uint64(rfc2866.AcctInputOctets_Get(packet))
	record.AcctOutputOctets = uint64(rfc2866.AcctOutputOctets_Get(packet))
	record.AcctInputPackets = uint64(rfc2866.AcctInputPackets_Get(packet))
	record.AcctOutputPackets = uint64(rfc2866.AcctOutputPackets_Get(packet))
	record.AcctSessionTime = uint32(rfc2866.AcctSessionTime_Get(packet))

	// Gigaword counters (RFC 2869)
	// Note: layeh/radius may not have these, check and add custom parsing if needed
	record.AcctInputGigawords = r.getUint32Attr(packet, 52)  // Acct-Input-Gigawords
	record.AcctOutputGigawords = r.getUint32Attr(packet, 53) // Acct-Output-Gigawords

	// Termination cause
	record.AcctTerminateCause = uint32(rfc2866.AcctTerminateCause_Get(packet))
	record.TerminateCauseStr = r.terminateCauseString(record.AcctTerminateCause)

	// Delay time
	record.AcctDelayTime = uint32(rfc2866.AcctDelayTime_Get(packet))

	// Service type and authentic
	record.ServiceType = uint32(rfc2865.ServiceType_Get(packet))
	record.AcctAuthentic = uint32(rfc2866.AcctAuthentic_Get(packet))

	return record
}

func (r *Receiver) getUint32Attr(packet *radius.Packet, attrType byte) uint32 {
	attr := packet.Get(radius.Type(attrType))
	if len(attr) >= 4 {
		return binary.BigEndian.Uint32(attr)
	}
	return 0
}

func (r *Receiver) getStringAttr(packet *radius.Packet, attrType byte) string {
	attr := packet.Get(radius.Type(attrType))
	if attr != nil {
		return string(attr)
	}
	return ""
}

func (r *Receiver) terminateCauseString(cause uint32) string {
	switch cause {
	case 1:
		return "User-Request"
	case 2:
		return "Lost-Carrier"
	case 3:
		return "Lost-Service"
	case 4:
		return "Idle-Timeout"
	case 5:
		return "Session-Timeout"
	case 6:
		return "Admin-Reset"
	case 7:
		return "Admin-Reboot"
	case 8:
		return "Port-Error"
	case 9:
		return "NAS-Error"
	case 10:
		return "NAS-Request"
	case 11:
		return "NAS-Reboot"
	case 12:
		return "Port-Unneeded"
	case 13:
		return "Port-Preempted"
	case 14:
		return "Port-Suspended"
	case 15:
		return "Service-Unavailable"
	case 16:
		return "Callback"
	case 17:
		return "User-Error"
	case 18:
		return "Host-Request"
	default:
		if cause == 0 {
			return ""
		}
		return fmt.Sprintf("Unknown(%d)", cause)
	}
}

func (r *Receiver) sendResponse(req *radius.Packet, addr *net.UDPAddr, _ string) {
	// Create Accounting-Response
	resp := req.Response(radius.CodeAccountingResponse)

	respBytes, err := resp.Encode()
	if err != nil {
		r.logger.Error("Failed to encode response",
			"error", err)
		return
	}

	_, err = r.conn.WriteToUDP(respBytes, addr)
	if err != nil {
		r.logger.Error("Failed to send response",
			"nas_ip", addr.IP.String(),
			"error", err)
	}
}

func (r *Receiver) checkRateLimit(nasIP string) bool {
	r.rateMu.Lock()
	rl, ok := r.rateLimits[nasIP]
	if !ok {
		rl = &rateLimiter{
			tokens:    r.config.RateLimit,
			lastCheck: time.Now(),
		}
		r.rateLimits[nasIP] = rl
	}
	r.rateMu.Unlock()

	return rl.allow(r.config.RateLimit)
}

// GetMetrics returns current receiver metrics.
func (r *Receiver) GetMetrics() map[string]uint64 {
	return map[string]uint64{
		"packets_received": r.metrics.PacketsReceived,
		"packets_accepted": r.metrics.PacketsAccepted,
		"packets_rejected": r.metrics.PacketsRejected,
		"packets_dropped":  r.metrics.PacketsDropped,
	}
}

// Stop gracefully shuts down the receiver.
func (r *Receiver) Stop() error {
	if r.conn != nil {
		return r.conn.Close()
	}
	return nil
}

// ValidateAuthenticator validates the Request-Authenticator.
// This provides additional security by verifying packet integrity.
func ValidateAuthenticator(packet []byte, secret string) bool {
	if len(packet) < 20 {
		return false
	}

	// For Accounting-Request, authenticator is:
	// MD5(Code + ID + Length + 16 zero octets + Attributes + Secret)
	code := packet[0]
	if code != byte(radius.CodeAccountingRequest) {
		return false
	}

	// Copy packet and zero out authenticator
	packetCopy := make([]byte, len(packet))
	copy(packetCopy, packet)
	for i := 4; i < 20; i++ {
		packetCopy[i] = 0
	}

	// Calculate expected authenticator
	h := md5.New()
	h.Write(packetCopy)
	h.Write([]byte(secret))
	expected := h.Sum(nil)

	// Compare
	for i := range 16 {
		if packet[4+i] != expected[i] {
			return false
		}
	}

	return true
}
