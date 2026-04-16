package config

import (
	"os"
	"testing"
)

func TestLoadConfig(t *testing.T) {
	// Set test env vars
	_ = os.Setenv("RABBITMQ_HOST", "mq-test")
	_ = os.Setenv("ZABBIX_TOKEN", "secure-token")
	_ = os.Setenv("SNMP_V3_USER", "snmp-user")
	_ = os.Setenv("SNMP_V3_AUTH_PROTO", "SHA")

	cfg := Load()

	if cfg.RabbitMQURL != "amqp://guest:guest@mq-test:5672/" {
		t.Errorf("Unexpected RabbitMQ URL: %s", cfg.RabbitMQURL)
	}

	if cfg.ZabbixToken != "secure-token" {
		t.Errorf("Expected ZabbixToken to be 'secure-token', got '%s'", cfg.ZabbixToken)
	}

	if cfg.SNMPv3SecurityName != "snmp-user" {
		t.Errorf("Expected SNMP user 'snmp-user', got '%s'", cfg.SNMPv3SecurityName)
	}

	if cfg.SNMPv3AuthProtocol != "SHA" {
		t.Errorf("Expected AuthProto SHA, got %s", cfg.SNMPv3AuthProtocol)
	}

	// Clean up
	_ = os.Unsetenv("RABBITMQ_HOST")
	_ = os.Unsetenv("ZABBIX_TOKEN")
}
