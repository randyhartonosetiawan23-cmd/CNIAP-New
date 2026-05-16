// Package sentinel provides proactive network security monitoring.
//
// Responsibilities:
// - Rogue DHCP Server detection (Passive listening for DHCP Offer/ACK)
// - ARP Spoofing detection (Static mapping validation)
// - Network baseline anomaly reporting
package sentinel

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"time"

	"golang.org/x/net/ipv4"
)

// Publisher interface for reporting threats to NATS/Dashboard
type Publisher interface {
	Publish(ctx context.Context, subject string, messageType string, payload any, correlationID string) error
}

// Sentinel handles proactive threat detection
type Sentinel struct {
	logger    *slog.Logger
	publisher Publisher
	iface     string
}

// NewSentinel creates a new sentinel service
func NewSentinel(logger *slog.Logger, publisher Publisher, iface string) *Sentinel {
	return &Sentinel{
		logger:    logger,
		publisher: publisher,
		iface:     iface,
	}
}

// StartDhcpGuard listens for rogue DHCP servers on the local segment.
// It specifically looks for DHCP OFFER and ACK packets from unauthorized sources.
func (s *Sentinel) StartDhcpGuard(ctx context.Context, authorizedServers []string) error {
	s.logger.Info("Sentinel: DHCP Guard starting", "interface", s.iface, "authorized", authorizedServers)

	// We need to listen on all interfaces or specific one on port 68 (DHCP Client)
	// to see responses from servers (which come from port 67 to 68)
	addr, err := net.ResolveUDPAddr("udp4", "0.0.0.0:68")
	if err != nil {
		return fmt.Errorf("failed to resolve UDP addr: %w", err)
	}

	conn, err := net.ListenUDP("udp4", addr)
	if err != nil {
		return fmt.Errorf("failed to listen on DHCP port: %w", err)
	}
	defer conn.Close()

	pc := ipv4.NewPacketConn(conn)

	// Set up authorized map for fast lookup
	authMap := make(map[string]bool)
	for _, ip := range authorizedServers {
		authMap[ip] = true
	}

	buf := make([]byte, 1500)
	for {
		select {
		case <-ctx.Done():
			return nil
		default:
			n, _, src, err := conn.ReadFrom(buf)
			if err != nil {
				s.logger.Error("Sentinel: DHCP read error", "error", err)
				continue
			}

			srcIP := src.(*net.UDPAddr).IP.String()
			
			// If source is not in authorized list, it might be a rogue DHCP server
			if !authMap[srcIP] {
				// Parse minimal DHCP info to confirm it's a server response (OFFER/ACK)
				// DHCP OpCode: 2 (Boot Reply)
				if n > 0 && buf[0] == 2 {
					s.logger.Warn("Sentinel: Rogue DHCP Server detected!", "ip", srcIP)
					
					// Report to NATS
					payload := map[string]any{
						"type":      "ROGUE_DHCP",
						"source_ip": srcIP,
						"interface": s.iface,
						"timestamp": time.Now().UTC().Format(time.RFC3339),
						"severity":  "CRITICAL",
					}
					
					if err := s.publisher.Publish(ctx, "telemetry.sentinel.threat", "SecurityThreat", payload, ""); err != nil {
						s.logger.Error("Sentinel: Failed to publish threat", "error", err)
					}
				}
			}
		}
	}
}
