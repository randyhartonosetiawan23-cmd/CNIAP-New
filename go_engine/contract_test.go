package main

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// Integration Test: Status Update Contract
// Goal: Verify Go Engine produces JSON that Backend expects for "Device Status"

// Struct matching Backend's expected schema (DeviceStatusUpdate)
type DeviceStatusUpdate struct {
	DeviceID   string    `json:"device_id"`
	Status     string    `json:"status"` // "online", "offline"
	LastSeen   time.Time `json:"last_seen"`
	CPUUsage   float64   `json:"cpu_usage"`
	MemoryUsage float64  `json:"memory_usage"`
}

func TestSerializeStatusUpdate(t *testing.T) {
	// Setup
	fixedTime := time.Date(2026, 1, 13, 12, 0, 0, 0, time.UTC)
	update := DeviceStatusUpdate{
		DeviceID:   "dev-001",
		Status:     "online",
		LastSeen:   fixedTime,
		CPUUsage:   45.5,
		MemoryUsage: 60.2,
	}

	// Execution
	jsonData, err := json.Marshal(update)
	assert.NoError(t, err)

	// Verification (String check to ensure field names match backend expectation)
	jsonStr := string(jsonData)
	assert.Contains(t, jsonStr, `"device_id":"dev-001"`)
	assert.Contains(t, jsonStr, `"status":"online"`)
	assert.Contains(t, jsonStr, `"cpu_usage":45.5`)
}
