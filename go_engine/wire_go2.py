"""Wire nasmonitor into Go engine main.go."""

from pathlib import Path

BASE = Path("/home/ict-sysadmin/cniap-project/go_engine")
main_path = BASE / "cmd/main.go"
content = main_path.read_text()

if "nasmonitor" in content:
    print("nasmonitor already wired, skipping")
    exit(0)

# 1. Add import
old_imports = (
    '"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/topology"'
)
new_imports = '\t"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/nasmonitor"\n\t"github.com/randyhartonosetiawan23-cmd/campus-nms-go-engine/internal/topology"'

if old_imports in content:
    content = content.replace(old_imports, new_imports)
    print("Import added")
else:
    print("ERROR: Could not find topology import")
    exit(1)

# 2. Add config fields
old_config = "XDPInterface string"
new_config = """\tXDPInterface string

\t// NAS Monitor settings
\tNasMonitorEnabled  bool
\tNasMonitorInterval int  // seconds
\tNasMonitorTimeout  int  // seconds"""

if old_config in content:
    content = content.replace(old_config, new_config, 1)
    print("Config fields added")
else:
    print("ERROR: Could not find XDPInterface config")
    exit(1)

# 3. Add config loading
old_load = 'XDPInterface: getEnv("XDP_INTERFACE", "eth0"),'
new_load = """\t\tXDPInterface: getEnv("XDP_INTERFACE", "eth0"),

\t\t// NAS Monitor
\t\tNasMonitorEnabled:  getEnvBool("NAS_MONITOR_ENABLED", true),
\t\tNasMonitorInterval: getEnvInt("NAS_MONITOR_INTERVAL", 30),
\t\tNasMonitorTimeout:  getEnvInt("NAS_MONITOR_TIMEOUT", 3),"""

if old_load in content:
    content = content.replace(old_load, new_load, 1)
    print("Config loading added")
else:
    print("ERROR: Could not find XDP config loading")
    exit(1)

# 4. Add monitor startup after Network Sentinel section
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
    print("Monitor startup added")
else:
    print("ERROR: Could not find sentinel section")
    exit(1)

main_path.write_text(content)
print("Go engine main.go patched successfully!")
