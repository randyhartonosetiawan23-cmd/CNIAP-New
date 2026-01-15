package discovery

import (
	"context"
	"fmt"
	"net"
	"os"
	"strings"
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

// DiscoveryConfig holds configurable discovery parameters
// [M01-FIX] Made subnet configurable via environment variable
type DiscoveryConfig struct {
	Subnets   []string      // Multiple subnets to scan
	Community string        // SNMP community string
	Timeout   time.Duration // SNMP timeout
	Retries   int           // SNMP retries
}

type Service struct {
	ScanInterval time.Duration
	Config       DiscoveryConfig
	devices      []DiscoveredDevice
}

// NewService creates a new discovery service with configurable subnets
// [M01-FIX] Now reads subnets from DISCOVERY_SUBNETS env var (comma-separated)
func NewService(interval time.Duration) *Service {
	// Default configuration
	config := DiscoveryConfig{
		Subnets:   []string{"192.168.1.0/24"},
		Community: "public",
		Timeout:   2 * time.Second,
		Retries:   1,
	}

	// [M01-FIX] Read subnets from environment variable
	if envSubnets := os.Getenv("DISCOVERY_SUBNETS"); envSubnets != "" {
		subnets := strings.Split(envSubnets, ",")
		var validSubnets []string
		for _, subnet := range subnets {
			subnet = strings.TrimSpace(subnet)
			if _, _, err := net.ParseCIDR(subnet); err == nil {
				validSubnets = append(validSubnets, subnet)
			} else {
				log.Warn().Str("subnet", subnet).Msg("Invalid subnet in DISCOVERY_SUBNETS, skipping")
			}
		}
		if len(validSubnets) > 0 {
			config.Subnets = validSubnets
		}
	}

	// Read community from environment
	if envCommunity := os.Getenv("DISCOVERY_SNMP_COMMUNITY"); envCommunity != "" {
		config.Community = envCommunity
	}

	return &Service{
		ScanInterval: interval,
		Config:       config,
	}
}

// SetSubnets allows dynamic subnet configuration
// [M01-FIX] Added method for runtime subnet configuration
func (s *Service) SetSubnets(subnets []string) error {
	var validSubnets []string
	for _, subnet := range subnets {
		if _, _, err := net.ParseCIDR(subnet); err != nil {
			return fmt.Errorf("invalid subnet: %s", subnet)
		}
		validSubnets = append(validSubnets, subnet)
	}
	s.Config.Subnets = validSubnets
	log.Info().Strs("subnets", validSubnets).Msg("Discovery subnets updated")
	return nil
}

func (s *Service) Start(ctx context.Context) error {
	log.Info().Strs("subnets", s.Config.Subnets).Msg("Device Discovery Service started")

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
	// [M01-FIX] Scan all configured subnets
	var allDiscovered []DiscoveredDevice

	for _, subnet := range s.Config.Subnets {
		log.Debug().Str("subnet", subnet).Msg("Starting network scan...")

		// Parse subnet
		_, ipnet, err := net.ParseCIDR(subnet)
		if err != nil {
			log.Error().Err(err).Str("subnet", subnet).Msg("Invalid subnet")
			continue
		}

		// Get all IPs in subnet
		for ip := ipnet.IP.Mask(ipnet.Mask); ipnet.Contains(ip); incrementIP(ip) {
			target := ip.String()

			// Skip network and broadcast addresses
			if target == ipnet.IP.String() {
				continue
			}

			// Try SNMP query
			device := s.probeSNMP(target)
			if device != nil {
				allDiscovered = append(allDiscovered, *device)
				log.Info().
					Str("ip", target).
					Str("name", device.SysName).
					Msg("Discovered device")
			}
		}
	}

	s.devices = allDiscovered
	log.Info().Int("count", len(allDiscovered)).Msg("Network scan completed")
}

func (s *Service) probeSNMP(ip string) *DiscoveredDevice {
	snmp := &g.GoSNMP{
		Target:    ip,
		Port:      161,
		Community: s.Config.Community,
		Version:   g.Version2c,
		Timeout:   s.Config.Timeout,
		Retries:   s.Config.Retries,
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
