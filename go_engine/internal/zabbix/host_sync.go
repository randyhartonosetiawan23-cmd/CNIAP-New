package zabbix

import (
	"context"
	"fmt"
	"log"
)

// NAS represents a Network Access Server device to be synced
type NAS struct {
	ID          int64
	Name        string
	Description string
	IPAddress   string
	SiteName    string
	TemplateID  string // Zabbix Template ID
}

// SyncResult holds the result of a sync operation
type SyncResult struct {
	Created int
	Updated int
	Deleted int
	Errors  []error
}

// SyncHosts synchronizes CNIAP NAS devices to Zabbix
func (c *Client) SyncHosts(ctx context.Context, devices []NAS) (*SyncResult, error) {
	result := &SyncResult{}

	// 1. Ensure CNIAP host group exists
	groupName := "CNIAP-NAS"
	groups, err := c.GetHostGroups()
	if err != nil {
		return nil, fmt.Errorf("failed to get host groups: %w", err)
	}

	var groupID string
	for _, g := range groups {
		if g.Name == groupName {
			groupID = g.GroupID
			break
		}
	}

	if groupID == "" {
		log.Printf("[zabbix] Creating host group: %s", groupName)
		id, err := c.CreateHostGroup(groupName)
		if err != nil {
			return nil, fmt.Errorf("failed to create host group: %w", err)
		}
		groupID = id
	}

	// 2. Get existing Zabbix hosts in this group
	existingHosts, err := c.GetHosts(map[string]interface{}{
		"groupids": groupID,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to get existing hosts: %w", err)
	}

	// Map existing hosts by name for easy lookup
	hostMap := make(map[string]Host)
	for _, h := range existingHosts {
		hostMap[h.Host] = h
	}

	// 3. Process devices (Create/Update)
	processedHosts := make(map[string]bool)

	for _, dev := range devices {
		processedHosts[dev.Name] = true

		existing, exists := hostMap[dev.Name]
		if !exists {
			// Create new host
			log.Printf("[zabbix] Creating host: %s (%s)", dev.Name, dev.IPAddress)

			newHost := &Host{
				Host:   dev.Name,
				Name:   dev.Description, // Visible name
				Groups: []Group{{GroupID: groupID}},
				Interfaces: []Interface{
					{
						Type:  2, // SNMP
						Main:  1,
						UseIP: 1,
						IP:    dev.IPAddress,
						DNS:   "",
						Port:  "161",
					},
				},
			}

			if dev.TemplateID != "" {
				newHost.Templates = []string{dev.TemplateID}
			}

			if _, err := c.CreateHost(newHost); err != nil {
				result.Errors = append(result.Errors, fmt.Errorf("create %s: %w", dev.Name, err))
			} else {
				result.Created++
			}
		} else {
			// Check for updates (IP, Name, etc)
			needsUpdate := false

			// Simple check: Visible Name or IP
			if existing.Name != dev.Description {
				needsUpdate = true
			}

			// Check Interface IP (assuming first interface is main)
			if len(existing.Interfaces) > 0 && existing.Interfaces[0].IP != dev.IPAddress {
				needsUpdate = true
			}

			if needsUpdate {
				log.Printf("[zabbix] Updating host: %s", dev.Name)
				updates := map[string]interface{}{
					"name": dev.Description,
				}
				// Update interface IP if changed
				if len(existing.Interfaces) > 0 && existing.Interfaces[0].IP != dev.IPAddress {
					updates["interfaces"] = []Interface{{
						Type:  2, // SNMP
						Main:  1,
						UseIP: 1,
						IP:    dev.IPAddress,
						Port:  "161",
					}}
				}
				if err := c.UpdateHost(existing.HostID, updates); err != nil {
					result.Errors = append(result.Errors, fmt.Errorf("update %s: %w", dev.Name, err))
				} else {
					result.Updated++
				}
			}
		}
	}

	// 4. Disable/Delete removed devices
	for name, h := range hostMap {
		if !processedHosts[name] {
			log.Printf("[zabbix] Host no longer in CNIAP, disabling: %s (hostid: %s)", name, h.HostID)
			if err := c.DisableHost(h.HostID); err != nil {
				result.Errors = append(result.Errors, fmt.Errorf("disable %s: %w", name, err))
			} else {
				result.Deleted++
			}
		}
	}

	return result, nil
}
