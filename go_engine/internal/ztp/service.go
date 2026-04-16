package ztp

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"strings"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/config"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/queue"
)

// DHCP Message Types
const (
	DHCPDiscover = 1
	DHCPOffer    = 2
	DHCPRequest  = 3
	DHCPAck      = 5
)

// Options
const (
	OptionSubnetMask = 1
	OptionRouter     = 3
	OptionDNS        = 6
	OptionBootFile   = 67
	OptionTFTPServer = 66
	OptionEnd        = 255
)

type Service struct {
	cache     *cache.Client
	publisher *queue.Publisher
	config    *config.Config
	conn      *net.UDPConn
	running   bool
}

type ZtpProfile struct {
	Mac        string `json:"mac"`
	IP         string `json:"ip"`
	Vendor     string `json:"vendor"`
	TemplateID string `json:"template_id"`
}

func NewService(cache *cache.Client, publisher *queue.Publisher, cfg *config.Config) *Service {
	return &Service{
		cache:     cache,
		publisher: publisher,
		config:    cfg,
	}
}

func (s *Service) Start(ctx context.Context) error {
	addr, err := net.ResolveUDPAddr("udp4", ":67")
	if err != nil {
		return err
	}

	conn, err := net.ListenUDP("udp4", addr)
	if err != nil {
		return err
	}
	s.conn = conn
	s.running = true

	slog.Info("ZTP DHCP Service Started", "port", 67)

	go s.serve(ctx)

	return nil
}

func (s *Service) serve(ctx context.Context) {
	defer func() { _ = s.conn.Close() }()
	buf := make([]byte, 1500)

	for {
		select {
		case <-ctx.Done():
			return
		default:
			_ = s.conn.SetReadDeadline(time.Now().Add(1 * time.Second))
			n, remoteAddr, err := s.conn.ReadFromUDP(buf)
			if err != nil {
				if strings.Contains(err.Error(), "timeout") {
					continue
				}
				slog.Error("DHCP Read Error", "error", err)
				continue
			}

			// Handle packet
			// Pass context derived from background or current
			go s.handlePacket(context.Background(), buf[:n], remoteAddr)
		}
	}
}

func (s *Service) handlePacket(ctx context.Context, packet []byte, remoteAddr *net.UDPAddr) {
	// Basic DHCP parsing (Minimal implementation)
	if len(packet) < 240 {
		return // Too short
	}

	op := packet[0]
	if op != 1 {
		return // Not a BootRequest
	}

	xid := packet[4:8]
	macBytes := packet[28:34]
	macStr := fmt.Sprintf("%02x%02x%02x%02x%02x%02x", macBytes[0], macBytes[1], macBytes[2], macBytes[3], macBytes[4], macBytes[5])

	slog.Debug("DHCP Packet Received", "mac", macStr)

	// Check Redis for ZTP Profile
	var profile ZtpProfile
	if err := s.cache.GetCache(fmt.Sprintf("ztp:profile:%s", macStr), &profile); err != nil {
		// Unknown device, ignore
		return
	}

	// It's a target device! Send Offer/Ack
	msgType := getDHCPMessageType(packet)

	// [QF1003] Using switch for cleaner message type handling
	switch msgType {
	case DHCPDiscover:
		slog.Info("DHCP DISCOVER from ZTP Target", "mac", macStr, "vendor", profile.Vendor)
		s.sendReply(DHCPOffer, xid, macBytes, &profile, remoteAddr)
	case DHCPRequest:
		slog.Info("DHCP REQUEST from ZTP Target", "mac", macStr, "vendor", profile.Vendor)
		s.sendReply(DHCPAck, xid, macBytes, &profile, remoteAddr)

		// [INTEGRATION] Publish Boot Event to Backend
		// Create payload map
		payload := map[string]any{
			"event":     "ztp_boot",
			"mac":       macStr,
			"ip":        profile.IP,
			"vendor":    profile.Vendor,
			"timestamp": time.Now().Format(time.RFC3339),
		}

		// Fixed Publisher Call: Correct arguments
		if err := s.publisher.Publish(ctx, "go.ztp.boot_event", "ZTPBoot", payload, ""); err != nil {
			slog.Error("Failed to publish ZTP boot event", "error", err)
		} else {
			slog.Info("Published ZTP Boot Event", "mac", macStr)
		}
	}
}

func getDHCPMessageType(packet []byte) byte {
	if len(packet) < 240 {
		return 0
	}

	idx := 240
	for idx < len(packet) {
		opt := packet[idx]
		if opt == OptionEnd {
			break
		}
		if opt == 0 { // Pad
			idx++
			continue
		}

		if idx+1 >= len(packet) {
			break
		}
		length := int(packet[idx+1])

		if idx+2 >= len(packet) {
			break
		}

		if opt == 53 && length == 1 {
			return packet[idx+2]
		}
		idx += 2 + length
	}
	return 0
}

func (s *Service) sendReply(msgType byte, xid []byte, mac []byte, profile *ZtpProfile, _ *net.UDPAddr) {
	// [ZTP] Build and send DHCP reply packet
	// Note: remoteAddr is intentionally unused - we broadcast to 255.255.255.255:68
	// as per DHCP specification for clients that don't yet have an IP address
	resp := make([]byte, 300)
	resp[0] = 2 // BootReply
	resp[1] = 1 // Ethernet
	resp[2] = 6 // Hlen

	copy(resp[4:8], xid)

	ip := net.ParseIP(profile.IP)
	if ip != nil {
		copy(resp[16:20], ip.To4())
	}

	copy(resp[28:34], mac)
	copy(resp[236:240], []byte{0x63, 0x82, 0x53, 0x63})

	idx := 240

	resp[idx] = 53
	resp[idx+1] = 1
	resp[idx+2] = msgType
	idx += 3

	// [CONFIG] Subnet mask from environment or config
	resp[idx] = OptionSubnetMask
	resp[idx+1] = 4
	subnetMask := s.getSubnetMask()
	copy(resp[idx+2:], subnetMask)
	idx += 6

	// [CONFIG] Optional: Default router
	if s.config.ZTPDefaultRouter != "" {
		routerIP := net.ParseIP(s.config.ZTPDefaultRouter)
		if routerIP != nil {
			resp[idx] = OptionRouter
			resp[idx+1] = 4
			copy(resp[idx+2:], routerIP.To4())
			idx += 6
		}
	}

	// [CONFIG] Optional: DNS servers
	if s.config.ZTPDNSServers != "" {
		dnsServers := s.parseDNSServers(s.config.ZTPDNSServers)
		if len(dnsServers) > 0 {
			resp[idx] = OptionDNS
			resp[idx+1] = byte(len(dnsServers) * 4)
			for _, dns := range dnsServers {
				copy(resp[idx+2:], dns.To4())
				idx += 4
			}
			idx += 2
		}
	}

	// [CONFIG] TFTP Server and Boot File (vendor-specific)
	tftpServer := s.config.ZTPTFTPServer
	if tftpServer != "" {
		resp[idx] = OptionTFTPServer
		resp[idx+1] = byte(len(tftpServer))
		copy(resp[idx+2:], []byte(tftpServer))
		idx += 2 + len(tftpServer)
	}

	// Get vendor-specific boot file from config
	bootFile := s.getBootFileForVendor(profile.Vendor)
	if bootFile != "" {
		resp[idx] = OptionBootFile
		resp[idx+1] = byte(len(bootFile))
		copy(resp[idx+2:], []byte(bootFile))
		idx += 2 + len(bootFile)
	}

	resp[idx] = OptionEnd

	dstAddr := &net.UDPAddr{IP: net.IPv4bcast, Port: 68}
	_, _ = s.conn.WriteToUDP(resp[:idx+1], dstAddr)

	slog.Debug("ZTP DHCP Reply Sent",
		"type", msgType,
		"tftp", tftpServer,
		"bootfile", bootFile,
		"vendor", profile.Vendor,
	)
}

// getSubnetMask parses subnet mask from config
func (s *Service) getSubnetMask() []byte {
	if s.config.ZTPSubnetMask != "" {
		ip := net.ParseIP(s.config.ZTPSubnetMask)
		if ip != nil {
			return ip.To4()
		}
	}
	return []byte{255, 255, 255, 0} // Default /24
}

// getBootFileForVendor returns the boot file name for a specific vendor
func (s *Service) getBootFileForVendor(vendor string) string {
	vendor = strings.ToLower(vendor)

	// Check config map first
	if s.config.ZTPBootFile != nil {
		if bootFile, ok := s.config.ZTPBootFile[vendor]; ok {
			return bootFile
		}
		// Fallback to generic
		if bootFile, ok := s.config.ZTPBootFile["generic"]; ok {
			return bootFile
		}
	}

	return "boot.cfg" // Last resort default
}

// parseDNSServers splits DNS server string and parses IPs
func (s *Service) parseDNSServers(dnsStr string) []net.IP {
	var servers []net.IP
	for server := range strings.SplitSeq(dnsStr, ",") {
		server = strings.TrimSpace(server)
		ip := net.ParseIP(server)
		if ip != nil {
			servers = append(servers, ip)
		}
	}
	return servers
}
