// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Go Engine                           ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

// Package snmp provides SNMP client and polling capabilities
//
// Responsibilities:
//   - SNMP GET/WALK operations
//   - Connection pooling
//   - Concurrent polling with rate limiting
//
// Supported SNMP versions: v1, v2c, v3
package snmp

import (
	"fmt"
	"time"

	"github.com/gosnmp/gosnmp"
)

// SNMPClient interface for strict dependency injection
type SNMPClient interface {
	Get(target string, oids []string) ([]Result, error)
	Walk(target string, rootOid string) ([]Result, error)
	GetBulk(targets []string, oids []string) map[string][]Result
}

// Client wraps gosnmp.GoSNMP with connection management
type Client struct {
	config *ClientConfig
}

// ClientConfig holds SNMP client configuration
type ClientConfig struct {
	Community string
	Version   gosnmp.SnmpVersion
	Timeout   time.Duration
	Retries   int
	MaxOids   int // Max OIDs per request (default 60)
	Port      uint16

	// SNMPv3 Security
	ContextName  string
	SecurityName string
	AuthProtocol gosnmp.SnmpV3AuthProtocol
	AuthPassword string
	PrivProtocol gosnmp.SnmpV3PrivProtocol
	PrivPassword string
}

// NewClient creates a new SNMP client with given config
func NewClient(cfg *ClientConfig) *Client {
	if cfg.MaxOids == 0 {
		cfg.MaxOids = 60
	}
	if cfg.Timeout == 0 {
		cfg.Timeout = 5 * time.Second
	}
	if cfg.Retries == 0 {
		cfg.Retries = 2
	}
	return &Client{config: cfg}
}

// DefaultCommunity = "cniap_dev_2026"
// DefaultClient creates a client with default SNMPv2c settings
func DefaultClient(community string) *Client {
	return NewClient(&ClientConfig{
		Community: community,
		Version:   gosnmp.Version2c,
		Timeout:   5 * time.Second,
		Retries:   2,
		MaxOids:   60,
	})
}

// Get performs SNMP GET for given OIDs on target
func (c *Client) Get(target string, oids []string) ([]Result, error) {
	snmp := c.newConnection(target)

	if err := snmp.Connect(); err != nil {
		return nil, fmt.Errorf("connect to %s: %w", target, err)
	}
	defer func() { _ = snmp.Conn.Close() }()

	result, err := snmp.Get(oids)
	if err != nil {
		return nil, fmt.Errorf("SNMP GET on %s: %w", target, err)
	}

	return c.parseResponse(target, result), nil
}

// Walk performs SNMP BulkWalk starting from given OID (Optimized)
func (c *Client) Walk(target string, rootOid string) ([]Result, error) {
	snmp := c.newConnection(target)

	if err := snmp.Connect(); err != nil {
		return nil, fmt.Errorf("connect to %s: %w", target, err)
	}
	defer func() { _ = snmp.Conn.Close() }()

	var results []Result
	// [OPTIMIZATION] Use BulkWalk for performance (Network IO Reduction)
	// Requires standard BulkWalk behavior
	err := snmp.BulkWalk(rootOid, func(pdu gosnmp.SnmpPDU) error {
		results = append(results, Result{
			Target: target,
			OID:    pdu.Name,
			Value:  c.pduValue(pdu),
			Type:   pdu.Type.String(),
		})
		return nil
	})

	if err != nil {
		return nil, fmt.Errorf("SNMP BULKWALK on %s: %w", target, err)
	}

	return results, nil
}

// GetBulk performs bulk GET for multiple targets concurrently
func (c *Client) GetBulk(targets []string, oids []string) map[string][]Result {
	results := make(map[string][]Result)
	ch := make(chan struct {
		target  string
		results []Result
		err     error
	}, len(targets))

	for _, target := range targets {
		go func(t string) {
			res, err := c.Get(t, oids)
			ch <- struct {
				target  string
				results []Result
				err     error
			}{t, res, err}
		}(target)
	}

	for range targets {
		r := <-ch
		if r.err == nil {
			results[r.target] = r.results
		}
	}

	return results
}

// newConnection creates a new gosnmp connection for target
func (c *Client) newConnection(target string) *gosnmp.GoSNMP {
	port := c.config.Port
	if port == 0 {
		port = 161
	}

	gs := &gosnmp.GoSNMP{
		Target:    target,
		Port:      port,
		Community: c.config.Community,
		Version:   c.config.Version,
		Timeout:   c.config.Timeout,
		Retries:   c.config.Retries,
		MaxOids:   c.config.MaxOids,
	}

	// Configure SNMPv3 if version matches
	if c.config.Version == gosnmp.Version3 {
		gs.ContextName = c.config.ContextName
		gs.SecurityModel = gosnmp.UserSecurityModel

		// Set Auth/Priv if provided
		if c.config.SecurityName != "" {
			sp := &gosnmp.UsmSecurityParameters{
				UserName:                 c.config.SecurityName,
				AuthenticationProtocol:   c.config.AuthProtocol,
				AuthenticationPassphrase: c.config.AuthPassword,
				PrivacyProtocol:          c.config.PrivProtocol,
				PrivacyPassphrase:        c.config.PrivPassword,
			}
			gs.SecurityParameters = sp

			// Determine MsgFlags based on Auth/Priv
			flags := gosnmp.NoAuthNoPriv
			if c.config.AuthPassword != "" {
				flags = gosnmp.AuthNoPriv
				if c.config.PrivPassword != "" {
					flags = gosnmp.AuthPriv
				}
			}
			gs.MsgFlags = flags
		}
	}

	return gs
}

// parseResponse converts SNMP PDUs to Results
func (c *Client) parseResponse(target string, packet *gosnmp.SnmpPacket) []Result {
	results := make([]Result, 0, len(packet.Variables))

	for _, pdu := range packet.Variables {
		results = append(results, Result{
			Target: target,
			OID:    pdu.Name,
			Value:  c.pduValue(pdu),
			Type:   pdu.Type.String(),
		})
	}

	return results
}

// pduValue extracts the value from a PDU
func (c *Client) pduValue(pdu gosnmp.SnmpPDU) any {
	switch pdu.Type {
	case gosnmp.OctetString:
		return string(pdu.Value.([]byte))
	case gosnmp.Integer, gosnmp.Counter32, gosnmp.Gauge32, gosnmp.TimeTicks, gosnmp.Counter64:
		return pdu.Value
	case gosnmp.ObjectIdentifier:
		return pdu.Value.(string)
	case gosnmp.IPAddress:
		return pdu.Value.(string)
	case gosnmp.NoSuchObject, gosnmp.NoSuchInstance:
		return nil
	default:
		return pdu.Value
	}
}

// Result represents a single SNMP result
type Result struct {
	Target string `json:"target"`
	OID    string `json:"oid"`
	Value  any    `json:"value"`
	Type   string `json:"type"`
	Error  string `json:"error,omitempty"`
}
