# Hardware Acceleration with eBPF/XDP

**Status:** Accepted

**Date:** 2026-12-10

**Deciders:** Randy Hartono Setiawan, Security Team

**Technical Story:** DDoS mitigation and high-performance packet filtering

## Context and Problem Statement

Campus network faces increasing DDoS attacks (SYN floods, UDP amplification). Traditional userspace firewalls (iptables) create CPU bottlenecks at ~50k PPS, leaving infrastructure vulnerable.

We needed sub-millisecond packet filtering that:
- Operates at kernel level (before network stack)
- Scales to 100k+ packets/second
- Integrates with existing Go automation engine

## Decision Drivers

* **Performance:** Current iptables solution maxes out at 50k PPS
* **Security:** Zero Trust requires "default deny" enforcement
* **Latency:** Sub-millisecond response time for CoA (Change of Authorization)
* **Cost:** Must run on commodity hardware (no specialized appliances)
* **Maintainability:** Avoid kernel module development

## Considered Options

* **Option 1:** eBPF/XDP with Go (cilium/ebpf library)
* **Option 2:** Hardware firewall appliance (Fortinet, Palo Alto)
* **Option 3:** DPDK (Data Plane Development Kit)
* **Option 4:** Enhanced iptables with nftables

## Decision Outcome

Chosen option: **"eBPF/XDP with Go"**, because:
- Runs in-kernel with no module development required
- Go engine can dynamically load/update XDP programs
- Proven performance (Cloudflare uses XDP for DDoS mitigation)
- Open source, no vendor lock-in

### Technical Implementation

```go
// Go Engine loads XDP program into NIC
spec.LoadAndAssign(&objs, nil)
link, err := link.AttachXDP(link.XDPOptions{
    Program:   objs.XdpFilter,
    Interface: iface.Index,
    Flags:     link.XDPGenericMode,
})
```

XDP program filters packets at NIC driver level, achieving:
- **Throughput:** 1M+ PPS on 10G NIC
- **Latency:** ~1-5 microseconds per packet
- **CPU Usage:** <10% at peak load

### Positive Consequences

* **Performance:** 20x improvement over iptables (50k → 1M+ PPS)
* **Security:** Kernel-level protection before packets reach userspace
* **Flexibility:** Dynamic policy updates without reboot
* **Cost:** No hardware purchase required

### Negative Consequences

* **Complexity:** eBPF learning curve for team
* **Kernel Dependency:** Requires Linux kernel 4.18+
* **Debugging:** Limited debugging tools compared to userspace
* **Portability:** Linux-only (not an issue for campus deployment)

## Pros and Cons of the Options

### eBPF/XDP

* ✅ Industry-proven (Cloudflare, Facebook, Netflix)
* ✅ In-kernel performance with userspace safety
* ✅ Dynamic reconfiguration
* ❌ Requires kernel expertise
* ❌ Linux-only

### Hardware Firewall

* ✅ Vendor support and GUI
* ✅ Dedicated hardware
* ❌ Expensive ($50k+ for 10G throughput)
* ❌ Vendor lock-in
* ❌ Fixed capacity

### DPDK

* ✅ Maximum performance
* ❌ Bypasses kernel completely (operational complexity)
* ❌ Requires dedicated CPU cores
* ❌ Not suitable for general-purpose server

### nftables

* ✅ Simpler than XDP
* ❌ Still userspace (kernel network stack overhead)
* ❌ Cannot meet 100k+ PPS requirement

## Links

* [XDP Tutorial](https://github.com/xdp-project/xdp-tutorial)
* [Cilium eBPF Library](https://github.com/cilium/ebpf)
* [Cloudflare DDoS white paper](https://blog.cloudflare.com/programmable-packet-filtering-with-magic-firewall/)
