package snmp

import (
	"testing"
	"time"

	"github.com/gosnmp/gosnmp"
)

// =============================================================================
// Client Configuration Tests
// =============================================================================

func TestNewClient_DefaultValues(t *testing.T) {
	cfg := &ClientConfig{
		Community: "public",
		Version:   gosnmp.Version2c,
	}

	client := NewClient(cfg)

	if client.config.MaxOids != 60 {
		t.Errorf("Expected default MaxOids=60, got %d", client.config.MaxOids)
	}
	if client.config.Timeout != 5*time.Second {
		t.Errorf("Expected default Timeout=5s, got %v", client.config.Timeout)
	}
	if client.config.Retries != 2 {
		t.Errorf("Expected default Retries=2, got %d", client.config.Retries)
	}
}

func TestNewClient_CustomValues(t *testing.T) {
	cfg := &ClientConfig{
		Community: "private",
		Version:   gosnmp.Version2c,
		Timeout:   10 * time.Second,
		Retries:   5,
		MaxOids:   100,
	}

	client := NewClient(cfg)

	if client.config.MaxOids != 100 {
		t.Errorf("Expected MaxOids=100, got %d", client.config.MaxOids)
	}
	if client.config.Timeout != 10*time.Second {
		t.Errorf("Expected Timeout=10s, got %v", client.config.Timeout)
	}
	if client.config.Retries != 5 {
		t.Errorf("Expected Retries=5, got %d", client.config.Retries)
	}
}

func TestDefaultClient_V2cSettings(t *testing.T) {
	client := DefaultClient("public")

	if client.config.Community != "public" {
		t.Errorf("Expected community='public', got '%s'", client.config.Community)
	}
	if client.config.Version != gosnmp.Version2c {
		t.Errorf("Expected Version=2c, got %v", client.config.Version)
	}
}

// =============================================================================
// PDU Value Parsing Tests
// =============================================================================

// =============================================================================
// PDU Value Parsing Tests (Table Driven)
// =============================================================================

func TestPduValue(t *testing.T) {
	client := DefaultClient("public")

	tests := []struct {
		name     string
		pdu      gosnmp.SnmpPDU
		expected interface{}
	}{
		{
			name: "OctetString",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.OctetString,
				Value: []byte("Linux router1"),
			},
			expected: "Linux router1",
		},
		{
			name: "Integer",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.Integer,
				Value: 99,
			},
			expected: 99,
		},
		{
			name: "Counter32",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.Counter32,
				Value: uint32(12345),
			},
			expected: uint32(12345),
		},
		{
			name: "Gauge32",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.Gauge32,
				Value: uint32(50),
			},
			expected: uint32(50),
		},
		{
			name: "TimeTicks",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.TimeTicks,
				Value: uint32(99999),
			},
			expected: uint32(99999),
		},
		{
			name: "Counter64",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.Counter64,
				Value: uint64(10000000000),
			},
			expected: uint64(10000000000),
		},
		{
			name: "ObjectIdentifier",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.ObjectIdentifier,
				Value: ".1.3.6.1.4.1",
			},
			expected: ".1.3.6.1.4.1",
		},
		{
			name: "IPAddress",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.IPAddress,
				Value: "192.168.10.1",
			},
			expected: "192.168.10.1",
		},
		{
			name: "NoSuchObject",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.NoSuchObject,
				Value: nil,
			},
			expected: nil,
		},
		{
			name: "NoSuchInstance",
			pdu: gosnmp.SnmpPDU{
				Type:  gosnmp.NoSuchInstance,
				Value: nil,
			},
			expected: nil,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			result := client.pduValue(tt.pdu)
			if result != tt.expected {
				t.Errorf("pduValue(%s): expected %v, got %v", tt.name, tt.expected, result)
			}
		})
	}
}

// =============================================================================
// Result Struct Tests
// =============================================================================

func TestResult_Struct(t *testing.T) {
	result := Result{
		Target: "192.168.1.1",
		OID:    ".1.3.6.1.2.1.1.1.0",
		Value:  "Test Value",
		Type:   "OctetString",
	}

	if result.Target != "192.168.1.1" {
		t.Errorf("Expected Target='192.168.1.1', got '%s'", result.Target)
	}
	if result.Error != "" {
		t.Errorf("Expected empty Error, got '%s'", result.Error)
	}
}

// =============================================================================
// SNMPv3 Configuration Tests
// =============================================================================

func TestNewClient_V3Config(t *testing.T) {
	cfg := &ClientConfig{
		Version:      gosnmp.Version3,
		SecurityName: "admin",
		AuthProtocol: gosnmp.SHA,
		AuthPassword: "authpass123",
		PrivProtocol: gosnmp.AES,
		PrivPassword: "privpass123",
	}

	client := NewClient(cfg)

	if client.config.SecurityName != "admin" {
		t.Errorf("Expected SecurityName='admin', got '%s'", client.config.SecurityName)
	}
	if client.config.AuthProtocol != gosnmp.SHA {
		t.Errorf("Expected AuthProtocol=SHA, got %v", client.config.AuthProtocol)
	}
}

// =============================================================================
// GetBulk Tests (Concurrent)
// =============================================================================

func TestGetBulk_EmptyTargets(t *testing.T) {
	client := DefaultClient("public")

	results := client.GetBulk([]string{}, []string{".1.3.6.1.2.1.1.1.0"})

	if len(results) != 0 {
		t.Errorf("Expected empty results for empty targets, got %d", len(results))
	}
}
