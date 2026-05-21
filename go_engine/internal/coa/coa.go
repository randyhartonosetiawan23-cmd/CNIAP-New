// Package coa implements RADIUS Change of Authorization (RFC 5176)
// for disconnecting user sessions from NAS devices.
//
// Architecture Role:
// - Receives disconnect requests from RabbitMQ (published by FastAPI)
// - Constructs RADIUS Disconnect-Request packets (UDP)
// - Sends to NAS devices on port 3799
// - Reports results back to RabbitMQ and Redis
//
// Security:
// - Implements Message-Authenticator (BlastRADIUS mitigation)
// - Uses shared secret from database via FastAPI
package coa

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"time"

	"layeh.com/radius"
	"layeh.com/radius/rfc2865"
	"layeh.com/radius/rfc2866"
	"layeh.com/radius/rfc2869"
)

// DisconnectRequest represents a request to disconnect a user session.
type DisconnectRequest struct {
	TaskID           string `json:"task_id"`
	SessionID        int64  `json:"session_id"`
	Username         string `json:"username"`
	AcctSessionID    string `json:"acct_session_id"`
	NASIP            string `json:"nas_ip"`
	NASPort          int    `json:"nas_port,omitempty"` // Default: 3799
	Secret           string `json:"secret"`
	FramedIP         string `json:"framed_ip,omitempty"`
	CallingStationID string `json:"calling_station_id,omitempty"`
}

// RawAttribute represents a distinct RADIUS attribute or VSA (Vendor Specific Attribute).
// This allows the CoAService (Go) to be a "dumb execution arm", receiving explicit parsing instructions
// from the Python "Brain".
type RawAttribute struct {
	ID         uint8  `json:"id"`                    // Standard Attribute ID (e.g., 8 for Framed-IP-Address)
	VendorID   uint32 `json:"vendor_id,omitempty"`   // VSA Vendor ID (e.g., 14988 for Mikrotik). 0 = Standard.
	VendorType uint8  `json:"vendor_type,omitempty"` // VSA Sub-Type (e.g., 8 for Mikrotik-Rate-Limit).
	Value      string `json:"value"`                 // The value to encode.
	DataType   string `json:"data_type"`             // Type for encoding: "string", "integer", "ip", "bytes"
}

// GenericCoARequest represents a generic CoA request.
type GenericCoARequest struct {
	TaskID     string         `json:"task_id"`
	NASIP      string         `json:"nas_ip"`
	NASPort    int            `json:"nas_port,omitempty"` // Default: 3799
	Secret     string         `json:"secret"`
	Attributes []RawAttribute `json:"attributes"` // Dynamic list of attributes
}

// DisconnectResult represents the result of a disconnect operation.
type DisconnectResult struct {
	TaskID    string      `json:"task_id"`
	Success   bool        `json:"success"`
	LatencyMs float64     `json:"latency_ms"`
	Error     string      `json:"error,omitempty"`
	Code      radius.Code `json:"-"`
}

// Client handles RADIUS CoA operations.
type Client struct {
	timeout time.Duration
	retries int
}

// NewClient creates a new CoA client.
func NewClient() *Client {
	return &Client{
		timeout: 5 * time.Second,
		retries: 3,
	}
}

// WithTimeout sets the timeout for CoA operations.
func (c *Client) WithTimeout(t time.Duration) *Client {
	c.timeout = t
	return c
}

// WithRetries sets the number of retries for failed operations.
func (c *Client) WithRetries(n int) *Client {
	c.retries = n
	return c
}

// Disconnect sends a Disconnect-Request to the NAS.
// Implements RFC 5176 - Dynamic Authorization Extensions to RADIUS.
func (c *Client) Disconnect(ctx context.Context, req *DisconnectRequest) (*DisconnectResult, error) {
	start := time.Now()
	result := &DisconnectResult{
		TaskID: req.TaskID,
	}

	// Validate request
	if req.NASIP == "" {
		return nil, fmt.Errorf("nas_ip is required")
	}
	if req.Secret == "" {
		return nil, fmt.Errorf("secret is required")
	}

	// Default CoA port
	nasPort := req.NASPort
	if nasPort == 0 {
		nasPort = 3799
	}

	// Build RADIUS Disconnect-Request packet
	packet := radius.New(radius.CodeDisconnectRequest, []byte(req.Secret))

	// Add required attributes
	if req.Username != "" && req.Username != "unknown" {
		_ = rfc2865.UserName_SetString(packet, req.Username)
	}
	if req.AcctSessionID != "" {
		_ = rfc2866.AcctSessionID_SetString(packet, req.AcctSessionID)
	}

	// [RFC 2865/3576] Event-Timestamp - Required by many NAS for replay protection
	_ = rfc2869.EventTimestamp_Set(packet, time.Now())

	// NAS-IP-Address
	nasIP := net.ParseIP(req.NASIP)
	if nasIP == nil {
		return nil, fmt.Errorf("invalid nas_ip: %s", req.NASIP)
	}
	_ = rfc2865.NASIPAddress_Set(packet, nasIP)

	// Framed-IP-Address (User IP)
	if req.FramedIP != "" {
		userIP := net.ParseIP(req.FramedIP)
		if userIP != nil {
			_ = rfc2865.FramedIPAddress_Set(packet, userIP)
			slog.Debug("[coa] Added Framed-IP-Address", "ip", req.FramedIP)
		} else {
			slog.Warn("[coa] Invalid FramedIP received", "ip", req.FramedIP)
		}
	}

	// Calling-Station-Id (User MAC)
	if req.CallingStationID != "" {
		_ = rfc2865.CallingStationID_SetString(packet, req.CallingStationID)
		slog.Debug("[coa] Added Calling-Station-Id", "mac", req.CallingStationID)
	}

	// Send with retries (Finalization happens inside sendPacket)
	var lastErr error
	for attempt := 0; attempt < c.retries; attempt++ {
		resp, err := c.sendPacket(ctx, packet, req.NASIP, nasPort)
		if err != nil {
			lastErr = err
			continue
		}

		result.Code = resp.Code
		result.LatencyMs = float64(time.Since(start).Milliseconds())

		switch resp.Code {
		case radius.CodeDisconnectACK:
			result.Success = true
			return result, nil
		case radius.CodeDisconnectNAK:
			result.Success = false
			result.Error = "disconnect rejected by NAS"
			return result, nil
		default:
			lastErr = fmt.Errorf("unexpected response code: %d", resp.Code)
		}
	}

	result.Success = false
	result.Error = fmt.Sprintf("failed after %d attempts: %v", c.retries, lastErr)
	result.LatencyMs = float64(time.Since(start).Milliseconds())
	return result, lastErr
}

// SendGenericCoA sends a CoA-Request (Type 43) with arbitrary attributes.
func (c *Client) SendGenericCoA(ctx context.Context, req *GenericCoARequest) (*DisconnectResult, error) {
	start := time.Now()
	result := &DisconnectResult{
		TaskID: req.TaskID,
	}

	if req.NASIP == "" || req.Secret == "" {
		return nil, fmt.Errorf("nas_ip and secret are required")
	}

	nasIP := net.ParseIP(req.NASIP)
	if nasIP == nil {
		return nil, fmt.Errorf("invalid nas_ip: %s", req.NASIP)
	}

	packet := radius.New(radius.CodeCoARequest, []byte(req.Secret))
	_ = rfc2865.NASIPAddress_Set(packet, nasIP)

	// Process Raw Attributes
	for _, attr := range req.Attributes {
		var encodedVal []byte

		// 1. Encode Value based on DataType
		switch attr.DataType {
		case "string":
			encodedVal = []byte(attr.Value)
		case "integer":
			// Parse int (JSON numbers are strings in RawAttribute for safety or int/float)
			// We assume string input "10000" for simplicity in JSON, or handle float if unmarshaled as interface
			// But RawAttribute struct defines Value as string.
			var valInt uint32
			_, _ = fmt.Sscanf(attr.Value, "%d", &valInt) // Simple parser, or use strconv
			// RADIUS Integers are Big Endian 4 bytes
			b := make([]byte, 4)
			b[0] = byte(valInt >> 24)
			b[1] = byte(valInt >> 16)
			b[2] = byte(valInt >> 8)
			b[3] = byte(valInt)
			encodedVal = b
		case "ip":
			ip := net.ParseIP(attr.Value)
			if ip == nil {
				// Log warning?
				continue
			}
			ip4 := ip.To4()
			if ip4 == nil {
				continue // Only IPv4 supported for standard IP attributes usually
			}
			encodedVal = ip4
		case "bytes":
			encodedVal = []byte(attr.Value)
		default:
			// Default to string
			encodedVal = []byte(attr.Value)
		}

		// 2. Add to Packet (Standard vs VSA)
		if attr.VendorID == 0 {
			// Standard Attribute
			packet.Add(radius.Type(attr.ID), encodedVal)
		} else {
			// Vendor Specific Attribute (VSA) - Type 26
			// Format: | Type (26) | Length | Vendor-ID (4 bytes) | VSA-Type | VSA-Length | Value... |
			// layeh/radius might not have a helper for arbitrary VSA construction easily accessible?
			// We construct the VSA payload manually to be safe and dependency-free.

			// Vendor Payload: Vendor-ID (4 bytes) + Sub-Attributes
			// Sub-Attribute: Type (1 byte) + Length (1 byte) + Value

			vsaSubLen := 2 + len(encodedVal) // SubType + SubLength + Value
			vsaPayload := make([]byte, 4+vsaSubLen)

			// Vendor ID (Big Endian)
			vsaPayload[0] = byte(attr.VendorID >> 24)
			vsaPayload[1] = byte(attr.VendorID >> 16)
			vsaPayload[2] = byte(attr.VendorID >> 8)
			vsaPayload[3] = byte(attr.VendorID)

			// Sub-Attribute
			vsaPayload[4] = attr.VendorType
			vsaPayload[5] = byte(vsaSubLen) // Length includes Type and Length fields
			copy(vsaPayload[6:], encodedVal)

			packet.Add(radius.Type(26), vsaPayload)
		}
	}

	// Send (Finalization happens inside sendPacket)
	nasPort := req.NASPort
	if nasPort == 0 {
		nasPort = 3799
	}

	var lastErr error
	for attempt := 0; attempt < c.retries; attempt++ {
		resp, err := c.sendPacket(ctx, packet, req.NASIP, nasPort)
		if err != nil {
			lastErr = err
			continue
		}

		result.Code = resp.Code
		result.LatencyMs = float64(time.Since(start).Milliseconds())

		switch resp.Code {
		case radius.CodeCoAACK:
			result.Success = true
			return result, nil
		case radius.CodeCoANAK:
			result.Success = false
			result.Error = "CoA rejected by NAS"
			return result, nil
		default:
			lastErr = fmt.Errorf("unexpected response code: %d", resp.Code)
		}
	}

	result.Success = false
	result.Error = fmt.Sprintf("failed after %d attempts: %v", c.retries, lastErr)
	result.LatencyMs = float64(time.Since(start).Milliseconds())
	return result, lastErr
}

// sendPacket sends a RADIUS packet to the NAS and waits for response.
func (c *Client) sendPacket(ctx context.Context, packet *radius.Packet, nasIP string, nasPort int) (*radius.Packet, error) {
	addr := net.JoinHostPort(nasIP, fmt.Sprintf("%d", nasPort))

	// Create UDP connection
	conn, err := net.DialTimeout("udp", addr, c.timeout)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to %s: %w", addr, err)
	}
	defer func() { _ = conn.Close() }()

	// Set deadline
	deadline, ok := ctx.Deadline()
	if !ok {
		deadline = time.Now().Add(c.timeout)
	}
	_ = conn.SetDeadline(deadline)

	// 3. Finalize and Encode packet with signatures
	encoded, err := c.FinalizeAndEncode(packet, packet.Secret)
	if err != nil {
		return nil, fmt.Errorf("failed to finalize packet: %w", err)
	}

	fmt.Printf("[DEBUG] SENDING PACKET HEX: %x\n", encoded)

	_, err = conn.Write(encoded)
	if err != nil {
		return nil, fmt.Errorf("failed to send packet: %w", err)
	}

	// Read response
	buf := make([]byte, radius.MaxPacketLength)
	n, err := conn.Read(buf)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	// Parse response
	resp, err := radius.Parse(buf[:n], []byte(packet.Secret))
	if err != nil {
		return nil, fmt.Errorf("failed to parse response: %w", err)
	}

	return resp, nil
}
