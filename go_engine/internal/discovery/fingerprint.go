package discovery

// ═══════════════════════════════════════════════════════════════════════════════
// CNIAP - Device Fingerprinting
// ═══════════════════════════════════════════════════════════════════════════════
//
// Maps sysObjectID to vendor/device type for automatic classification.
//
// @module internal/discovery/fingerprint.go
// @author CNIAP Team

// VendorInfo contains vendor identification data
type VendorInfo struct {
	Vendor        string // e.g., "MikroTik", "Cisco", "Ubiquiti"
	Model         string // e.g., "hAP ac³", "RB1100AHx4"
	Type          string // e.g., "router", "switch", "ap"
	Capabilities  []string
	ConfigSupport bool // Whether we can push config
}

// Fingerprint database keyed by sysObjectID prefix
// Reference: https://oidref.com/1.3.6.1.4.1
var fingerprintDB = map[string]VendorInfo{
	// ─────────────────────────────────────────────────────────────────
	// MikroTik (Enterprise ID: 14988)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.14988": {
		Vendor:        "MikroTik",
		Model:         "RouterOS",
		Type:          "router",
		Capabilities:  []string{"radius", "hotspot", "dhcp", "snmp", "api"},
		ConfigSupport: true,
	},

	// ─────────────────────────────────────────────────────────────────
	// Cisco (Enterprise ID: 9)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.9.1.1": {
		Vendor:        "Cisco",
		Model:         "IOS Router",
		Type:          "router",
		Capabilities:  []string{"radius", "snmp"},
		ConfigSupport: false, // Needs proper SSH/Telnet
	},
	"1.3.6.1.4.1.9.1.516": {
		Vendor:        "Cisco",
		Model:         "Catalyst 2960",
		Type:          "switch",
		Capabilities:  []string{"snmp", "vlan"},
		ConfigSupport: false,
	},

	// ─────────────────────────────────────────────────────────────────
	// Ubiquiti (Enterprise ID: 41112)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.41112": {
		Vendor:        "Ubiquiti",
		Model:         "UniFi/EdgeMax",
		Type:          "ap",
		Capabilities:  []string{"radius", "snmp"},
		ConfigSupport: false, // Uses UniFi Controller
	},

	// ─────────────────────────────────────────────────────────────────
	// Huawei (Enterprise ID: 2011)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.2011": {
		Vendor:        "Huawei",
		Model:         "VRP Device",
		Type:          "switch",
		Capabilities:  []string{"snmp"},
		ConfigSupport: false,
	},

	// ─────────────────────────────────────────────────────────────────
	// HPE/Aruba (Enterprise ID: 11)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.11.2.14": {
		Vendor:        "HPE/Aruba",
		Model:         "ProCurve",
		Type:          "switch",
		Capabilities:  []string{"snmp", "vlan"},
		ConfigSupport: false,
	},

	// ─────────────────────────────────────────────────────────────────
	// Juniper (Enterprise ID: 2636)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.2636": {
		Vendor:        "Juniper",
		Model:         "Junos Device",
		Type:          "router",
		Capabilities:  []string{"snmp"},
		ConfigSupport: false,
	},

	// ─────────────────────────────────────────────────────────────────
	// TP-Link (Enterprise ID: 11863)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.11863": {
		Vendor:        "TP-Link",
		Model:         "Switch/AP",
		Type:          "ap",
		Capabilities:  []string{"snmp"},
		ConfigSupport: false,
	},

	// ─────────────────────────────────────────────────────────────────
	// Generic Linux/Net-SNMP (Enterprise ID: 8072)
	// ─────────────────────────────────────────────────────────────────
	"1.3.6.1.4.1.8072": {
		Vendor:        "Linux",
		Model:         "Net-SNMP",
		Type:          "server",
		Capabilities:  []string{"snmp"},
		ConfigSupport: false,
	},
}

// FingerprintDevice identifies a device by its sysObjectID
func FingerprintDevice(sysObjectID string) *VendorInfo {
	// Try exact match first
	if info, ok := fingerprintDB[sysObjectID]; ok {
		return &info
	}

	// Try prefix matching (for vendor-level identification)
	for prefix, info := range fingerprintDB {
		if len(sysObjectID) >= len(prefix) && sysObjectID[:len(prefix)] == prefix {
			return &info
		}
	}

	// Unknown device
	return &VendorInfo{
		Vendor:        "Unknown",
		Model:         "Generic SNMP Device",
		Type:          "unknown",
		Capabilities:  []string{"snmp"},
		ConfigSupport: false,
	}
}

// GetSupportedVendors returns list of vendors we can push config to
func GetSupportedVendors() []string {
	vendors := []string{}
	seen := map[string]bool{}
	for _, info := range fingerprintDB {
		if info.ConfigSupport && !seen[info.Vendor] {
			vendors = append(vendors, info.Vendor)
			seen[info.Vendor] = true
		}
	}
	return vendors
}
