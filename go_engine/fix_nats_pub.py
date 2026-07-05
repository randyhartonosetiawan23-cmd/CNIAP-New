"""Fix nats Publish call in monitor.go (1 return value, not 2)."""

from pathlib import Path

p = Path("/home/ict-sysadmin/cniap-project/go_engine/internal/nasmonitor/monitor.go")
c = p.read_text()

old = "_, err = m.nc.Publish(m.cfg.NATSSubject, body)"
new = "err = m.nc.Publish(m.cfg.NATSSubject, body)"

if old in c:
    c = c.replace(old, new, 1)
    p.write_text(c)
    print("Fixed: nats Publish call now uses 1 return value")
elif new in c:
    print("Already fixed")
else:
    print("ERROR: Could not find nats Publish call")
