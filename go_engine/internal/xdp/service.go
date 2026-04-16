// Package xdp provides kernel-level packet filtering using eBPF/XDP.
//
// Architecture Role:
// - Implements Zero Trust network security at kernel level
// - Manages IP blacklists (IPv4 and IPv6) via eBPF maps
// - Provides real-time packet filtering without user-space overhead
//
// Security (OWASP A01:2021):
// - Kernel-level enforcement prevents application bypass
// - Sub-millisecond blocking of malicious traffic
// - Integration with AI threat detection for automated response
//
// Requirements:
// - Linux kernel 5.x+ with XDP support
// - CAP_BPF capability for eBPF operations
package xdp

//go:generate clang -target bpf -Wall -O2 -c filter.c -o filter.o

import (
	"bytes"
	"context"
	_ "embed"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"sync"
	"time"

	"github.com/cilium/ebpf"
	"github.com/cilium/ebpf/link"
	"github.com/cilium/ebpf/rlimit"
)

//go:embed filter.o
var bpfBytecode []byte

// ErrXDPDisabled is returned when XDP acceleration is not available.
// This is a permanent condition in Docker/non-kernel environments.
// Callers should treat this as a non-retryable error.
var ErrXDPDisabled = errors.New("XDP disabled")

// Publisher interface for reporting metrics to Zabbix/FastAPI.
type Publisher interface {
	Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error
}

// XDPService manages the eBPF packet filter.
// Supports both IPv4 and IPv6 address blocking.
type XDPService struct {
	logger    *slog.Logger
	publisher Publisher
	enabled   bool
	objs      *bpfObjects
	link      link.Link
	mu        sync.RWMutex
}

// bpfObjects matches the C structure for eBPF map access.
// Contains separate blacklists for IPv4 and IPv6 addresses.
type bpfObjects struct {
	Blacklist  *ebpf.Map     `ebpf:"blacklist"`  // IPv4 blacklist map
	Blacklist6 *ebpf.Map     `ebpf:"blacklist6"` // IPv6 blacklist map
	Metrics    *ebpf.Map     `ebpf:"metrics"`
	XdpProg    *ebpf.Program `ebpf:"xdp_prog"`
}

func (specs *bpfObjects) Close() error {
	_ = specs.Blacklist.Close()
	if specs.Blacklist6 != nil {
		_ = specs.Blacklist6.Close()
	}
	_ = specs.Metrics.Close()
	_ = specs.XdpProg.Close()
	return nil
}

// NewXDPService creates the service.
func NewXDPService(logger *slog.Logger, publisher Publisher) *XDPService {
	return &XDPService{
		logger:    logger,
		publisher: publisher,
	}
}

// Load attempts to load the XDP program from a pre-compiled object file.
// If interfaceName is empty, it only loads the program without attaching (for verification).
func (s *XDPService) Load(interfaceName string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	// 1. Remove limit on memory locked (required for BPF)
	if err := rlimit.RemoveMemlock(); err != nil {
		s.logger.Warn("Failed to remove memlock limit. XDP loading might fail.", "error", err)
	}

	// 2. Load Collection from embedded bytecode
	if len(bpfBytecode) == 0 {
		s.logger.Warn("eBPF: No embedded bytecode found. XDP Acceleration DISABLED.")
		s.enabled = false
		return nil
	}

	spec, err := ebpf.LoadCollectionSpecFromReader(bytes.NewReader(bpfBytecode))
	if err != nil {
		s.logger.Error("eBPF: Failed to parse embedded bytecode", "error", err)
		s.enabled = false
		return nil
	}

	// 4. Instantiate Objects
	var objs bpfObjects
	if err := spec.LoadAndAssign(&objs, nil); err != nil {
		s.logger.Error("eBPF: Failed to load objects into kernel", "error", err)
		return err
	}
	s.objs = &objs

	// 5. Attach to Interface (if specified)
	if interfaceName != "" {
		iface, err := net.InterfaceByName(interfaceName)
		if err != nil {
			s.logger.Error("eBPF: Interface not found", "iface", interfaceName, "error", err)
			return err
		}

		// Attach XDP
		// Try XDPGeneric first for compatibility in containers/WSL
		l, err := link.AttachXDP(link.XDPOptions{
			Program:   objs.XdpProg,
			Interface: iface.Index,
			Flags:     link.XDPGenericMode,
		})
		if err != nil {
			// Try Driver mode
			l, err = link.AttachXDP(link.XDPOptions{
				Program:   objs.XdpProg,
				Interface: iface.Index,
				Flags:     link.XDPDriverMode,
			})
			if err != nil {
				s.logger.Error("eBPF: Failed to attach XDP to interface", "error", err)
				_ = objs.Close()
				return err
			}
		}
		s.link = l
		s.logger.Info("eBPF: XDP Attached Successfully!",
			"interface", interfaceName,
			"mode", "Generic/Driver")
	}

	s.enabled = true
	s.logger.Info("eBPF: Acceleration Enabled.")

	// Start metrics logger
	go s.logMetrics()

	return nil
}

func (s *XDPService) logMetrics() {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()

	for range ticker.C {
		s.mu.RLock()
		if !s.enabled || s.objs == nil {
			s.mu.RUnlock()
			continue
		}

		var passCount, dropCount uint64
		var keyPass uint32 = 0
		var keyDrop uint32 = 1

		_ = s.objs.Metrics.Lookup(&keyPass, &passCount)
		_ = s.objs.Metrics.Lookup(&keyDrop, &dropCount)

		s.logger.Info("eBPF: Traffic Metrics",
			"passed", passCount,
			"dropped", dropCount)

		// [OBSERVABILITY] Push metrics to Zabbix/Dashboard via RabbitMQ
		if s.publisher != nil {
			payload := map[string]any{
				"passed":    passCount,
				"dropped":   dropCount,
				"timestamp": time.Now().UTC().Format(time.RFC3339),
			}
			// Use context.Background as this is a background routine
			if err := s.publisher.Publish(context.Background(), "go.xdp.metrics", "XDPMetrics", payload, ""); err != nil {
				s.logger.Error("eBPF: Failed to publish metrics", "error", err)
			}
		}

		s.mu.RUnlock()
	}
}

// BlockIPRequest represents a request to block an IP.
type BlockIPRequest struct {
	IP              string `json:"ip"`
	Reason          string `json:"reason,omitempty"`
	DurationSeconds int    `json:"duration_seconds,omitempty"` // Seconds
}

// BlockIP adds an IP to the blacklist map.
// [H03-FIX] Now supports both IPv4 and IPv6 addresses.
// [FIX-GAP] Now accepts BlockIPRequest with reason/duration metadata.
func (s *XDPService) BlockIP(ctx context.Context, req BlockIPRequest) error {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if !s.enabled || s.objs == nil {
		return ErrXDPDisabled
	}

	ip := net.ParseIP(req.IP)
	if ip == nil {
		return fmt.Errorf("invalid IP")
	}

	// [H03-FIX] Handle IPv6 addresses
	if ipv4 := ip.To4(); ipv4 != nil {
		// IPv4 handling (original logic)
		key := uint32(ipv4[0]) | uint32(ipv4[1])<<8 | uint32(ipv4[2])<<16 | uint32(ipv4[3])<<24
		val := uint64(0)

		if err := s.objs.Blacklist.Put(&key, &val); err != nil {
			s.logger.Error("eBPF: IPv4 Map Put failed", "error", err)
			return err
		}
		s.logger.Info("eBPF: Blocked IPv4",
			"ip", req.IP,
			"reason", req.Reason,
			"duration", req.DurationSeconds)
	} else {
		// [H03-FIX] IPv6 handling
		if s.objs.Blacklist6 == nil {
			s.logger.Warn("eBPF: IPv6 blacklist map not loaded", "ip", req.IP)
			return fmt.Errorf("IPv6 blacklist not available")
		}

		ipv6 := ip.To16()
		if ipv6 == nil {
			return fmt.Errorf("invalid IPv6 address")
		}

		// IPv6 key is 16 bytes (128 bits)
		var key [16]byte
		copy(key[:], ipv6)
		val := uint64(0)

		if err := s.objs.Blacklist6.Put(&key, &val); err != nil {
			s.logger.Error("eBPF: IPv6 Map Put failed", "error", err)
			return err
		}
		s.logger.Info("eBPF: Blocked IPv6",
			"ip", req.IP,
			"reason", req.Reason,
			"duration", req.DurationSeconds)
	}

	return nil
}

// UnblockIP removes an IP from the blacklist map.
// [H03-FIX] Now supports both IPv4 and IPv6 addresses.
func (s *XDPService) UnblockIP(ctx context.Context, req BlockIPRequest) error {
	s.mu.RLock()
	defer s.mu.RUnlock()

	if !s.enabled || s.objs == nil {
		return ErrXDPDisabled
	}

	ip := net.ParseIP(req.IP)
	if ip == nil {
		return fmt.Errorf("invalid IP")
	}

	// [H03-FIX] Handle IPv6 addresses
	if ipv4 := ip.To4(); ipv4 != nil {
		// IPv4 handling (original logic)
		key := uint32(ipv4[0]) | uint32(ipv4[1])<<8 | uint32(ipv4[2])<<16 | uint32(ipv4[3])<<24

		if err := s.objs.Blacklist.Delete(&key); err != nil {
			s.logger.Error("eBPF: IPv4 Map Delete failed", "error", err)
			return err
		}
		s.logger.Info("eBPF: Unblocked IPv4", "ip", req.IP)
	} else {
		// [H03-FIX] IPv6 handling
		if s.objs.Blacklist6 == nil {
			s.logger.Warn("eBPF: IPv6 blacklist map not loaded", "ip", req.IP)
			return fmt.Errorf("IPv6 blacklist not available")
		}

		ipv6 := ip.To16()
		if ipv6 == nil {
			return fmt.Errorf("invalid IPv6 address")
		}

		var key [16]byte
		copy(key[:], ipv6)

		if err := s.objs.Blacklist6.Delete(&key); err != nil {
			s.logger.Error("eBPF: IPv6 Map Delete failed", "error", err)
			return err
		}
		s.logger.Info("eBPF: Unblocked IPv6", "ip", req.IP)
	}

	return nil
}

// Close cleans up handles.
func (s *XDPService) Close() {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.link != nil {
		_ = s.link.Close()
	}
	if s.objs != nil {
		_ = s.objs.Close()
	}
}
