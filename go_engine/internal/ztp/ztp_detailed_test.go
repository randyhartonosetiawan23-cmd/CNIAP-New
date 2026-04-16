package ztp

import (
	"testing"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/config"
)

func TestZTP_Helpers_Detailed(t *testing.T) {
	cfg := &config.Config{
		ZTPSubnetMask:    "255.255.0.0",
		ZTPDefaultRouter: "192.168.1.1",
		ZTPDNSServers:    "8.8.8.8,1.1.1.1",
		ZTPTFTPServer:   "10.0.0.1",
		ZTPBootFile: map[string]string{
			"mikrotik": "mikrotik.rsc",
			"generic":   "boot.cfg",
		},
	}

	t.Run("getDHCPMessageType_Padding", func(t *testing.T) {
		packet := make([]byte, 300)
		packet[236] = 0x63; packet[237] = 0x82; packet[238] = 0x53; packet[239] = 0x63
		packet[240] = 0 // Pad
		packet[241] = 53
		packet[242] = 1
		packet[243] = 1 // Discover
		packet[244] = OptionEnd
		
		msgType := getDHCPMessageType(packet)
		if msgType != 1 {
			t.Errorf("Expected 1, got %d", msgType)
		}
	})

	t.Run("getSubnetMask_Default", func(t *testing.T) {
		s := &Service{config: &config.Config{}}
		mask := s.getSubnetMask()
		if mask[3] != 0 {
			t.Error("Expected default .0")
		}
		
		s2 := &Service{config: &config.Config{ZTPSubnetMask: "255.255.255.128"}}
		mask2 := s2.getSubnetMask()
		if mask2[3] != 128 {
			t.Errorf("Expected 128, got %d", mask2[3])
		}
	})

	t.Run("getBootFileForVendor", func(t *testing.T) {
		s := &Service{config: cfg}
		
		// Map match
		if s.getBootFileForVendor("mikrotik") != "mikrotik.rsc" {
			t.Error("Mikrotik match failed")
		}
		
		// Fallback to generic
		if s.getBootFileForVendor("cisco") != "boot.cfg" {
			t.Error("Generic fallback failed")
		}
		
		// Last resort
		s2 := &Service{config: &config.Config{}}
		if s2.getBootFileForVendor("any") != "boot.cfg" {
			t.Error("Last resort failed")
		}
	})
	
	t.Run("parseDNSServers", func(t *testing.T) {
		s := &Service{}
		// Multiple IPs
		servers := s.parseDNSServers("8.8.8.8, 1.1.1.1")
		if len(servers) != 2 {
			t.Errorf("Expected 2, got %d", len(servers))
		}
		
		// Invalid IP
		servers = s.parseDNSServers("8.8.8.8, invalid")
		if len(servers) != 1 {
			t.Errorf("Expected 1, got %d", len(servers))
		}
	})
}
