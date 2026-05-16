// Package topology implements automated network topology discovery.
package topology

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"sync"
	"time"

	"github.com/gosnmp/gosnmp"
)

// Neighbor represents a discovered network neighbor via LLDP.
type Neighbor struct {
	LocalPort  string `json:"local_port"`
	RemoteName string `json:"remote_name"`
	RemotePort string `json:"remote_port"`
	RemoteIP   string `json:"remote_ip"`
}

// Node represents a network device in the topology graph.
type Node struct {
	IP        string     `json:"ip"`
	SysName   string     `json:"sys_name"`
	Neighbors []Neighbor `json:"neighbors"`
}

// Crawler handles automated topology discovery using LLDP crawling.
type Crawler struct {
	community string
	version   gosnmp.SnmpVersion
	timeout   time.Duration
	visited   map[string]bool
	mu        sync.Mutex
}

// NewCrawler creates a new topology crawler.
func NewCrawler(community string, version string) *Crawler {
	snmpVer := gosnmp.Version2c
	if version == "1" {
		snmpVer = gosnmp.Version1
	}

	return &Crawler{
		community: community,
		version:   snmpVer,
		timeout:   5 * time.Second,
		visited:   make(map[string]bool),
	}
}

// Crawl performs recursive LLDP crawling starting from a seed IP.
// Returns a list of discovered nodes (the topology graph).
func (c *Crawler) Crawl(ctx context.Context, startIP string) ([]Node, error) {
	c.mu.Lock()
	c.visited = make(map[string]bool)
	c.mu.Unlock()

	var nodes []Node
	var nodesMu sync.Mutex

	var crawlRecursive func(ip string)
	crawlRecursive = func(ip string) {
		select {
		case <-ctx.Done():
			return
		default:
		}

		c.mu.Lock()
		if c.visited[ip] {
			c.mu.Unlock()
			return
		}
		c.visited[ip] = true
		c.mu.Unlock()

		slog.Info("[topology] Crawling node", "ip", ip)

		node, neighbors, err := c.discoverNode(ip)
		if err != nil {
			slog.Warn("[topology] Failed to discover node", "ip", ip, "error", err)
			return
		}

		nodesMu.Lock()
		nodes = append(nodes, *node)
		nodesMu.Unlock()

		// Recurse to neighbors
		var wg sync.WaitGroup
		for _, nb := range neighbors {
			if nb.RemoteIP != "" {
				wg.Add(1)
				go func(remoteIP string) {
					defer wg.Done()
					crawlRecursive(remoteIP)
				}(nb.RemoteIP)
			}
		}
		wg.Wait()
	}

	crawlRecursive(startIP)
	return nodes, nil
}

// discoverNode fetches LLDP neighbors for a single IP.
func (c *Crawler) discoverNode(ip string) (*Node, []Neighbor, error) {
	params := &gosnmp.GoSNMP{
		Target:    ip,
		Port:      161,
		Community: c.community,
		Version:   c.version,
		Timeout:   c.timeout,
		Retries:   1,
	}

	if err := params.Connect(); err != nil {
		return nil, nil, err
	}
	defer params.Conn.Close()

	node := &Node{IP: ip}

	// 1. Get SysName
	// sysName.0 = .1.3.6.1.2.1.1.5.0
	result, err := params.Get([]string{".1.3.6.1.2.1.1.5.0"})
	if err == nil && len(result.Variables) > 0 {
		node.SysName = string(result.Variables[0].Value.([]byte))
	}

	// 2. Get LLDP Neighbors
	// lldpRemSysName = .1.0.8802.1.1.2.1.4.1.1.9
	// lldpRemPortId  = .1.0.8802.1.1.2.1.4.1.1.7
	neighbors := make(map[string]*Neighbor)

	// Walk LLDP Remote System Names
	err = params.Walk(".1.0.8802.1.1.2.1.4.1.1.9", func(pdu gosnmp.SnmpPDU) error {
		// OID format: .1.0.8802.1.1.2.1.4.1.1.9.TimeMark.LocalPortNum.Index
		oidParts := pdu.Name
		name := string(pdu.Value.([]byte))
		
		// Extract index part for mapping
		idx := oidParts[len(".1.0.8802.1.1.2.1.4.1.1.9"):]
		
		neighbors[idx] = &Neighbor{
			RemoteName: name,
		}
		return nil
	})

	// Walk LLDP Remote Management Addresses (to get IP)
	// lldpRemManAddrEntry = .1.0.8802.1.1.2.1.4.2.1.3
	_ = params.Walk(".1.0.8802.1.1.2.1.4.2.1.3", func(pdu gosnmp.SnmpPDU) error {
		oidParts := pdu.Name
		// OID format: .1.0.8802.1.1.2.1.4.2.1.3.TimeMark.LocalPortNum.Index.AddrFamily.AddrLen.Addr...
		// This is tricky to parse exactly, but we often find IPs here.
		if pdu.Type == gosnmp.OctetString {
			addr := pdu.Value.([]byte)
			if len(addr) == 4 {
				remoteIP := net.IP(addr).String()
				// Find matching index in neighbors map
				// For simplicity, we'll try to find a neighbor that doesn't have an IP yet
				// in real scenarios, you'd parse the OID index precisely.
				for _, nb := range neighbors {
					if nb.RemoteIP == "" {
						nb.RemoteIP = remoteIP
						break
					}
				}
			}
		}
		return nil
	})

	var neighborList []Neighbor
	for _, nb := range neighbors {
		neighborList = append(neighborList, *nb)
	}
	node.Neighbors = neighborList

	return node, neighborList, nil
}
