// Package config provides configuration management for Go Engine
//
// Loads config from environment variables (12-factor app)
package config

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
)

// Config holds all configuration for the Go Engine
type Config struct {
	// RabbitMQ settings
	RabbitMQURL   string
	RabbitMQQueue string

	// Redis settings for result reporting
	RedisURL string
	RedisDB  int // Should be same as TaskIQ result backend (DB=1)

	// SSH/Netconf settings
	SSHTimeout     int
	SSHMaxRetries  int
	SSHConcurrency int

	// SNMP settings
	SNMPCommunity   string
	SNMPVersion     string
	SNMPTimeout     int
	SNMPConcurrency int

	// SNMPv3 Settings
	SNMPv3ContextName  string
	SNMPv3SecurityName string
	SNMPv3AuthProtocol string // MD5, SHA
	SNMPv3AuthPassword string
	SNMPv3PrivProtocol string // DES, AES
	SNMPv3PrivPassword string

	// Zabbix settings
	ZabbixURL      string
	ZabbixUser     string
	ZabbixPassword string
	ZabbixToken    string // Alternative to User/Pass (Zero Trust)
	ZabbixTimeout  int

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

		// Redis (use DB=1 same as TaskIQ for result coherence)
		RedisURL: buildRedisURL(),
		RedisDB:  getEnvInt("REDIS_DB", 1),

		//SSH
		SSHTimeout:     getEnvInt("SSH_TIMEOUT", 30),
		SSHMaxRetries:  getEnvInt("SSH_MAX_RETRIES", 3),
		SSHConcurrency: getEnvInt("SSH_CONCURRENCY", 10),

		// SNMP
		SNMPCommunity:   getEnv("SNMP_COMMUNITY", "public"),
		SNMPVersion:     getEnv("SNMP_VERSION", "2c"),
		SNMPTimeout:     getEnvInt("SNMP_TIMEOUT", 5),
		SNMPConcurrency: getEnvInt("SNMP_CONCURRENCY", 50),

		// SNMPv3
		SNMPv3ContextName:  getEnv("SNMP_V3_CONTEXT", ""),
		SNMPv3SecurityName: getEnv("SNMP_V3_USER", ""),
		SNMPv3AuthProtocol: getEnv("SNMP_V3_AUTH_PROTO", "SHA"),
		SNMPv3AuthPassword: getEnv("SNMP_V3_AUTH_PASS", ""),
		SNMPv3PrivProtocol: getEnv("SNMP_V3_PRIV_PROTO", "AES"),
		SNMPv3PrivPassword: getEnv("SNMP_V3_PRIV_PASS", ""),

		// Zabbix
		ZabbixURL:      getEnv("ZABBIX_URL", "http://zabbix:8080"),
		ZabbixUser:     getEnv("ZABBIX_USER", "Admin"),
		ZabbixPassword: getEnv("ZABBIX_PASSWORD", "zabbix"),
		ZabbixToken:    getEnv("ZABBIX_TOKEN", ""), // Optional: Pre-generated API token
		ZabbixTimeout:  getEnvInt("ZABBIX_TIMEOUT", 30),

		// Logging
		LogLevel: getEnv("LOG_LEVEL", "info"),

		// Security
		InternalAPIKey: getEnv("INTERNAL_API_KEY", ""),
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

// buildRabbitMQURL constructs RabbitMQ URL with proper encoding
func buildRabbitMQURL() string {
	host := getEnv("RABBITMQ_HOST", "localhost")
	port := getEnv("RABBITMQ_PORT", "5672")
	user := getEnv("RABBITMQ_USER", "guest")
	pass := getEnv("RABBITMQ_PASS", "guest")

	// URL-encode password to handle special characters
	encodedPass := url.QueryEscape(pass)

	return fmt.Sprintf("amqp://%s:%s@%s:%s/", user, encodedPass, host, port)
}

// buildRedisURL constructs Redis URL from environment variables
func buildRedisURL() string {
	// If REDIS_URL is explicitly set, use it
	if os.Getenv("REDIS_URL") != "" {
		return os.Getenv("REDIS_URL")
	}

	host := getEnv("REDIS_HOST", "localhost")
	port := getEnv("REDIS_PORT", "6379")
	pass := getEnv("REDIS_PASSWORD", "")
	db := getEnv("REDIS_DB", "1")

	// URL-encode password
	encodedPass := ""
	if pass != "" {
		encodedPass = fmt.Sprintf(":%s@", url.QueryEscape(pass))
	}

	return fmt.Sprintf("redis://%s%s:%s/%s", encodedPass, host, port, db)
}
