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

func TestLoadConfigUsesRabbitMQPassFile(t *testing.T) {
	dir := t.TempDir()
	secretFile := dir + "/rabbitmq_pass"
	if err := os.WriteFile(secretFile, []byte("file-pass\n"), 0o600); err != nil {
		t.Fatalf("failed to write secret file: %v", err)
	}

	_ = os.Setenv("RABBITMQ_HOST", "mq-file-test")
	_ = os.Setenv("RABBITMQ_USER", "cniap_admin")
	_ = os.Setenv("RABBITMQ_PASS", "literal-pass")
	_ = os.Setenv("RABBITMQ_PASS_FILE", secretFile)

	cfg := Load()
	if cfg.RabbitMQURL != "amqp://cniap_admin:file-pass@mq-file-test:5672/" {
		t.Fatalf("RabbitMQURL should use file secret, got %s", cfg.RabbitMQURL)
	}

	_ = os.Unsetenv("RABBITMQ_HOST")
	_ = os.Unsetenv("RABBITMQ_USER")
	_ = os.Unsetenv("RABBITMQ_PASS")
	_ = os.Unsetenv("RABBITMQ_PASS_FILE")
}
