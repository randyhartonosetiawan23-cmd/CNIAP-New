// Campus NMS Go Automation Engine
// --------------------------------------------------------------------------
// ARCHITECTURE ROLE: "THE MUSCLE" & "EXECUTOR"
//
// This engine acts as the low-latency execution arm.
// It performs heavy lifting (RADIUS, SNMP, Config Push) orchestrated by the Python Backend.
//
// Responsibilities:
//   - Config Deployment: SSH/Netconf/API based config push (Worker)
//   - CoA Operations: Mass RADIUS Change of Authorization (RFC 5176)
//   - SNMP Polling: High-frequency device metrics collection
//
// Integration:
//   - Receives jobs from RabbitMQ (published by TaskIQ/FastAPI)
//   - Reports results to Redis for FastAPI to query
//
// Security & Best Practices:
//   - Structured Logging (slog)
//   - Zero Trust Config (Env vars, Secrets)
//   - Graceful Shutdown
// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2025 Campus NMS Team                                                    ║
// ║  Secure SDLC • Zero Trust Architecture • Go Engine                           ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/coa"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/config"

	// "github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/deployer"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/discovery"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/queue"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/snmp"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/xdp"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/zabbix"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/ztp"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/utils/startup"
)

const (
	AppName    = "campus-nms-go-engine"
	AppVersion = "0.3.1"
)

// authMiddleware validates X-API-Key header
func authMiddleware(next http.HandlerFunc, secretKey string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// If key is not set, we skip validation (development mode)
		if secretKey == "" {
			next(w, r)
			return
		}

		apiKey := r.Header.Get("X-API-Key")
		// [SECURITY] Constant-time comparison to prevent timing attacks
		if subtle.ConstantTimeCompare([]byte(apiKey), []byte(secretKey)) != 1 {
			slog.Warn("Unauthorized access attempt", "ip", r.RemoteAddr)
			http.Error(w, "Forbidden", http.StatusForbidden)
			return
		}

		next(w, r)
	}
}

func main() {
	// Initialize structured logger
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	slog.Info("Starting Automation Engine", "app", AppName, "version", AppVersion)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Load configuration
	cfg := config.Load()

	// ==================================================================
	// STARTUP GATES: STRICT SERVICE VERIFICATION
	// ==================================================================
	// Block until infrastructure is ready using strict TCP probes.
	startup.WaitForTCP("RabbitMQ", "rabbitmq:5672", 5*time.Minute)
	startup.WaitForTCP("Redis", "redis:6379", 5*time.Minute)

	// ==================================================================
	// INITIALIZE QUEUE CONNECTION
	// ==================================================================
	conn := queue.NewConnection(cfg.RabbitMQURL)
	if err := conn.Connect(); err != nil {
		slog.Error("Failed to connect to RabbitMQ", "error", err)
		os.Exit(1)
	}
	defer conn.Close()

	// ==================================================================
	// INITIALIZE REDIS CLIENT
	// ==================================================================
	cacheClient, err := cache.NewClient(cfg.RedisURL)
	if err != nil {
		slog.Error("Failed to connect to Redis", "error", err)
		os.Exit(1)
	}
	defer cacheClient.Close()

	// ==================================================================
	// INITIALIZE PUBLISHER
	// ==================================================================
	publisher, err := queue.NewPublisher(conn)
	if err != nil {
		slog.Error("Failed to create publisher", "error", err)
		os.Exit(1)
	}
	defer publisher.Close()

	// ==================================================================
	// INITIALIZE CONSUMER WITH HANDLERS
	// ==================================================================
	consumer := queue.NewConsumer(conn)

	// CoA handler - RADIUS Change of Authorization (RFC 5176)
	coaHandler := coa.NewHandler(publisher, cacheClient)
	consumer.RegisterHandler("go.coa.requests", coaHandler.HandleDisconnect)
	consumer.RegisterHandler("go.coa.mass", coaHandler.HandleMassDisconnect)
	consumer.RegisterHandler("go.coa.generic", coaHandler.HandleCoAGeneric)

	// SNMP handler - Device polling
	snmpHandler := snmp.NewHandler(
		cfg.SNMPCommunity,
		time.Duration(cfg.SNMPTimeout)*time.Second,
		cfg.SNMPConcurrency,
	)
	consumer.RegisterHandler("go.snmp.requests", func(ctx context.Context, body []byte) error {
		result, err := snmpHandler.Handle(ctx, body)
		if err != nil {
			slog.Error("SNMP Handler error", "error", err)
			return err
		}
		// Store result in Redis
		return cacheClient.SetCache("snmp:result:latest", string(result), 5*time.Minute)
	})

	// Zabbix handler - Host synchronization
	zabbixCfg := &zabbix.Config{
		URL:      cfg.ZabbixURL,
		Username: cfg.ZabbixUser,
		Password: cfg.ZabbixPassword,
		Timeout:  time.Duration(cfg.ZabbixTimeout) * time.Second,
	}

	zabbixHandler, err := zabbix.NewHandler(zabbixCfg, publisher)
	if err != nil {
		slog.Warn("Zabbix handler init failed", "error", err)
	}

	consumer.RegisterHandler("go.zabbix.sync", func(ctx context.Context, body []byte) error {
		result, err := zabbixHandler.Handle(ctx, body)
		if err != nil {
			slog.Error("Zabbix Handler error", "error", err)
			return err
		}
		return cacheClient.SetCache("zabbix:result:latest", string(result), 5*time.Minute)
	})

	// [DEPRECATION] Deployer handler fully migrated to Python/Nornir.

	// Start consuming
	if err := consumer.Start(); err != nil {
		slog.Error("Failed to start consumer", "error", err)
		os.Exit(1)
	}
	defer consumer.Stop()

	// ==================================================================
	// START ZABBIX ALERT POLLING
	// ==================================================================
	if cfg.ZabbixURL != "" {
		go zabbixHandler.StartPolling(ctx)
		slog.Info("Zabbix alert polling started", "url", cfg.ZabbixURL)
	}

	// ==================================================================
	// START DEVICE DISCOVERY SERVICE
	// ==================================================================
	discoveryService := discovery.NewService(1 * time.Hour) // Default 1 hour scan
	go func() {
		if err := discoveryService.Start(ctx); err != nil {
			slog.Error("Discovery Service error", "error", err)
		}
	}()

	// ==================================================================
	// START ZTP SERVICE (DHCP Layer)
	// ==================================================================
	// ==================================================================
	// START ZTP SERVICE (DHCP Layer)
	// ==================================================================
	ztpService := ztp.NewService(cacheClient, publisher, cfg)
	go func() {
		// Note: Requires CAP_NET_BIND_SERVICE or root for port 67
		if err := ztpService.Start(ctx); err != nil {
			slog.Error("ZTP Service error", "error", err)
		}
	}()

	// ==================================================================
	// START XDP ACCELERATION (eBPF DDoS Protection)
	// ==================================================================
	// [BEST PRACTICE] Graceful fallback if XDP loading fails
	xdpService := xdp.NewXDPService(logger.WithGroup("xdp"))

	// Try to load only if configured or default to eth0
	// For production, this should come from config.
	if err := xdpService.Load("eth0"); err != nil {
		slog.Warn("XDP Acceleration could not be enabled (Running in Fallback Mode)", "error", err)
	} else {
		defer xdpService.Close()
	}

	// ============================================================================
	// XDP Handlers (Block/Unblock) - [SECURITY] Kernel-level packet filtering
	// Integration: Python (XDPBlockIPRequest) → Go (XDPService) → eBPF Kernel
	// ============================================================================
	consumer.RegisterHandler("go.xdp.block_ip", func(ctx context.Context, body []byte) error {
		// [OWASP A01:2021] Parse JSON request from Python XDPBlockIPRequest
		var req struct {
			IP              string  `json:"ip"`
			Reason          *string `json:"reason,omitempty"`
			DurationSeconds *int    `json:"duration_seconds,omitempty"`
		}
		if err := json.Unmarshal(body, &req); err != nil {
			slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
			return fmt.Errorf("invalid XDP block request: %w", err)
		}

		slog.Info("XDP: Block request received",
			"ip", req.IP,
			"reason", req.Reason,
			"ttl_seconds", req.DurationSeconds)

		return xdpService.BlockIP(ctx, req.IP)
	})

	consumer.RegisterHandler("go.xdp.unblock_ip", func(ctx context.Context, body []byte) error {
		// [OWASP A01:2021] Parse JSON request from Python XDPUnblockIPRequest
		var req struct {
			IP string `json:"ip"`
		}
		if err := json.Unmarshal(body, &req); err != nil {
			slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
			return fmt.Errorf("invalid XDP unblock request: %w", err)
		}

		slog.Info("XDP: Unblock request received", "ip", req.IP)
		return xdpService.UnblockIP(ctx, req.IP)
	})

	// ==================================================================
	// START HTTP HEALTH SERVER
	// ==================================================================
	go func() {
		healthHandler := func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			w.Write([]byte(`{"status":"running","service":"campus-nms-go-engine"}`))
		}

		// Apply Middleware
		http.HandleFunc("/health", authMiddleware(healthHandler, cfg.InternalAPIKey))

		slog.Info("Starting HTTP Health Server", "port", "8091")
		if err := http.ListenAndServe(":8091", nil); err != nil {
			slog.Error("HTTP Server failed", "error", err)
		}
	}()

	slog.Info("Engine Ready", "status", "waiting_for_jobs")

	// ==================================================================
	// GRACEFUL SHUTDOWN
	// ==================================================================
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	select {
	case sig := <-sigChan:
		slog.Info("Received signal", "signal", sig)
		cancel()
	case <-ctx.Done():
		slog.Info("Context cancelled")
	}

	// Wait a bit for cleanup if needed
	time.Sleep(1 * time.Second)
	slog.Info("Shutdown complete")
	fmt.Println("Goodbye!")
}
