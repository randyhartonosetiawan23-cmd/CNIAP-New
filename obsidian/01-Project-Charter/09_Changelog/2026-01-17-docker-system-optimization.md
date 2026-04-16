# Server Optimization: Docker & System IRQ

**Date**: 2026-01-17
**Engineer**: Antigravity AI
**Context**: Service Stability & Hardware Interrupt Balancing

## 1. Analysis Findings
- **Docker**: Running default config.
  - Risk: if daemon restarts, containers die.
  - Risk: logs can grow indefinitely.
  - Performance: `docker-proxy` uses extra RAM per port.
- **IRQ Balance**: Inactive.
  - Risk: CPU Core 0 bottleneck due to handling all hardware interrupts (Network/Disk).

## 2. Changes Implemented

### A. Docker Optimization (`/etc/docker/daemon.json`)
- **`live-restore: true`**: Keep containers alive during daemon downtime/updates.
- **`log-driver: local`**: Binary logging with auto-rotation/compression.
- **`userland-proxy: false`**: Replaces `docker-proxy` process with NAT iptables.

### B. IRQ Balance
- **Action**: Installed & Enabled `irqbalance`.
- **Benefit**: Distributes hardware interrupts across all 4 CPU cores (Xeon E31220).

## 3. Verification
```bash
$ systemctl is-active irqbalance
active

$ docker info --format '{{.LiveRestoreEnabled}} {{.LoggingDriver}}'
true local
```

## 4. Impact
- **Reliability**: CNIAP stays up even if Docker upgrades.
- **Efficiency**: Reduced RAM usage (no docker-proxy) and better CPU usage distribution.
