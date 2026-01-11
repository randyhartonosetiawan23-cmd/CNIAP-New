package ztp

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"strings"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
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
	conn      *net.UDPConn
	running   bool
}

type ZtpProfile struct {
	Mac        string `json:"mac"`
	IP         string `json:"ip"`
	Vendor     string `json:"vendor"`
	TemplateID string `json:"template_id"`
}

func NewService(cache *cache.Client, publisher *queue.Publisher) *Service {
	return &Service{
		cache:     cache,
		publisher: publisher,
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
	defer s.conn.Close()
	buf := make([]byte, 1500)

	for {
		select {
		case <-ctx.Done():
			return
		default:
			s.conn.SetReadDeadline(time.Now().Add(1 * time.Second))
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

	if msgType == DHCPDiscover {
		slog.Info("DHCP DISCOVER from ZTP Target", "mac", macStr, "vendor", profile.Vendor)
		s.sendReply(DHCPOffer, xid, macBytes, &profile, remoteAddr)
	} else if msgType == DHCPRequest {
		slog.Info("DHCP REQUEST from ZTP Target", "mac", macStr, "vendor", profile.Vendor)
		s.sendReply(DHCPAck, xid, macBytes, &profile, remoteAddr)
		
		// [INTEGRATION] Publish Boot Event to Backend
		// Create payload map
		payload := map[string]interface{}{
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
		
		if idx+1 >= len(packet) { break }
		length := int(packet[idx+1])
		
		if idx+2 >= len(packet) { break }
		
		if opt == 53 && length == 1 {
			return packet[idx+2]
		}
		idx += 2 + length
	}
	return 0
}

func (s *Service) sendReply(msgType byte, xid []byte, mac []byte, profile *ZtpProfile, remoteAddr *net.UDPAddr) {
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
	
	resp[idx] = OptionSubnetMask
	resp[idx+1] = 4
	copy(resp[idx+2:], []byte{255, 255, 255, 0})
	idx += 6

	if profile.Vendor == "netgear" {
		tftpServer := "192.168.1.100" // Example
		resp[idx] = OptionTFTPServer
		resp[idx+1] = byte(len(tftpServer))
		copy(resp[idx+2:], []byte(tftpServer))
		idx += 2 + len(tftpServer)

		bootFile := "config.cfg"
		resp[idx] = OptionBootFile
		resp[idx+1] = byte(len(bootFile))
		copy(resp[idx+2:], []byte(bootFile))
		idx += 2 + len(bootFile)
	}
	
	resp[idx] = OptionEnd
	
	dstAddr := &net.UDPAddr{IP: net.IPv4bcast, Port: 68}
	s.conn.WriteToUDP(resp[:idx+1], dstAddr)
}
