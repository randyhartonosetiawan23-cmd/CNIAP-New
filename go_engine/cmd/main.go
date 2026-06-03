// CNIAP Go Automation Engine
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
//   - RADIUS Accounting (Real-time): Session state management for Dynamic Bandwidth (Redis-backed)
//
// Non-Responsibilities:
//   - Historical Telemetry Persistence (delegated to Rust Engine / TimescaleDB)
//   - Flow Analytics (delegated to Rust Engine)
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
// ║  (c) 2026 CNIAP Enterprise Team                                             ║
// ║  Secure SDLC • Zero Trust Architecture • Go Engine                           ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/accounting"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/cache"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/coa"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/config"

	// "github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/deployer"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/queue"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/sentinel"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/topology"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/utils/startup"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/xdp"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/zabbix"
	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/ztp"
)

const (
	AppName    = "campus-nms-go-engine"
	AppVersion = "0.9.0"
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
	rabbitHost := os.Getenv("RABBITMQ_HOST")
	if rabbitHost == "" {
		rabbitHost = "rabbitmq"
	}
	rabbitPort := os.Getenv("RABBITMQ_PORT")
	if rabbitPort == "" {
		rabbitPort = "5671" // Default to TLS port in 2026
	}

	startup.WaitForTCP("RabbitMQ", fmt.Sprintf("%s:%s", rabbitHost, rabbitPort), 5*time.Minute)
	// Redis readiness is validated by cache.NewClient using TLS PING.

	// ==================================================================
	// INITIALIZE QUEUE CONNECTION
	// ==================================================================
	conn := queue.NewConnection(cfg.RabbitMQURL)
	if err := conn.Connect(); err != nil {
		slog.Error("Failed to connect to RabbitMQ", "error", err)
		os.Exit(1)
	}
	defer func() { _ = conn.Close() }()

	// ==================================================================
	// INITIALIZE REDIS CLIENT
	// ==================================================================
	cacheClient, err := cache.NewClient(cfg.RedisURL)
	if err != nil {
		slog.Error("Failed to connect to Redis", "error", err)
		os.Exit(1)
	}
	defer func() { _ = cacheClient.Close() }()

	// ==================================================================
	// INITIALIZE PUBLISHERS
	// ==================================================================
	// 1. RabbitMQ (Control Plane)
	publisher, err := queue.NewPublisher(conn)
	if err != nil {
		slog.Error("Failed to create RabbitMQ publisher", "error", err)
		os.Exit(1)
	}
	defer func() { _ = publisher.Close() }()

	// 2. NATS (High-Performance Telemetry/Security Data Plane)
	natsPublisher, err := queue.NewNatsPublisher(cfg.NATSURL, cfg.NATSToken)
	if err != nil {
		slog.Error("Failed to create NATS publisher", "error", err)
		// We don't exit here to maintain CoA/SSH capability if NATS is down
		slog.Warn("Continuing without NATS integration - Security metrics will be degraded")
	} else {
		defer natsPublisher.Close()
	}

	// ==================================================================
	// INITIALIZE CONSUMER WITH HANDLERS
	// ==================================================================
	consumer := queue.NewConsumer(conn)

	// CoA handler - RADIUS Change of Authorization (RFC 5176)
	coaHandler := coa.NewHandler(publisher, cacheClient)
	consumer.RegisterHandler("go.coa.requests", coaHandler.HandleDisconnect)
	consumer.RegisterHandler("go.pod.requests", coaHandler.HandlePacketOfDisconnect)
	consumer.RegisterHandler("go.coa.mass", coaHandler.HandleMassDisconnect)
	consumer.RegisterHandler("go.coa.generic", coaHandler.HandleCoAGeneric)

	// Zabbix handler - Host synchronization
	zabbixCfg := &zabbix.Config{
		URL:      cfg.ZabbixURL,
		Username: cfg.ZabbixUser,
		Password: cfg.ZabbixPassword,
		Timeout:  time.Duration(cfg.ZabbixTimeout) * time.Second,
		HostName: cfg.ZabbixHostName,
	}

	zabbixHandler, err := zabbix.NewHandler(zabbixCfg, publisher, cacheClient)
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

	// [AUDIT-FIX] Close the XDP metrics loop - forward to Zabbix
	consumer.RegisterHandler("go.xdp.metrics", zabbixHandler.HandleMetrics)

	// [DEPRECATION] Deployer handler fully migrated to Python/Nornir.

	// ==================================================================
	// START ZABBIX ALERT POLLING
	// ==================================================================
	if cfg.ZabbixURL != "" {
		go zabbixHandler.StartAlertPolling(ctx)
		// [2026-05-16] SNMP metric polling migrated to Rust Engine (Supreme Telemetry Core)
		// go zabbixHandler.StartMetricPolling(ctx)
		slog.Info("Zabbix alert observability pipeline started (Metrics handled by Rust)", "url", cfg.ZabbixURL)
	}

	// ==================================================================
	// START TOPOLOGY DISCOVERY (LLDP Crawler)
	// ==================================================================
	topoPublisher := &topologyPublisherWrapper{
		rabbit: publisher,
		nats:   natsPublisher,
	}
	topoHandler := topology.NewHandler(cfg.SNMPCommunity, cfg.SNMPVersion, topoPublisher)
	consumer.RegisterHandler("go.topology.crawl", topoHandler.Handle)

	// ==================================================================
	// [MIGRATED] DEVICE DISCOVERY SERVICE
	// ==================================================================
	// [2026-05-16] SNMP-based discovery migrated to Rust Engine.
	/*
		discoveryService := discovery.NewService(1 * time.Hour) // Default 1 hour scan
		discoveryService.SetPublisher(publisher)
		go func() {
			if err := discoveryService.Start(ctx); err != nil {
				slog.Error("Discovery Service error", "error", err)
			}
		}()
	*/

	// ==================================================================
	// START ZTP SERVICE (DHCP Layer)
	// ==================================================================
	// ==================================================================
	// START RADIUS ACCOUNTING RECEIVER (UDP 1813)
	// ==================================================================
	acctHandler := accounting.NewHandler(publisher, cacheClient)
	// Background loop to refresh secrets from Redis (nas:secret:*)
	go acctHandler.StartSecretRefresh(ctx, 5*time.Minute)

	acctReceiver := accounting.NewReceiver(accounting.ReceiverConfig{
		Port:           1813,
		SecretProvider: acctHandler.GetSecret,
		// [2026-06-04] Codex
		// CHANGE  : Use file-backed RADIUS secret from the loaded config instead of reading the env literal directly.
		// REASON  : The runtime now mounts secrets via *_FILE and the previous direct env lookup bypassed that path, causing auth drift after restart.
		// IMPACT  : RADIUS accounting receiver consistency; keeps the fallback aligned with the same secret source used by config.Load().
		// REF     : CNIAP-DEV-STABILIZATION
		DefaultSecret:  cfg.RADIUSSecret,
		RecordHandler:  acctHandler.HandleRecord,
		RateLimit:      100, // Packets per second per NAS
		Workers:        8,
	})

	go func() {
		if err := acctReceiver.Start(ctx); err != nil {
			slog.Error("RADIUS Accounting Receiver error", "error", err)
		}
	}()
	defer acctReceiver.Stop()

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
	// [2026-05-16] Use NATS for high-performance security metrics
	var xdpPublisher xdp.Publisher = publisher
	if natsPublisher != nil {
		xdpPublisher = natsPublisher
	}
	xdpService := xdp.NewXDPService(logger.WithGroup("xdp"), xdpPublisher)

	if cfg.XDPEnabled {
		// Try to load only if configured or default to eth0
		if err := xdpService.Load(cfg.XDPInterface); err != nil {
			slog.Warn("XDP Acceleration could not be enabled (Running in Fallback Mode)", "error", err)
		} else {
			defer xdpService.Close()
		}
	} else {
		slog.Info("XDP Acceleration disabled by configuration")
	}

	// ==================================================================
	// START NETWORK SENTINEL (Proactive Security)
	// ==================================================================
	// [2026-05-16] Go Engine evolution into "Network Sentinel"
	if natsPublisher != nil {
		networkSentinel := sentinel.NewSentinel(logger.WithGroup("sentinel"), natsPublisher, cfg.XDPInterface)
		go func() {
			// Authorized DHCP servers (can be expanded to pull from config/DB)
			authorized := []string{"192.168.1.1", "10.0.0.1"}
			if err := networkSentinel.StartDhcpGuard(ctx, authorized); err != nil {
				slog.Error("Network Sentinel: DHCP Guard failed", "error", err)
			}
		}()
		slog.Info("Network Sentinel: Proactive security guards active", "interface", cfg.XDPInterface)
	}

	// ============================================================================
	// XDP Handlers (Block/Unblock) - [SECURITY] Kernel-level packet filtering
	// Integration: Python (XDPBlockIPRequest) → Go (XDPService) → eBPF Kernel
	// ============================================================================
	consumer.RegisterHandler("go.xdp.block_ip", func(ctx context.Context, body []byte) error {
		// [OWASP A01:2021] Parse JSON request from Python XDPBlockIPRequest
		var req xdp.BlockIPRequest
		if err := json.Unmarshal(body, &req); err != nil {
			slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
			return fmt.Errorf("invalid XDP block request: %w", err)
		}

		slog.Info("XDP: Block request received",
			"ip", req.IP,
			"reason", req.Reason,
			"ttl_seconds", req.DurationSeconds)

		err := xdpService.BlockIP(ctx, req)
		if errors.Is(err, xdp.ErrXDPDisabled) {
			// [FIX] Permanent failure — ACK message, don't requeue.
			// XDP is unavailable (Docker/non-kernel env). Requeuing is pointless.
			slog.Debug("XDP: Block request skipped (XDP disabled)", "ip", req.IP)
			return nil
		}
		return err
	})

	consumer.RegisterHandler("go.xdp.unblock_ip", func(ctx context.Context, body []byte) error {
		// [OWASP A01:2021] Parse JSON request from Python XDPUnblockIPRequest
		var req xdp.BlockIPRequest
		if err := json.Unmarshal(body, &req); err != nil {
			slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
			return fmt.Errorf("invalid XDP unblock request: %w", err)
		}

		slog.Info("XDP: Unblock request received", "ip", req.IP)
		err := xdpService.UnblockIP(ctx, req)
		if errors.Is(err, xdp.ErrXDPDisabled) {
			slog.Debug("XDP: Unblock request skipped (XDP disabled)", "ip", req.IP)
			return nil
		}
		return err
	})

	// ==================================================================
	// START HTTP HEALTH SERVER
	// ==================================================================
	go func() {
		healthHandler := func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"status":"running","service":"campus-nms-go-engine"}`))
		}

		// Unauthenticated liveness probe — safe for orchestrators / upstream checks.
		// Returns 200 with minimal payload; no sensitive data exposed.
		pingHandler := func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"ok":true}`))
		}
		http.HandleFunc("/ping", pingHandler)

		// Apply Middleware — authenticated full health detail.
		http.HandleFunc("/health", authMiddleware(healthHandler, cfg.InternalAPIKey))

		slog.Info("Starting HTTP Health Server", "port", "8091")
		if err := http.ListenAndServe(":8091", nil); err != nil {
			slog.Error("HTTP Server failed", "error", err)
		}
	}()

	// [2026-05-18] engineer@sistem.id
	// CHANGE  : Added thread-safe consumer auto-reconnection callback on RabbitMQ reconnect
	// REASON  : RabbitMQ reconnection drops all channels and background consumer goroutines.
	//           Re-subscribing ensures immediate message consumption after connection recovery.
	// IMPACT  : All AMQP consumer endpoints (CoA, XDP, Topology, Zabbix sync)
	// REF     : none
	var consumerMu sync.Mutex
	activeConsumer := consumer

	conn.SetCallbacks(func() {
		consumerMu.Lock()
		defer consumerMu.Unlock()

		slog.Info("RabbitMQ Reconnected - Re-initializing Consumers...")

		// Stop current active consumer (graceful cleanup of any remaining state)
		if activeConsumer != nil {
			activeConsumer.Stop()
		}

		// Re-create consumer and register all handlers
		newConsumer := queue.NewConsumer(conn)

		// 1. CoA Handlers
		newConsumer.RegisterHandler("go.coa.requests", coaHandler.HandleDisconnect)
		newConsumer.RegisterHandler("go.pod.requests", coaHandler.HandlePacketOfDisconnect)
		newConsumer.RegisterHandler("go.coa.mass", coaHandler.HandleMassDisconnect)
		newConsumer.RegisterHandler("go.coa.generic", coaHandler.HandleCoAGeneric)

		// 2. Zabbix Handlers
		newConsumer.RegisterHandler("go.zabbix.sync", func(ctx context.Context, body []byte) error {
			result, err := zabbixHandler.Handle(ctx, body)
			if err != nil {
				slog.Error("Zabbix Handler error", "error", err)
				return err
			}
			return cacheClient.SetCache("zabbix:result:latest", string(result), 5*time.Minute)
		})
		newConsumer.RegisterHandler("go.xdp.metrics", zabbixHandler.HandleMetrics)

		// 3. Topology Handler
		newConsumer.RegisterHandler("go.topology.crawl", topoHandler.Handle)

		// 4. XDP Handlers
		newConsumer.RegisterHandler("go.xdp.block_ip", func(ctx context.Context, body []byte) error {
			var req xdp.BlockIPRequest
			if err := json.Unmarshal(body, &req); err != nil {
				slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
				return fmt.Errorf("invalid XDP block request: %w", err)
			}
			err := xdpService.BlockIP(ctx, req)
			if errors.Is(err, xdp.ErrXDPDisabled) {
				return nil
			}
			return err
		})
		newConsumer.RegisterHandler("go.xdp.unblock_ip", func(ctx context.Context, body []byte) error {
			var req xdp.BlockIPRequest
			if err := json.Unmarshal(body, &req); err != nil {
				slog.Error("XDP: Invalid JSON payload", "error", err, "body", string(body))
				return fmt.Errorf("invalid XDP unblock request: %w", err)
			}
			err := xdpService.UnblockIP(ctx, req)
			if errors.Is(err, xdp.ErrXDPDisabled) {
				return nil
			}
			return err
		})

		// Start consuming
		if err := newConsumer.Start(); err != nil {
			slog.Error("Failed to restart consumer after reconnect", "error", err)
		} else {
			activeConsumer = newConsumer
			slog.Info("Consumers successfully restarted after reconnect")
		}
	}, func() {
		slog.Warn("RabbitMQ connection lost - Consumers will stand by for auto-recovery")
	})

	// Start consuming AMQP messages after all handlers are registered
	if err := consumer.Start(); err != nil {
		slog.Error("Failed to start consumer", "error", err)
		os.Exit(1)
	}
	defer func() {
		consumerMu.Lock()
		defer consumerMu.Unlock()
		if activeConsumer != nil {
			activeConsumer.Stop()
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
	slog.Info("Shutdown complete", "message", "Goodbye!")
}

// topologyPublisherWrapper implements topology.Publisher
type topologyPublisherWrapper struct {
	rabbit *queue.Publisher
	nats   *queue.NatsPublisher
}

func (w *topologyPublisherWrapper) Publish(ctx context.Context, queue string, messageType string, payload any, correlationID string) error {
	return w.rabbit.Publish(ctx, queue, messageType, payload, correlationID)
}

func (w *topologyPublisherWrapper) PublishNats(subject string, data any) error {
	if w.nats != nil {
		return w.nats.Publish(context.Background(), subject, "TopologyUpdate", data, "")
	}
	return nil
}
