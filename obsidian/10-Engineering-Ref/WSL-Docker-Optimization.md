# Performance Optimization Walkthrough

## Summary

Optimized WSL, Docker containers, and VS Code extensions to reduce CPU/memory usage and prevent Antigravity disconnections.

---

## Performance Comparison

### Docker Container Stats

| Container | Before CPU | After CPU | Before Mem | After Mem |
|-----------|-----------|-----------|------------|-----------|
| **TaskIQ Worker** | 113% | **50%** ⬇️ | 109MB | **17MB** ⬇️ |
| **TaskIQ Scheduler** | 52% | **24%** ⬇️ | 74MB | **60MB** |
| **RabbitMQ** | 50% | **0.5%** ⬇️ | 178MB | **104MB** |
| **Backend** | 35% | 25% | 199MB | 160MB |

### System Memory

| Metric | Before | After |
|--------|--------|-------|
| **RAM Used** | 4.3 GB | **3.1 GB** ⬇️ |
| **RAM Available** | 3.4 GB | **4.5 GB** ⬆️ |
| **Improvement** | - | **~1.2 GB freed** |

---

## Files Modified

### 1. Docker Compose (TaskIQ & RabbitMQ)

render_diffs(file:///home/shin/deploy/campus-nms/infrastructure/docker-compose.dev.yml)

**Key Changes:**
- Removed `--reload` from worker (saves ~60% CPU)
- Added `--workers 1` and `--max-tasks-per-worker 100`
- Added `--no-configure-logging`
- Reduced worker memory: 1G → 512M
- Reduced scheduler CPU: 0.5 → 0.25
- Reduced scheduler memory: 512M → 256M
- Reduced RabbitMQ memory: 1G → 512M

---

### 2. TaskIQ Broker (Environment-Aware Settings)

render_diffs(file:///home/shin/deploy/campus-nms/backend/app/core/taskiq_broker.py)

**Key Changes:**
- Added `is_dev` environment detection
- Reduced `max_channel_number`: 100 → 10 in dev

---

### 3. TypeScript Config (Exclude Paths)

render_diffs(file:///home/shin/deploy/campus-nms/frontend/tsconfig.json)

**Key Changes:**
- Added `disableSizeLimit: false`
- Added exclude paths for `../backend`, `../rust_engine`, `../go_engine`, `../infrastructure`, `../obsidian`

---

### 4. VS Code Settings (WSL Stability)

render_diffs(file:///home/shin/deploy/campus-nms/.vscode/settings.json)

**Key Changes:**
- Added `files.watcherExclude` for heavy directories
- Disabled `extensions.autoUpdate` and `extensions.autoCheckUpdates`
- Disabled `git.autorefresh` and `git.autofetch`
- Added `extensions.experimental.affinity` for thread separation
- Added `editor.largeFileOptimizations`

---

### 5. WSL Config

Created `C:\Users\Windows 10\.wslconfig`:

```ini
[wsl2]
memory=10GB
processors=4
swap=4GB
networkingMode=mirrored
sparseVhd=true
autoMemoryReclaim=gradual
```

---

## Manual Steps Required

1. **Restart WSL** (one-time):
   ```powershell
   wsl --shutdown
   ```

2. **Uninstall `even-better-toml` extension** (Ctrl+Shift+X → search → Uninstall)

3. **Reload VS Code** (Ctrl+Shift+P → "Developer: Reload Window")

---

## Production Readiness

All changes are environment-aware:

| Setting | Dev | Prod |
|---------|-----|------|
| TaskIQ workers | 1 | 4 |
| TaskIQ max-tasks | 100 | 1000 |
| AioPika channels | 10 | 100 |
| RabbitMQ memory | 512M | 1G |

To switch to production settings, set environment variable:
```bash
export ENVIRONMENT=production
```
