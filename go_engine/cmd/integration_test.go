package main

import (

	"fmt"
	"os"
	"testing"
	"time"

	"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/snmp"
	"golang.org/x/crypto/ssh"
)

// Env vars are injected by the test runner
var (
	MikroTikIP     = os.Getenv("TEST_MIKROTIK_IP")
	MikroTikUser   = os.Getenv("TEST_MIKROTIK_USER")
	MikroTikPass   = os.Getenv("TEST_MIKROTIK_PASS")
	MikroTikRadius = os.Getenv("TEST_MIKROTIK_RADIUS_SECRET")
)

func TestMikroTikConnectivity(t *testing.T) {
	if MikroTikIP == "" {
		t.Skip("Skipping MikroTik tests: TEST_MIKROTIK_IP not set")
	}

	t.Run("SSH_Connection", func(t *testing.T) {
		config := &ssh.ClientConfig{
			User: MikroTikUser,
			Auth: []ssh.AuthMethod{
				ssh.Password(MikroTikPass),
			},
			HostKeyCallback: ssh.InsecureIgnoreHostKey(), // [DEV] For testing only
			Timeout:         5 * time.Second,
		}

		port := os.Getenv("TEST_MIKROTIK_PORT")
		if port == "" {
			port = "2924"
		}
		addr := fmt.Sprintf("%s:%s", MikroTikIP, port)
		client, err := ssh.Dial("tcp", addr, config)
		if err != nil {
			t.Fatalf("Failed to dial SSH: %v", err)
		}
		defer func() { _ = client.Close() }()

		session, err := client.NewSession()
		if err != nil {
			t.Fatalf("Failed to create SSH session: %v", err)
		}
		defer func() { _ = session.Close() }()

		output, err := session.CombinedOutput("/system identity print")
		if err != nil {
			t.Fatalf("Failed to run command: %v", err)
		}

		t.Logf("SSH Output: %s", string(output))
	})

	t.Run("SNMP_Polling", func(t *testing.T) {
		// Use "public" or provided community
		community := "public" 
		
		handler := snmp.NewHandler(community, 2*time.Second, 1)

		// Mock polling (GoSNMP lib internals might need real connection test)
		// For now we just verify we can init the handler and it doesn't crash
		if handler == nil {
			t.Fatal("SNMP Handler failed to initialize")
		}
		
		// Ideally we would trigger a real Walk here if the internal package exposes it publicly
		// or if we import the underlying lib directly.
		t.Log("SNMP Handler initialized successfully")
	})
}
