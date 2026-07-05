"""Complete patch: add nasmonitor config + wire into main.go."""

from pathlib import Path

BASE = Path("/home/ict-sysadmin/cniap-project/go_engine")

# ============================================================
# 1. PATCH config/config.go — add fields + loading
# ============================================================
cfg_path = BASE / "internal/config/config.go"
content = cfg_path.read_text()

# 1a. Add struct fields after XDPInterface
old_struct = "\tXDPEnabled   bool\n\tXDPInterface string\n\n\t// Logging"
new_struct = (
    "\tXDPEnabled   bool\n"
    "\tXDPInterface string\n\n"
    "\t// NAS Monitor settings\n"
    "\tNasMonitorEnabled  bool\n"
    "\tNasMonitorInterval int  // seconds\n"
    "\tNasMonitorTimeout  int  // seconds\n\n"
    "\t// Logging"
)
if "NasMonitorEnabled" not in content:
    content = content.replace(old_struct, new_struct, 1)
    print("config.go: struct fields added")
else:
    print("config.go: struct fields already present")

# 1b. Add config loading after XDPInterface line
old_load = '\t\tXDPInterface: getEnv("XDP_INTERFACE", "eth0"),\n\n\t\t// Logging'
new_load = (
    '\t\tXDPInterface: getEnv("XDP_INTERFACE", "eth0"),\n\n'
    "\t\t// NAS Monitor\n"
    '\t\tNasMonitorEnabled:  getEnvBool("NAS_MONITOR_ENABLED", true),\n'
    '\t\tNasMonitorInterval: getEnvInt("NAS_MONITOR_INTERVAL", 30),\n'
    '\t\tNasMonitorTimeout:  getEnvInt("NAS_MONITOR_TIMEOUT", 3),\n\n'
    "\t\t// Logging"
)
if "NasMonitorEnabled" not in content or "NAS_MONITOR_ENABLED" not in content:
    content = content.replace(old_load, new_load, 1)
    print("config.go: loading added")
else:
    print("config.go: loading already present")

cfg_path.write_text(content)

# ============================================================
# 2. PATCH cmd/main.go — add import + startup
# ============================================================
main_path = BASE / "cmd/main.go"
content = main_path.read_text()

if "nasmonitor" in content:
    print("main.go: already patched, skipping")
    exit(0)

# 2a. Add nasmonitor + nats imports
old_imports = (
    '\t"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/topology"'
)
new_imports = (
    '\t"github.com/nats-io/nats.go"\n'
    '\t"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/nasmonitor"\n'
    '\t"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/topology"'
)

if old_imports in content:
    content = content.replace(old_imports, new_imports, 1)
    print("main.go: imports added")
else:
    print("main.go: ERROR - could not find topology import")
    exit(1)

# 2b. Add monitor startup after Network Sentinel section
old_sentinel = '\t\tslog.Info("Network Sentinel: Proactive security guards active", "interface", cfg.XDPInterface)\n\t}'

new_sentinel = """\t\tslog.Info("Network Sentinel: Proactive security guards active", "interface", cfg.XDPInterface)
\t}

\t// ==================================================================
\t// START NAS HEALTH MONITOR (Phase 2 Push Events)
\t// ==================================================================
\tif cfg.NasMonitorEnabled {
\t\tmonCfg := nasmonitor.DefaultConfig()
\t\tmonCfg.PingInterval = time.Duration(cfg.NasMonitorInterval) * time.Second
\t\tmonCfg.PingTimeout = time.Duration(cfg.NasMonitorTimeout) * time.Second

\t\tvar natsConn *nats.Conn
\t\tif natsPublisher != nil {
\t\t\tnatsConn = natsPublisher.GetConn()
\t\t}

\t\tnasMon := nasmonitor.New(monCfg, cacheClient.GetRedis(), natsConn, logger.WithGroup("nasmonitor"))
\t\tgo func() {
\t\t\tslog.Info("NAS Health Monitor starting", "interval", monCfg.PingInterval)
\t\t\tnasMon.Start(ctx)
\t\t}()
\t}"""

if old_sentinel in content:
    content = content.replace(old_sentinel, new_sentinel, 1)
    print("main.go: monitor startup added")
else:
    print("main.go: ERROR - could not find sentinel section")
    exit(1)

main_path.write_text(content)
print("Go engine patched successfully!")
