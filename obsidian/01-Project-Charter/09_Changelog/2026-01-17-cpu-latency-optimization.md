# Server Optimization: CPU Governor & TCP BBR

**Date**: 2026-01-17
**Engineer**: Antigravity AI
**Context**: Latency Reduction & Response Time Optimization

## 1. Analysis Findings
- **CPU Governor**: Previously `schedutil`. Caused micro-latency during frequency ramp-up from idle.
- **TCP Algorithm**: Previously `cubic`. Less optimal for high-latency or packet-loss prone networks (e.g. Campus Wi-Fi).
- **Compatibility**: Intel Xeon E31220 supports `performance` governor. Kernel 6.8 supports `tcp_bbr`.

## 2. Changes Implemented

### A. CPU Performance Mode
- **Package**: Installed `cpufrequtils`.
- **Config**: `/etc/default/cpufrequtils` set to `GOVERNOR="performance"`.
- **Effect**: Locks all 4 CPU cores at max frequency (**3.10GHz**).
- **Benefit**: Eliminates "wake-up" latency for handling requests.

### B. TCP BBR (Bottleneck Bandwidth and RTT)
- **Module**: Loaded `tcp_bbr` and persisted in `/etc/modules-load.d/bbr.conf`.
- **Sysctl**:
  - `net.core.default_qdisc = fq` (Fair Queueing, required for BBR).
  - `net.ipv4.tcp_congestion_control = bbr`.
- **Benefit**: Significantly improves throughput and reduces lag on unstable client connections.

## 3. Verification
```bash
$ cat /sys/devices/system/cpu/cpu*/cpufreq/scaling_governor
performance
performance
performance
performance

$ sysctl net.ipv4.tcp_congestion_control
net.ipv4.tcp_congestion_control = bbr
```

## 4. Impact Analysis
- **Responsiveness**: Expected reduction in TTFB (Time To First Byte).
- **Resource Usage**: Slight increase in power consumption (negligible for server).
- **Stability**: No known issues with BBR on Kernel 6.8.
