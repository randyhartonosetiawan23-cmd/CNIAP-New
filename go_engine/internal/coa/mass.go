package coa

import (
	"context"
	"log/slog"
	"sync"
	"time"
)

// MassDisconnectRequest represents a request to disconnect multiple users
type MassDisconnectRequest struct {
	TaskID    string              `json:"task_id"`
	Reason    string              `json:"reason"`
	Sessions  []DisconnectRequest `json:"sessions"`
	BatchSize int                 `json:"batch_size"` // Concurrency limit
}

// MassDisconnectResult represents the aggregated result
type MassDisconnectResult struct {
	TaskID    string             `json:"task_id"`
	Total     int                `json:"total"`
	Success   int                `json:"success"`
	Failed    int                `json:"failed"`
	Duration  float64            `json:"duration_ms"`
	Failures  []DisconnectResult `json:"failures,omitempty"`
	Timestamp time.Time          `json:"timestamp"`
}

// ExecuteMassDisconnect processes disconnects in parallel using a worker pool
func (c *Client) ExecuteMassDisconnect(ctx context.Context, req *MassDisconnectRequest) (*MassDisconnectResult, error) {
	start := time.Now()

	concurrency := req.BatchSize
	if concurrency <= 0 {
		concurrency = 20 // Default safe concurrency
	}
	if concurrency > 100 {
		concurrency = 100 // Hard cap
	}

	total := len(req.Sessions)
	results := make(chan DisconnectResult, total)
	jobs := make(chan DisconnectRequest, total)

	var wg sync.WaitGroup

	// Start workers
	for i := 0; i < concurrency; i++ {
		wg.Add(1)
		go func(workerID int) {
			defer wg.Done()
			for job := range jobs {
				// Each job reuse the client's Disconnect method
				res, err := c.Disconnect(ctx, &job)
				if err != nil {
					results <- DisconnectResult{
						TaskID:  job.TaskID,
						Success: false,
						Error:   err.Error(),
					}
				} else {
					// Disconnect might return partial success or error inside result
					// Here we assume c.Disconnect returns a struct, but wait,
					// c.Disconnect return *DisconnectResult, error.
					// We need to map it properly.
					// Let's assume job.TaskID is the individual session ID ref
					res.TaskID = job.TaskID // Ensure task ID matches sub-task
					results <- *res
				}
			}
		}(i)
	}

	// Push jobs
	go func() {
		for _, session := range req.Sessions {
			jobs <- session
		}
		close(jobs)
	}()

	// Wait for workers in background then close results
	go func() {
		wg.Wait()
		close(results)
	}()

	// Orchestrate results
	aggRes := &MassDisconnectResult{
		TaskID:    req.TaskID,
		Total:     total,
		Timestamp: time.Now().UTC(),
	}

	for res := range results {
		if res.Success {
			aggRes.Success++
		} else {
			aggRes.Failed++
			// Only include failures to keep payload size manageable
			aggRes.Failures = append(aggRes.Failures, res)
		}
	}

	aggRes.Duration = float64(time.Since(start).Milliseconds())

	slog.Info("Mass disconnect completed",
		"task_id", req.TaskID,
		"total", aggRes.Total,
		"success", aggRes.Success,
		"duration_ms", aggRes.Duration)

	return aggRes, nil
}
