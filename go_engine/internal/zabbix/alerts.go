package zabbix

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"time"
)

// Alert represents an active Zabbix problem
type Alert struct {
	EventID      string `json:"event_id"`
	ObjectID     string `json:"object_id"` // Trigger ID
	Name         string `json:"name"`      // Trigger Name
	Severity     int    `json:"severity"`  // 0-5
	Acknowledged bool   `json:"acknowledged"`
	Clock        int64  `json:"clock"`
	Host         string `json:"host"`
	HostID       string `json:"host_id"`
}

// FetchActiveAlerts retrieves active problems from Zabbix
func (c *Client) FetchActiveAlerts(ctx context.Context) ([]Alert, error) {
	// Params for problem.get
	// NOTE: selectHosts is NOT a valid parameter for problem.get in Zabbix 7.0+
	// Host information must be retrieved separately via event.get or trigger.get
	params := map[string]any{
		"output":     "extend",
		"selectTags": "extend", // Get problem tags for context
		"recent":     true,     // Include recently resolved (boolean, not string)
		"sortfield":  []string{"eventid"},
		"sortorder":  "DESC",
		"limit":      1000,
		"source":     0, // 0 = trigger-based problems only
		"object":     0, // 0 = triggers
		"suppressed": false,
	}

	result, err := c.GetProblems(params)
	if err != nil {
		return nil, fmt.Errorf("fetch problems: %w", err)
	}

	problemsRaw, ok := result.([]any)
	if !ok {
		return nil, fmt.Errorf("unexpected problem response format")
	}

	var alerts []Alert
	for _, p := range problemsRaw {
		data, _ := json.Marshal(p)

		// Intermediate struct - using Tags instead of deprecated selectHosts
		var rawProblem struct {
			EventID      string `json:"eventid"`
			ObjectID     string `json:"objectid"`
			Name         string `json:"name"`
			Severity     string `json:"severity"`     // returned as string
			Acknowledged string `json:"acknowledged"` // "0" or "1"
			Clock        string `json:"clock"`
			OpData       string `json:"opdata"` // Operational data
			Tags         []struct {
				Tag   string `json:"tag"`
				Value string `json:"value"`
			} `json:"tags"`
		}

		if err := json.Unmarshal(data, &rawProblem); err != nil {
			log.Printf("[zabbix] Failed to unmarshal problem: %v", err)
			continue
		}

		severity, _ := strconv.Atoi(rawProblem.Severity)
		clock, _ := strconv.ParseInt(rawProblem.Clock, 10, 64)
		acknowledged := rawProblem.Acknowledged == "1"

		// Extract host info from tags if available
		hostName := "Unknown"
		hostID := ""
		for _, tag := range rawProblem.Tags {
			switch tag.Tag {
			case "host":
				hostName = tag.Value
			case "hostid":
				hostID = tag.Value
			}
		}

		// Fallback: if host info was not in tags, look it up via trigger.get.
		// This handles Zabbix setups that don't tag problems with host names.
		if hostName == "Unknown" || hostID == "" {
			if h, hid := c.fetchHostByTriggerID(ctx, rawProblem.ObjectID); h != "" {
				hostName = h
				if hostID == "" {
					hostID = hid
				}
			}
		}

		alerts = append(alerts, Alert{
			EventID:      rawProblem.EventID,
			ObjectID:     rawProblem.ObjectID,
			Name:         rawProblem.Name,
			Severity:     severity,
			Acknowledged: acknowledged,
			Clock:        clock,
			Host:         hostName,
			HostID:       hostID,
		})
	}

	return alerts, nil
}

// PollAlerts continuously polls Zabbix for alerts and sends them to a channel
func (c *Client) PollAlerts(ctx context.Context, interval time.Duration, alertsChan chan<- []Alert) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			alerts, err := c.FetchActiveAlerts(ctx)
			if err != nil {
				log.Printf("[zabbix] Error polling alerts: %v", err)
				continue
			}

			if len(alerts) > 0 {
				select {
				case alertsChan <- alerts:
				default:
					log.Printf("[zabbix] Alert channel full, dropping update")
				}
			}
		}
	}
}

// fetchHostByTriggerID is a fallback that calls trigger.get to retrieve the
// host name/ID for a trigger when tag-based lookup yields no result.
// Returns ("", "") on any error or if no hosts are associated.
func (c *Client) fetchHostByTriggerID(ctx context.Context, triggerID string) (hostName, hostID string) {
	_ = ctx // context reserved for future HTTP timeout use

	params := map[string]any{
		"triggerids":  []string{triggerID},
		"selectHosts": "extend",
		"output":      []string{"triggerid", "description"},
	}

	result, err := c.call("trigger.get", params)
	if err != nil {
		log.Printf("[zabbix] fetchHostByTriggerID(%s) failed: %v", triggerID, err)
		return "", ""
	}

	triggersRaw, ok := result.([]any)
	if !ok || len(triggersRaw) == 0 {
		return "", ""
	}

	data, _ := json.Marshal(triggersRaw[0])
	var trigger struct {
		Hosts []struct {
			HostID string `json:"hostid"`
			Host   string `json:"host"`
		} `json:"hosts"`
	}
	if err := json.Unmarshal(data, &trigger); err != nil || len(trigger.Hosts) == 0 {
		return "", ""
	}

	return trigger.Hosts[0].Host, trigger.Hosts[0].HostID
}
