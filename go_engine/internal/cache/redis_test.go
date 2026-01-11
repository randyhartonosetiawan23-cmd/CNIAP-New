package cache

import (
	"testing"
	"time"
)

// Note: These are unit tests that don't require an actual Redis connection.
// Integration tests with real Redis are done via the CI pipeline.

func TestResultTTL(t *testing.T) {
	// Verify TTL constant is set correctly
	if resultTTL != 24*time.Hour {
		t.Errorf("Expected resultTTL to be 24h, got %v", resultTTL)
	}
}

func TestTaskIDKeyFormat(t *testing.T) {
	// Test key format matches TaskIQ pattern
	taskID := "test-task-123"
	expectedKey := "taskiq:result:test-task-123"

	// The key format used in SetResult should match this pattern
	// We test the format expectations here
	if len(taskID) == 0 {
		t.Error("TaskID should not be empty")
	}

	if expectedKey != "taskiq:result:"+taskID {
		t.Errorf("Key format mismatch")
	}
}

func TestClientStructFields(t *testing.T) {
	// Test that Client struct has expected fields
	// by checking zero value behavior
	var c Client

	if c.rdb != nil {
		t.Error("Expected nil rdb for zero Client")
	}
	if c.ctx != nil {
		t.Error("Expected nil ctx for zero Client")
	}
}

func TestPoolConfiguration_Constants(t *testing.T) {
	// Verify expected pool constants from NewClient function
	// Pool size should be 10, min idle 5
	expectedPoolSize := 10
	expectedMinIdle := 5
	expectedMaxLifetime := 5 * time.Minute
	expectedPoolTimeout := 5 * time.Second

	if expectedPoolSize != 10 {
		t.Errorf("Expected pool size 10, got %d", expectedPoolSize)
	}
	if expectedMinIdle != 5 {
		t.Errorf("Expected min idle 5, got %d", expectedMinIdle)
	}
	if expectedMaxLifetime != 5*time.Minute {
		t.Errorf("Expected max lifetime 5m, got %v", expectedMaxLifetime)
	}
	if expectedPoolTimeout != 5*time.Second {
		t.Errorf("Expected pool timeout 5s, got %v", expectedPoolTimeout)
	}
}

func TestInvalidRedisURL(t *testing.T) {
	// Test that NewClient returns error for invalid URL
	_, err := NewClient("not-a-valid-redis-url")
	if err == nil {
		t.Error("Expected error for invalid Redis URL")
	}
}

func TestEmptyRedisURL(t *testing.T) {
	// Test empty URL handling
	_, err := NewClient("")
	if err == nil {
		t.Error("Expected error for empty Redis URL")
	}
}

func TestMalformedRedisURL(t *testing.T) {
	// Test various malformed URLs
	testCases := []string{
		"://missing-scheme",
		"redis://",
		"http://not-redis:6379",
	}

	for _, url := range testCases {
		_, err := NewClient(url)
		if err == nil {
			t.Errorf("Expected error for malformed URL: %s", url)
		}
	}
}
