package ztp

import (
	"slices"
	"strings"
	"testing"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/config"
)

func TestNewService(t *testing.T) {
	// Test with nil cache and publisher (allowed for basic creation)
	cfg := &config.Config{}
	s := NewService(nil, nil, cfg)

	if s == nil {
		t.Fatal("NewService returned nil")
	}
	if s.running {
		t.Error("New service should not be running")
	}
	if s.conn != nil {
		t.Error("New service should not have connection")
	}
}

func TestZtpProfile_Struct(t *testing.T) {
	profile := ZtpProfile{
		Mac:        "001122334455",
		IP:         "192.168.1.100",
		Vendor:     "mikrotik",
		TemplateID: "campus-router",
	}

	if profile.Mac != "001122334455" {
		t.Errorf("Expected MAC 001122334455, got %s", profile.Mac)
	}
	if profile.IP != "192.168.1.100" {
		t.Errorf("Expected IP 192.168.1.100, got %s", profile.IP)
	}
	if profile.Vendor != "mikrotik" {
		t.Errorf("Expected vendor mikrotik, got %s", profile.Vendor)
	}
	if profile.TemplateID != "campus-router" {
		t.Errorf("Expected TemplateID campus-router, got %s", profile.TemplateID)
	}
}

func TestGetDHCPMessageType_EmptyPacket(t *testing.T) {
	// Packet too short
	shortPacket := make([]byte, 100)
	msgType := getDHCPMessageType(shortPacket)

	if msgType != 0 {
		t.Errorf("Expected 0 for short packet, got %d", msgType)
	}
}

func TestGetDHCPMessageType_NoOption53(t *testing.T) {
	// Packet with no message type option
	packet := make([]byte, 300)
	// Magic cookie
	packet[236] = 0x63
	packet[237] = 0x82
	packet[238] = 0x53
	packet[239] = 0x63
	// End option
	packet[240] = OptionEnd

	msgType := getDHCPMessageType(packet)
	if msgType != 0 {
		t.Errorf("Expected 0 for packet without Option 53, got %d", msgType)
	}
}

func TestGetDHCPMessageType_Discover(t *testing.T) {
	// Packet with DHCP Discover type
	packet := make([]byte, 300)
	// Magic cookie
	packet[236] = 0x63
	packet[237] = 0x82
	packet[238] = 0x53
	packet[239] = 0x63
	// Option 53 (Message Type)
	packet[240] = 53
	packet[241] = 1
	packet[242] = DHCPDiscover
	// End option
	packet[243] = OptionEnd

	msgType := getDHCPMessageType(packet)
	if msgType != DHCPDiscover {
		t.Errorf("Expected DISCOVER (%d), got %d", DHCPDiscover, msgType)
	}
}

func TestGetDHCPMessageType_Request(t *testing.T) {
	packet := make([]byte, 300)
	packet[236] = 0x63
	packet[237] = 0x82
	packet[238] = 0x53
	packet[239] = 0x63
	packet[240] = 53
	packet[241] = 1
	packet[242] = DHCPRequest
	packet[243] = OptionEnd

	msgType := getDHCPMessageType(packet)
	if msgType != DHCPRequest {
		t.Errorf("Expected REQUEST (%d), got %d", DHCPRequest, msgType)
	}
}

func TestDHCPConstants(t *testing.T) {
	// Verify DHCP message type constants
	if DHCPDiscover != 1 {
		t.Errorf("DHCPDiscover should be 1, got %d", DHCPDiscover)
	}
	if DHCPOffer != 2 {
		t.Errorf("DHCPOffer should be 2, got %d", DHCPOffer)
	}
	if DHCPRequest != 3 {
		t.Errorf("DHCPRequest should be 3, got %d", DHCPRequest)
	}
	if DHCPAck != 5 {
		t.Errorf("DHCPAck should be 5, got %d", DHCPAck)
	}
}

func TestOptionConstants(t *testing.T) {
	// Verify DHCP option constants
	if OptionSubnetMask != 1 {
		t.Errorf("OptionSubnetMask should be 1, got %d", OptionSubnetMask)
	}
	if OptionRouter != 3 {
		t.Errorf("OptionRouter should be 3, got %d", OptionRouter)
	}
	if OptionEnd != 255 {
		t.Errorf("OptionEnd should be 255, got %d", OptionEnd)
	}
}

// Template tests
func TestDefaultTemplateConfig(t *testing.T) {
	cfg := DefaultTemplateConfig()

	if cfg.DNS1 != "8.8.8.8" {
		t.Errorf("Expected DNS1 8.8.8.8, got %s", cfg.DNS1)
	}
	if cfg.RadiusAuthPort != 1812 {
		t.Errorf("Expected RADIUS Auth Port 1812, got %d", cfg.RadiusAuthPort)
	}
	if cfg.RadiusAcctPort != 1813 {
		t.Errorf("Expected RADIUS Acct Port 1813, got %d", cfg.RadiusAcctPort)
	}
	if cfg.SNMPCommunity != "public" {
		t.Errorf("Expected SNMP Community 'public', got %s", cfg.SNMPCommunity)
	}
	if cfg.Timezone != "Asia/Jakarta" {
		t.Errorf("Expected Timezone Asia/Jakarta, got %s", cfg.Timezone)
	}
}

func TestRenderMikrotikConfig(t *testing.T) {
	cfg := TemplateConfig{
		Hostname:       "router-test",
		DeviceIP:       "192.168.1.1",
		Gateway:        "192.168.1.254",
		Netmask:        "24",
		DNS1:           "8.8.8.8",
		DNS2:           "8.8.4.4",
		RadiusServer:   "10.0.0.100",
		RadiusSecret:   "secret123",
		RadiusAuthPort: 1812,
		RadiusAcctPort: 1813,
		SNMPCommunity:  "campus",
		SNMPContact:    "noc@campus.edu",
		SNMPLocation:   "Building A",
		NTPServer:      "id.pool.ntp.org",
	}

	config, err := RenderMikrotikConfig(cfg)
	if err != nil {
		t.Fatalf("Failed to render config: %v", err)
	}

	// Verify key elements in output
	if !strings.Contains(config, "router-test") {
		t.Error("Config should contain hostname")
	}
	if !strings.Contains(config, "192.168.1.1") {
		t.Error("Config should contain device IP")
	}
	if !strings.Contains(config, "RADIUS Configuration") || !strings.Contains(config, "address=10.0.0.100") {
		t.Error("Config should contain RADIUS config (address=10.0.0.100)")
	}
	if !strings.Contains(config, "MikroTik RouterOS Configuration") {
		t.Error("Config should contain header comment")
	}
}

func TestRenderMikrotikConfig_WithHotspot(t *testing.T) {
	cfg := TemplateConfig{
		Hostname:         "hotspot-router",
		DeviceIP:         "192.168.10.1",
		Gateway:          "192.168.10.254",
		Netmask:          "24",
		DNS1:             "8.8.8.8",
		DNS2:             "8.8.4.4",
		HotspotEnabled:   true,
		HotspotInterface: "ether2",
		HotspotPoolStart: "192.168.10.100",
		HotspotPoolEnd:   "192.168.10.200",
		RadiusServer:     "10.0.0.100",
		RadiusSecret:     "secret",
		RadiusAuthPort:   1812,
		RadiusAcctPort:   1813,
		SNMPCommunity:    "public",
		NTPServer:        "pool.ntp.org",
	}

	config, err := RenderMikrotikConfig(cfg)
	if err != nil {
		t.Fatalf("Failed to render config: %v", err)
	}

	// Hotspot specific config should be present
	if !strings.Contains(config, "Hotspot Configuration") {
		t.Error("Config should contain hotspot section")
	}
	if !strings.Contains(config, "hs-pool") {
		t.Error("Config should contain hotspot pool")
	}
}

func TestGetTemplate(t *testing.T) {
	// Test existing template
	renderer := GetTemplate("mikrotik")
	if renderer == nil {
		t.Error("Expected mikrotik template to exist")
	}

	// Test non-existing template
	renderer = GetTemplate("unknown_vendor")
	if renderer != nil {
		t.Error("Expected nil for unknown vendor")
	}
}

func TestSupportedTemplates(t *testing.T) {
	templates := SupportedTemplates()

	if len(templates) == 0 {
		t.Error("Expected at least one supported template")
	}

	// Check mikrotik is in the list
	found := slices.Contains(templates, "mikrotik")
	if !found {
		t.Error("Expected 'mikrotik' in supported templates")
	}
}

func TestTemplateConfig_Struct(t *testing.T) {
	cfg := TemplateConfig{
		Hostname:       "test-device",
		DeviceIP:       "10.0.0.1",
		Gateway:        "10.0.0.254",
		Netmask:        "24",
		DNS1:           "1.1.1.1",
		DNS2:           "1.0.0.1",
		RadiusServer:   "radius.local",
		RadiusSecret:   "secret",
		RadiusAuthPort: 1812,
		RadiusAcctPort: 1813,
		SNMPCommunity:  "private",
		SNMPContact:    "admin@test.com",
		SNMPLocation:   "DC1",
	}

	if cfg.Hostname != "test-device" {
		t.Errorf("Hostname mismatch")
	}
	if cfg.DeviceIP != "10.0.0.1" {
		t.Error("DeviceIP mismatch")
	}
	if cfg.Gateway != "10.0.0.254" {
		t.Error("Gateway mismatch")
	}
	if cfg.Netmask != "24" {
		t.Error("Netmask mismatch")
	}
	if cfg.DNS1 != "1.1.1.1" {
		t.Error("DNS1 mismatch")
	}
	if cfg.DNS2 != "1.0.0.1" {
		t.Error("DNS2 mismatch")
	}
	if cfg.RadiusServer != "radius.local" {
		t.Error("RadiusServer mismatch")
	}
	if cfg.RadiusSecret != "secret" {
		t.Error("RadiusSecret mismatch")
	}
	if cfg.RadiusAuthPort != 1812 {
		t.Error("RADIUS auth port mismatch")
	}
	if cfg.RadiusAcctPort != 1813 {
		t.Error("RADIUS acct port mismatch")
	}
	if cfg.SNMPCommunity != "private" {
		t.Error("SNMPCommunity mismatch")
	}
	if cfg.SNMPContact != "admin@test.com" {
		t.Error("SNMPContact mismatch")
	}
	if cfg.SNMPLocation != "DC1" {
		t.Error("SNMPLocation mismatch")
	}
}
