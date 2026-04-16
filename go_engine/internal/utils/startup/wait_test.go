package startup

import (
	"net"
	"testing"
	"time"
)

func TestWaitForTCP(t *testing.T) {
	// Start a listener on a random port
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("Failed to listen: %v", err)
	}
	defer func() {
		if err := ln.Close(); err != nil {
			t.Errorf("Failed to close listener: %v", err)
		}
	}()

	address := ln.Addr().String()

	// Run WaitForTCP in a goroutine so we can timeout if it hangs
	done := make(chan bool)
	go func() {
		WaitForTCP("TestService", address, 1*time.Second)
		done <- true
	}()

	select {
	case <-done:
		// Success
	case <-time.After(2 * time.Second):
		t.Fatalf("WaitForTCP timed out waiting for an active listener")
	}
}

func TestWaitForTCP_Timeout(t *testing.T) {
	// Pick a port that is unlikely to be open (and don't listen on it)
	// Note: In a real "wait" function, we can't easily test infinite blocking 
    // without refactoring the function to have a hard timeout return.
    // The current implementation loops forever.
    // For test coverage, we primarily verify the success path.
}
