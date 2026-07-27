// Package config provides configuration management for Go Engine
//
// Loads config from environment variables (12-factor app)
package config

import (
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strconv"
	"strings"
)

// Config holds all configuration for the Go Engine
type Config struct {
	// RabbitMQ settings
	RabbitMQURL   string
	RabbitMQQueue string

	// Redis settings for result reporting
	RedisURL string
	RedisDB  int // Should be same as TaskIQ result backend (DB=1)

	// NATS settings for high-performance telemetry/security
	NATSURL   string
	NATSToken string

	// SSH/Netconf settings
	SSHTimeout     int
	SSHMaxRetries  int
	SSHConcurrency int

	// SNMP settings
	SNMPCommunity       string
	SNMPVersion         string
	SNMPTimeout         int
	SNMPConcurrency     int
	SNMPPollingInterval int

	// SNMPv3 Settings
	SNMPv3ContextName  string
	SNMPv3SecurityName string
	SNMPv3AuthProtocol string // MD5, SHA
	SNMPv3AuthPassword string
	SNMPv3PrivProtocol string // DES, AES
	SNMPv3PrivPassword string

	// RADIUS settings
	RADIUSSecret string // Default shared secret for RADIUS accounting

	// Zabbix settings
	ZabbixURL      string
	ZabbixUser     string
	ZabbixPassword string
	ZabbixToken    string // Alternative to User/Pass (Zero Trust)
	ZabbixTimeout  int
	ZabbixHostName string // Host name in Zabbix for the Go Automation Engine

	// ZTP (Zero Touch Provisioning) settings
	ZTPEnabled       bool
	ZTPTFTPServer    string
	ZTPSubnetMask    string
	ZTPDefaultRouter string
	ZTPDNSServers    string
	ZTPBootFile      map[string]string // Vendor-specific boot files

	// XDP (eBPF) Settings
	// [FIX] Allow disabling XDP for environments without BTF/Kernel support
	XDPEnabled   bool
	XDPInterface string

	// NAS Monitor settings
	NasMonitorEnabled  bool
	NasMonitorInterval int  // seconds
	NasMonitorTimeout  int  // seconds

	// Logging
	LogLevel string

	// Security
	InternalAPIKey string
}

// Load reads configuration from environment variables
func Load() *Config {
	return &Config{
		// RabbitMQ - construct URL with proper encoding
		RabbitMQURL:   buildRabbitMQURL(),
		RabbitMQQueue: getEnv("RABBITMQ_GO_QUEUE", "go_engine_jobs"),

		// Redis (use DB=0 same as Backend for metadata consistency)
		RedisURL: buildRedisURL(),
		RedisDB:  getEnvInt("REDIS_DB", 0),

		// NATS
		NATSURL:   getEnv("NATS_URL", "nats://nats:4222"),
		NATSToken: resolveSecret("NATS_TOKEN", ""),

		//SSH
		SSHTimeout:     getEnvInt("SSH_TIMEOUT", 30),
		SSHMaxRetries:  getEnvInt("SSH_MAX_RETRIES", 3),
		SSHConcurrency: getEnvInt("SSH_CONCURRENCY", 10),

		// SNMP
		SNMPCommunity:       getEnv("SNMP_COMMUNITY", "public"),
		SNMPVersion:         getEnv("SNMP_VERSION", "2c"),
		SNMPTimeout:         getEnvInt("SNMP_TIMEOUT", 10),          // [PERF 2026-05-13] Increased from 5s
		SNMPConcurrency:     getEnvInt("SNMP_CONCURRENCY", 200),     // [PERF 2026-05-13] Increased from 50
		SNMPPollingInterval: getEnvInt("SNMP_POLLING_INTERVAL", 30), // [PERF 2026-05-13] Increased from 10s

		// SNMPv3
		SNMPv3ContextName:  getEnv("SNMP_V3_CONTEXT", ""),
		SNMPv3SecurityName: getEnv("SNMP_V3_USER", ""),
		SNMPv3AuthProtocol: getEnv("SNMP_V3_AUTH_PROTO", "SHA"),
		SNMPv3AuthPassword: resolveSecret("SNMP_V3_AUTH_PASS", ""),
		SNMPv3PrivProtocol: getEnv("SNMP_V3_PRIV_PROTO", "AES"),
		SNMPv3PrivPassword: resolveSecret("SNMP_V3_PRIV_PASS", ""),

		// RADIUS
		RADIUSSecret: resolveSecret("RADIUS_SECRET", "testing123"),

		// Zabbix
		ZabbixURL:      getEnv("ZABBIX_URL", "http://zabbix:8080"),
		ZabbixUser:     getEnv("ZABBIX_USERNAME", getEnv("ZABBIX_USER", "Admin")),
		ZabbixPassword: resolveSecret("ZABBIX_PASSWORD", "zabbix"),
		ZabbixToken:    resolveSecret("ZABBIX_TOKEN", ""), // Optional: Pre-generated API token
		ZabbixTimeout:  getEnvInt("ZABBIX_TIMEOUT", 30),
		ZabbixHostName: getEnv("ZABBIX_HOST_NAME", "GoAutomationEngine"),

		// ZTP (Zero Touch Provisioning)
		ZTPEnabled:       getEnvBool("ZTP_ENABLED", false),
		ZTPTFTPServer:    getEnv("ZTP_TFTP_SERVER", "192.168.1.100"),
		ZTPSubnetMask:    getEnv("ZTP_SUBNET_MASK", "255.255.255.0"),
		ZTPDefaultRouter: getEnv("ZTP_DEFAULT_ROUTER", ""),
		ZTPDNSServers:    getEnv("ZTP_DNS_SERVERS", ""),
		ZTPBootFile:      loadZTPBootFiles(),

		// XDP
		XDPEnabled:   getEnvBool("XDP_ENABLED", false), // Default to false for safety/compatibility
		XDPInterface: getEnv("XDP_INTERFACE", "eth0"),

		// NAS Monitor
		NasMonitorEnabled:  getEnvBool("NAS_MONITOR_ENABLED", false),  // Disabled: Rust ICMP pinger now handles NAS health checks + NATS transitions
		NasMonitorInterval: getEnvInt("NAS_MONITOR_INTERVAL", 30),
		NasMonitorTimeout:  getEnvInt("NAS_MONITOR_TIMEOUT", 3),

		// Logging
		LogLevel: getEnv("LOG_LEVEL", "info"),

		// Security
		InternalAPIKey: resolveSecret("INTERNAL_API_KEY", ""),
	}
}

// ValidateAndWarn logs warnings for insecure configurations
func (c *Config) ValidateAndWarn() {
	// [SECURITY] Critical security warnings
	if c.InternalAPIKey == "" {
		slog.Warn("⚠️  SECURITY WARNING: INTERNAL_API_KEY not set - API endpoints are UNAUTHENTICATED!")
		slog.Warn("   Set INTERNAL_API_KEY environment variable for production deployments")
	}

	// Zabbix default credentials warning
	if c.ZabbixUser == "Admin" && c.ZabbixPassword == "zabbix" {
		slog.Warn("⚠️  SECURITY WARNING: Using default Zabbix credentials (Admin/zabbix)")
		slog.Warn("   Change ZABBIX_USER and ZABBIX_PASSWORD for production")
	}

	// SNMP community string warning
	if c.SNMPCommunity == "public" {
		slog.Warn("⚠️  SECURITY WARNING: Using default SNMP community 'public'")
		slog.Warn("   Configure SNMP_COMMUNITY for production networks")
	}
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolVal, err := strconv.ParseBool(value); err == nil {
			return boolVal
		}
	}
	return defaultValue
}

func resolveSecret(key string, defaultValue string) string {
	if filePath := os.Getenv(key + "_FILE"); filePath != "" {
		if data, err := os.ReadFile(strings.TrimSpace(filePath)); err == nil {
			return strings.TrimSpace(string(data))
		} else {
			panic(fmt.Sprintf("secret file unavailable for %s: %s (%v)", key, filePath, err))
		}
	}
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// loadZTPBootFiles loads vendor-specific boot file configuration
// Format: ZTP_BOOTFILE_<VENDOR>=<filename>
// Example: ZTP_BOOTFILE_NETGEAR=config.cfg
// Default vendors: netgear, cisco, aruba, juniper
func loadZTPBootFiles() map[string]string {
	bootFiles := make(map[string]string)

	// Default vendor mappings
	defaultVendors := map[string]string{
		"netgear": "config.cfg",
		"cisco":   "network-confg",
		"aruba":   "aruba-config.txt",
		"juniper": "juniper.conf",
		"generic": "boot.cfg",
	}

	for vendor, defaultFile := range defaultVendors {
		envKey := fmt.Sprintf("ZTP_BOOTFILE_%s", strings.ToUpper(vendor))
		bootFiles[vendor] = getEnv(envKey, defaultFile)
	}

	return bootFiles
}

// buildRabbitMQURL constructs RabbitMQ URL with proper encoding
func buildRabbitMQURL() string {
	host := getEnv("RABBITMQ_HOST", "localhost")
	port := getEnv("RABBITMQ_PORT", "5672")
	user := getEnv("RABBITMQ_USER", "guest")
	// [2026-06-04] Codex
	// CHANGE  : Honor `RABBITMQ_PASS_FILE` in RabbitMQ URL construction.
	// REASON  : Go engine was silently falling back to the insecure guest password even though compose already mounts the file-backed secret.
	// IMPACT  : RabbitMQ client auth for go_engine; defaults remain unchanged when no file is provided.
	// REF     : CNIAP-DEV-STABILIZATION
	pass := resolveSecret("RABBITMQ_PASS", "guest")

	// URL-encode password to handle special characters
	encodedPass := url.QueryEscape(pass)

	// [SSL/TLS] Support amqps scheme
	scheme := "amqp"
	if os.Getenv("RABBITMQ_USE_SSL") == "true" {
		scheme = "amqps"
	}

	return fmt.Sprintf("%s://%s:%s@%s:%s/", scheme, user, encodedPass, host, port)
}

// buildRedisURL constructs Redis URL from environment variables
func buildRedisURL() string {
	// If REDIS_URL is explicitly set, use it
	if os.Getenv("REDIS_URL") != "" {
		return os.Getenv("REDIS_URL")
	}

	host := getEnv("REDIS_HOST", "localhost")
	port := getEnv("REDIS_PORT", "6379")
	pass := resolveSecret("REDIS_PASSWORD", "")
	db := getEnv("REDIS_DB", "0")

	// URL-encode password
	encodedPass := ""
	if pass != "" {
		encodedPass = fmt.Sprintf(":%s@", url.QueryEscape(pass))
	}

	scheme := "redis"
	if os.Getenv("REDIS_SSL") == "true" || os.Getenv("REDIS_SSL") == "1" {
		scheme = "rediss"
	}

	return fmt.Sprintf("%s://%s%s:%s/%s", scheme, encodedPass, host, port, db)
}
