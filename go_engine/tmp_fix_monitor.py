"""Fix Go engine nas_monitor to add periodic heartbeat logging."""

from pathlib import Path

BASE = Path("/home/ict-sysadmin/cniap-project/go_engine")
monitor_path = BASE / "internal/nasmonitor/monitor.go"
content = monitor_path.read_text()

# Fix 1: Change checkAll to log at INFO level with summary
old_checkAll = """// checkAll reads the monitored NAS list from Redis and pings each one.
func (m *Monitor) checkAll(ctx context.Context) {
	devices, err := m.loadMonitoredDevices(ctx)
	if err != nil {
		m.logger.Error("nas_monitor.load_devices_failed", "error", err)
		return
	}

	if len(devices) == 0 {
		m.logger.Debug("nas_monitor.no_devices")
		return
	}

	m.logger.Debug("nas_monitor.checking", "count", len(devices))

	// Check each device concurrently (bounded)
	var wg sync.WaitGroup
	sem := make(chan struct{}, 20) // max 20 concurrent pings

	for _, dev := range devices {
		wg.Add(1)
		sem <- struct{}{}
		go func(d NasDevice) {
			defer wg.Done()
			defer func() { <-sem }()
			m.checkDevice(ctx, d)
		}(dev)
	}

	wg.Wait()
}"""

new_checkAll = """// checkAll reads the monitored NAS list from Redis and pings each one.
func (m *Monitor) checkAll(ctx context.Context) {
	devices, err := m.loadMonitoredDevices(ctx)
	if err != nil {
		m.logger.Error("nas_monitor.load_devices_failed", "error", err)
		return
	}

	if len(devices) == 0 {
		m.logger.Debug("nas_monitor.no_devices")
		return
	}

	startTime := time.Now()

	// Check each device concurrently (bounded)
	var wg sync.WaitGroup
	sem := make(chan struct{}, 20) // max 20 concurrent pings

	for _, dev := range devices {
		wg.Add(1)
		sem <- struct{}{}
		go func(d NasDevice) {
			defer wg.Done()
			defer func() { <-sem }()
			m.checkDevice(ctx, d)
		}(dev)
	}

	wg.Wait()

	// Periodic heartbeat log at INFO level
	elapsed := time.Since(startTime)
	m.logger.Info("nas_monitor.cycle_complete",
		"devices", len(devices),
		"elapsed_ms", elapsed.Milliseconds(),
		"interval_sec", int(m.cfg.PingInterval.Seconds()),
	)
}"""

if old_checkAll in content:
    content = content.replace(old_checkAll, new_checkAll)
    print("FIXED: checkAll now logs heartbeat at INFO level")
else:
    print("ERROR: could not find checkAll function")

# Fix 2: Add transition logging for every check cycle even when no change
old_skip = """	// No change — skip
	if prevState == newState {
		return
	}"""

new_skip = """	// No change — skip (debug log for troubleshooting)
	if prevState == newState {
		m.logger.Debug("nas_monitor.state_unchanged",
			"nas_id", dev.ID,
			"ip", dev.IP,
			"state", newState,
		)
		return
	}"""

if old_skip in content:
    content = content.replace(old_skip, new_skip)
    print("FIXED: Added debug log for unchanged states")
else:
    print("WARNING: could not find skip section")

monitor_path.write_text(content)
print("monitor.go updated successfully")
