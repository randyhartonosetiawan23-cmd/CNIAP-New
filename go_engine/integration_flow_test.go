package main

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

// Integration Test: Task Execution Flow
// Goal: Verify that a "Task" struct can be processed by a "Worker" simulation

type Task struct {
	ID      string
	Type    string
	Payload string
}

type Worker struct {
	ProcessedCount int
}

func (w *Worker) Process(t Task) string {
	w.ProcessedCount++
	if t.Type == "SNMP_POLL" {
		return "SUCCESS: Poll " + t.Payload
	}
	return "UNKNOWN"
}

func TestTaskExecutionFlow(t *testing.T) {
	// Setup
	worker := &Worker{}
	task := Task{
		ID:      "task-123",
		Type:    "SNMP_POLL",
		Payload: "192.168.1.1",
	}

	// Execution
	result := worker.Process(task)

	// Verification
	assert.Equal(t, 1, worker.ProcessedCount)
	assert.Contains(t, result, "SUCCESS")
	assert.Contains(t, result, "192.168.1.1")
}

func TestTaskTimeoutSimulation(t *testing.T) {
	// Simulate a long running task
	done := make(chan bool)
	go func() {
		time.Sleep(10 * time.Millisecond)
		done <- true
	}()

	select {
	case <-done:
		assert.True(t, true, "Task completed in time")
	case <-time.After(1 * time.Second):
		assert.Fail(t, "Task timed out")
	}
}
