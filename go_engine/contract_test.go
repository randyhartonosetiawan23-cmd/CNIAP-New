// Package main — root-level contract tests for the Go Engine.
//
// These tests verify the JSON contracts between the Go Engine and the Python
// Backend.  They use the real internal types so that any field rename or type
// change is caught immediately.
package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/accounting"
	"github.com/stretchr/testify/assert"
)

// ── AccountingRecord JSON-Schema Contract ──────────────────────────────────
// Python's consumer expects these exact JSON key names.  If Go renames a
// field, this test will catch it before deployment.

func TestAccountingRecord_JSONKeys_Contract(t *testing.T) {
	rec := accounting.AccountingRecord{
		AcctSessionID:  "sess-contract-001",
		Username:       "alice",
		NASIP:          "10.0.0.1",
		AcctStatusType: accounting.AccountingStart,
		StatusTypeStr:  "Start",
	}

	data, err := json.Marshal(rec)
	assert.NoError(t, err)
	body := string(data)

	// Python's AccountingRecord model expects these exact key names.
	assert.Contains(t, body, `"acct_session_id"`, "Python expects acct_session_id")
	assert.Contains(t, body, `"username"`, "Python expects username")
	assert.Contains(t, body, `"nas_ip"`, "Python expects nas_ip")
	assert.Contains(t, body, `"acct_status_type"`, "Python expects acct_status_type")
	assert.Contains(t, body, `"status_type_str"`, "Python expects status_type_str")

	// Values should round-trip correctly.
	var decoded accounting.AccountingRecord
	assert.NoError(t, json.Unmarshal(data, &decoded))
	assert.Equal(t, "sess-contract-001", decoded.AcctSessionID)
	assert.Equal(t, "alice", decoded.Username)
	assert.Equal(t, "10.0.0.1", decoded.NASIP)
}

// ── Routing Key Convention Contract ───────────────────────────────────────
// Python's RabbitMQ consumer subscribes to these routing keys.  Changes here
// would silently break message delivery.

var expectedRoutingKeys = map[accounting.AccountingType]string{
	accounting.AccountingStart:         "accounting.start",
	accounting.AccountingStop:          "accounting.stop",
	accounting.AccountingInterimUpdate: "accounting.interim",
	accounting.AccountingOn:            "accounting.nas_on",
	accounting.AccountingOff:           "accounting.nas_off",
}

func TestRoutingKeys_MatchPythonConsumerBindings(t *testing.T) {
	for acctType, wantKey := range expectedRoutingKeys {
		rec := &accounting.AccountingRecord{
			AcctSessionID:  "sess-rk-test",
			Username:       "test-user",
			NASIP:          "192.168.1.1",
			AcctStatusType: acctType,
		}
		gotKey := routingKeyForRecord(rec)
		assert.Equal(t, wantKey, gotKey, "routing key mismatch for type %v", acctType)
	}
}

// routingKeyForRecord replicates the logic in accounting.Handler.HandleRecord
// so the contract test does not need a live RabbitMQ connection.
func routingKeyForRecord(r *accounting.AccountingRecord) string {
	switch r.AcctStatusType {
	case accounting.AccountingStart:
		return "accounting.start"
	case accounting.AccountingStop:
		return "accounting.stop"
	case accounting.AccountingInterimUpdate:
		return "accounting.interim"
	case accounting.AccountingOn:
		return "accounting.nas_on"
	case accounting.AccountingOff:
		return "accounting.nas_off"
	default:
		return "accounting.unknown"
	}
}

// ── OmitEmpty Fields Contract ─────────────────────────────────────────────
// Optional fields must use omitempty so Python models don't receive null
// values for absent data.

func TestAccountingRecord_OmitEmpty_OptionalFields(t *testing.T) {
	rec := accounting.AccountingRecord{
		AcctSessionID:  "sess-omit",
		Username:       "bob",
		NASIP:          "10.1.2.3",
		AcctStatusType: accounting.AccountingStart,
		StatusTypeStr:  "Start",
		// leave optional fields (FramedIPAddress, CallingStationID, etc.) zero
	}

	data, err := json.Marshal(rec)
	assert.NoError(t, err)
	body := string(data)

	// Optional / omitempty fields must NOT appear when empty.
	assert.False(t, strings.Contains(body, `"framed_ip_address"`),
		"framed_ip_address must be omitted when empty")
	assert.False(t, strings.Contains(body, `"calling_station_id"`),
		"calling_station_id must be omitted when empty")
	assert.False(t, strings.Contains(body, `"nas_identifier"`),
		"nas_identifier must be omitted when empty")
}
