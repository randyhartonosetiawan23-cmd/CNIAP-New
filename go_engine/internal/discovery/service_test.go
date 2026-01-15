package discovery

import (
	"context"
	"net"
	"testing"
	"time"
)

func TestNewService(t *testing.T) {
	s := NewService(1 * time.Hour)

	if s.ScanInterval != 1*time.Hour {
		t.Errorf("Expected interval 1h, got %v", s.ScanInterval)
	}

	// [M01-FIX] Updated to use Config.Subnets instead of Subnet
	if len(s.Config.Subnets) == 0 {
		t.Error("Expected default subnets to be set")
	}

	if s.Config.Community == "" {
		t.Error("Expected default community to be set")
	}
}

func TestServiceGetDevices_Empty(t *testing.T) {
	s := NewService(1 * time.Hour)

	devices := s.GetDevices()
	if len(devices) != 0 {
		t.Errorf("Expected 0 devices, got %d", len(devices))
	}
}

func TestServiceStart_ContextCancel(t *testing.T) {
	s := NewService(100 * time.Millisecond)

	ctx, cancel := context.WithCancel(context.Background())

	done := make(chan error)
	go func() {
		done <- s.Start(ctx)
	}()

	// Cancel after short delay
	time.Sleep(50 * time.Millisecond)
	cancel()

	select {
	case err := <-done:
		if err != context.Canceled {
			t.Errorf("Expected context.Canceled, got %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Service did not stop on context cancel")
	}
}

func TestDiscoveredDevice_Struct(t *testing.T) {
	now := time.Now()
	device := DiscoveredDevice{
		IP:           "192.168.1.1",
		SysName:      "switch01",
		SysDescr:     "Cisco IOS",
		SysObjectID:  "1.3.6.1.4.1.9",
		Uptime:       100000,
		DiscoveredAt: now,
	}

	// Validate all struct fields are correctly assigned
	if device.IP != "192.168.1.1" {
		t.Errorf("Expected IP 192.168.1.1, got %s", device.IP)
	}
	if device.SysName != "switch01" {
		t.Errorf("Expected SysName switch01, got %s", device.SysName)
	}
	if device.SysDescr != "Cisco IOS" {
		t.Errorf("Expected SysDescr 'Cisco IOS', got %s", device.SysDescr)
	}
	if device.SysObjectID != "1.3.6.1.4.1.9" {
		t.Errorf("Expected SysObjectID '1.3.6.1.4.1.9', got %s", device.SysObjectID)
	}
	if device.Uptime != 100000 {
		t.Errorf("Expected Uptime 100000, got %d", device.Uptime)
	}
	if !device.DiscoveredAt.Equal(now) {
		t.Errorf("Expected DiscoveredAt %v, got %v", now, device.DiscoveredAt)
	}
}

func TestIncrementIP(t *testing.T) {
	tests := []struct {
		input    string
		expected string
	}{
		{"192.168.1.1", "192.168.1.2"},
		{"192.168.1.254", "192.168.1.255"},
		{"192.168.1.255", "192.168.2.0"},
		{"10.0.0.255", "10.0.1.0"},
	}

	for _, tc := range tests {
		ip := net.ParseIP(tc.input).To4()
		if ip == nil {
			t.Fatalf("Failed to parse IP: %s", tc.input)
		}
		incrementIP(ip)
		result := ip.String()
		if result != tc.expected {
			t.Errorf("incrementIP(%s) = %s, want %s", tc.input, result, tc.expected)
		}
	}
}

func TestServiceSubnetConfiguration(t *testing.T) {
	s := NewService(1 * time.Hour)

	// [M01-FIX] Test default subnets (now using Config.Subnets)
	if len(s.Config.Subnets) == 0 || s.Config.Subnets[0] != "192.168.1.0/24" {
		t.Errorf("Expected default subnet 192.168.1.0/24, got %v", s.Config.Subnets)
	}

	// Test default community
	if s.Config.Community != "public" {
		t.Errorf("Expected default community 'public', got %s", s.Config.Community)
	}

	// [M01-FIX] Test SetSubnets method
	err := s.SetSubnets([]string{"10.0.0.0/8", "172.16.0.0/12"})
	if err != nil {
		t.Errorf("SetSubnets failed: %v", err)
	}
	if len(s.Config.Subnets) != 2 {
		t.Errorf("Expected 2 subnets after SetSubnets, got %d", len(s.Config.Subnets))
	}

	// Test invalid subnet
	err = s.SetSubnets([]string{"invalid-cidr"})
	if err == nil {
		t.Error("Expected error for invalid CIDR, got nil")
	}
}
