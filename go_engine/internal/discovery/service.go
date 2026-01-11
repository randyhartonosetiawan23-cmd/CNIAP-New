package discovery

import (
	"context"
	"fmt"
	"net"
	"time"

	g "github.com/gosnmp/gosnmp"
	"github.com/rs/zerolog/log"
)

// DiscoveredDevice represents a device found during scan
type DiscoveredDevice struct {
	IP           string
	SysName      string
	SysDescr     string
	SysObjectID  string
	Uptime       uint32
	DiscoveredAt time.Time
}

type Service struct {
	ScanInterval time.Duration
	Subnet       string
	Community    string
	devices      []DiscoveredDevice
}

func NewService(interval time.Duration) *Service {
	return &Service{
		ScanInterval: interval,
		Subnet:       "192.168.1.0/24", // Default, can be configured
		Community:    "public",         // Default SNMP community
	}
}

func (s *Service) Start(ctx context.Context) error {
	log.Info().Msg("Device Discovery Service started")

	ticker := time.NewTicker(s.ScanInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			s.scanNetwork()
		}
	}
}

func (s *Service) scanNetwork() {
	log.Debug().Str("subnet", s.Subnet).Msg("Starting network scan...")

	// Parse subnet
	_, ipnet, err := net.ParseCIDR(s.Subnet)
	if err != nil {
		log.Error().Err(err).Str("subnet", s.Subnet).Msg("Invalid subnet")
		return
	}

	// Get all IPs in subnet
	var discovered []DiscoveredDevice
	for ip := ipnet.IP.Mask(ipnet.Mask); ipnet.Contains(ip); incrementIP(ip) {
		target := ip.String()

		// Skip network and broadcast addresses
		if target == ipnet.IP.String() {
			continue
		}

		// Try SNMP query
		device := s.probeSNMP(target)
		if device != nil {
			discovered = append(discovered, *device)
			log.Info().
				Str("ip", target).
				Str("name", device.SysName).
				Msg("Discovered device")
		}
	}

	s.devices = discovered
	log.Info().Int("count", len(discovered)).Msg("Network scan completed")
}

func (s *Service) probeSNMP(ip string) *DiscoveredDevice {
	snmp := &g.GoSNMP{
		Target:    ip,
		Port:      161,
		Community: s.Community,
		Version:   g.Version2c,
		Timeout:   time.Duration(1) * time.Second,
		Retries:   1,
	}

	err := snmp.Connect()
	if err != nil {
		return nil
	}
	defer snmp.Conn.Close()

	// Query sysDescr, sysName, sysObjectID, sysUptime
	oids := []string{
		"1.3.6.1.2.1.1.1.0", // sysDescr
		"1.3.6.1.2.1.1.5.0", // sysName
		"1.3.6.1.2.1.1.2.0", // sysObjectID
		"1.3.6.1.2.1.1.3.0", // sysUptime
	}

	result, err := snmp.Get(oids)
	if err != nil {
		return nil
	}

	device := &DiscoveredDevice{
		IP:           ip,
		DiscoveredAt: time.Now(),
	}

	for _, variable := range result.Variables {
		switch variable.Name {
		case ".1.3.6.1.2.1.1.1.0":
			device.SysDescr = fmt.Sprintf("%s", variable.Value)
		case ".1.3.6.1.2.1.1.5.0":
			device.SysName = fmt.Sprintf("%s", variable.Value)
		case ".1.3.6.1.2.1.1.2.0":
			device.SysObjectID = fmt.Sprintf("%s", variable.Value)
		case ".1.3.6.1.2.1.1.3.0":
			if v, ok := variable.Value.(uint32); ok {
				device.Uptime = v
			}
		}
	}

	return device
}

// GetDevices returns the last discovered devices
func (s *Service) GetDevices() []DiscoveredDevice {
	return s.devices
}

func incrementIP(ip net.IP) {
	for j := len(ip) - 1; j >= 0; j-- {
		ip[j]++
		if ip[j] > 0 {
			break
		}
	}
}
