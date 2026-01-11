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

	if s.Subnet == "" {
		t.Error("Expected default subnet to be set")
	}

	if s.Community == "" {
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

	if device.IP != "192.168.1.1" {
		t.Errorf("Expected IP 192.168.1.1, got %s", device.IP)
	}
	if device.SysName != "switch01" {
		t.Errorf("Expected SysName switch01, got %s", device.SysName)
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

	// Test default subnet
	if s.Subnet != "192.168.1.0/24" {
		t.Errorf("Expected default subnet 192.168.1.0/24, got %s", s.Subnet)
	}

	// Test default community
	if s.Community != "public" {
		t.Errorf("Expected default community 'public', got %s", s.Community)
	}
}
