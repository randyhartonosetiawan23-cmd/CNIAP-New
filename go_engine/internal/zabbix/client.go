// Package zabbix provides Zabbix API client for host synchronization
//
// Responsibilities:
//   - Zabbix API authentication
//   - Host/hostgroup sync from NMS to Zabbix
//   - Template assignment
//
// Integration:
//   - Receives sync requests from RabbitMQ (go.zabbix.sync)
//   - Reports results to Redis
package zabbix

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Client represents a Zabbix API client
type Client struct {
	baseURL    string
	username   string
	password   string
	authToken  string
	httpClient *http.Client
}

// Config holds Zabbix client configuration
type Config struct {
	URL      string
	Username string
	Password string
	Timeout  time.Duration
	// HostName is the Zabbix host name used when pushing metrics for this engine.
	// Defaults to "GoAutomationEngine" if empty.
	HostName string
}

// NewClient creates a new Zabbix API client
func NewClient(cfg *Config) (*Client, error) {
	if cfg.Timeout == 0 {
		cfg.Timeout = 30 * time.Second
	}

	client := &Client{
		baseURL:  cfg.URL + "/api_jsonrpc.php",
		username: cfg.Username,
		password: cfg.Password,
		httpClient: &http.Client{
			Timeout: cfg.Timeout,
		},
	}

	// Authenticate if credentials provided
	if cfg.Username != "" && cfg.Password != "" {
		token, err := client.authenticate(cfg.Username, cfg.Password)
		if err != nil {
			return nil, fmt.Errorf("zabbix auth: %w", err)
		}
		client.authToken = token
	}

	return client, nil
}

// authenticate gets auth token from Zabbix
func (c *Client) authenticate(username, password string) (string, error) {
	resp, err := c.call("user.login", map[string]string{
		"username": username,
		"password": password,
	})
	if err != nil {
		return "", err
	}

	token, ok := resp.(string)
	if !ok {
		return "", fmt.Errorf("unexpected auth response type")
	}
	return token, nil
}

// call makes a JSON-RPC call to Zabbix API
func (c *Client) call(method string, params any) (any, error) {
	reqBody := map[string]any{
		"jsonrpc": "2.0",
		"method":  method,
		"params":  params,
		"id":      1,
	}

	if c.authToken != "" {
		// reqBody["auth"] = c.authToken // Deprecated in Zabbix 7.0 for API requests
		// Keeping structure for future auth logic if needed
		_ = c.authToken
	}

	body, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}

	req, err := http.NewRequest("POST", c.baseURL, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json-rpc")
	if c.authToken != "" {
		req.Header.Set("Authorization", "Bearer "+c.authToken)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("http request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}

	var result struct {
		Result any `json:"result"`
		Error  *struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
			Data    string `json:"data"`
		} `json:"error"`
	}

	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, fmt.Errorf("unmarshal response: %w", err)
	}

	if result.Error != nil {
		// Session terminated, re-login, please. (Code -32602)
		// Or other session related errors (Code -32611 for some versions)
		if (result.Error.Code == -32602 || result.Error.Code == -32611) && c.username != "" && method != "user.login" {
			newToken, err := c.authenticate(c.username, c.password)
			if err == nil {
				c.authToken = newToken
				// Recursive call once
				return c.call(method, params)
			}
		}
		return nil, fmt.Errorf("zabbix error %d: %s - %s",
			result.Error.Code, result.Error.Message, result.Error.Data)
	}

	return result.Result, nil
}

// Host represents a Zabbix host
type Host struct {
	HostID     string      `json:"hostid,omitempty"`
	Host       string      `json:"host"`
	Name       string      `json:"name"`
	Groups     []Group     `json:"groups,omitempty"`
	Templates  []string    `json:"templates,omitempty"`
	Interfaces []Interface `json:"interfaces,omitempty"`
	Macros     []Macro     `json:"macros,omitempty"`
}

// Macro represents a Zabbix user macro
type Macro struct {
	Macro string `json:"macro"`
	Value string `json:"value"`
}

// Group represents a Zabbix host group
type Group struct {
	GroupID string `json:"groupid,omitempty"`
	Name    string `json:"name,omitempty"`
}

// Interface represents a Zabbix host interface
type Interface struct {
	InterfaceID string         `json:"interfaceid,omitempty"`
	Type        int            `json:"type"` // 1=agent, 2=SNMP, 3=IPMI, 4=JMX
	Main        int            `json:"main"`
	UseIP       int            `json:"useip"`
	IP          string         `json:"ip"`
	DNS         string         `json:"dns"`
	Port        string         `json:"port"`
	Details     map[string]any `json:"details,omitempty"` // [2026-05-16] Added for SNMPv3
}

// Item represents a Zabbix item
type Item struct {
	ItemID    string `json:"itemid"`
	Key       string `json:"key_"`
	Name      string `json:"name"`
	LastValue string `json:"lastvalue"`
	ValueType int    `json:"value_type"` // 0 - float, 1 - character, 2 - log, 3 - unsigned, 4 - text
}

// CreateHost creates a new host in Zabbix
func (c *Client) CreateHost(host *Host) (string, error) {
	params := map[string]any{
		"host":   host.Host,
		"name":   host.Name,
		"groups": host.Groups,
	}

	if len(host.Interfaces) > 0 {
		params["interfaces"] = host.Interfaces
	}

	if len(host.Macros) > 0 {
		params["macros"] = host.Macros
	}

	// [2026-05-16] Templates support for host.create
	if len(host.Templates) > 0 {
		templates := make([]map[string]string, 0, len(host.Templates))
		for _, tplID := range host.Templates {
			templates = append(templates, map[string]string{"templateid": tplID})
		}
		params["templates"] = templates
	}

	result, err := c.call("host.create", params)
	if err != nil {
		return "", err
	}

	// Parse hostid from response
	resultMap, ok := result.(map[string]any)
	if !ok {
		return "", fmt.Errorf("unexpected create response")
	}

	hostids, ok := resultMap["hostids"].([]any)
	if !ok || len(hostids) == 0 {
		return "", fmt.Errorf("no hostid in response")
	}

	return hostids[0].(string), nil
}

// GetHosts retrieves hosts matching filter
func (c *Client) GetHosts(filter map[string]any) ([]Host, error) {
	params := map[string]any{
		"output":           "extend",
		"selectGroups":     "extend",
		"selectInterfaces": "extend",
	}

	if filter != nil {
		params["filter"] = filter
	}

	result, err := c.call("host.get", params)
	if err != nil {
		return nil, err
	}

	// Parse hosts from response
	hostsRaw, ok := result.([]any)
	if !ok {
		return nil, nil
	}

	hosts := make([]Host, 0, len(hostsRaw))
	for _, h := range hostsRaw {
		hostData, _ := json.Marshal(h)
		var host Host
		_ = json.Unmarshal(hostData, &host)
		hosts = append(hosts, host)
	}

	return hosts, nil
}

// GetHostGroups retrieves all host groups
func (c *Client) GetHostGroups() ([]Group, error) {
	result, err := c.call("hostgroup.get", map[string]any{
		"output": "extend",
	})
	if err != nil {
		return nil, err
	}

	groupsRaw, ok := result.([]any)
	if !ok {
		return nil, nil
	}

	groups := make([]Group, 0, len(groupsRaw))
	for _, g := range groupsRaw {
		groupData, _ := json.Marshal(g)
		var group Group
		_ = json.Unmarshal(groupData, &group)
		groups = append(groups, group)
	}

	return groups, nil
}

// CreateHostGroup creates a new host group
func (c *Client) CreateHostGroup(name string) (string, error) {
	result, err := c.call("hostgroup.create", map[string]any{
		"name": name,
	})
	if err != nil {
		return "", err
	}

	resultMap, ok := result.(map[string]any)
	if !ok {
		return "", fmt.Errorf("unexpected create response")
	}

	groupids, ok := resultMap["groupids"].([]any)
	if !ok || len(groupids) == 0 {
		return "", fmt.Errorf("no groupid in response")
	}

	return groupids[0].(string), nil
}

// UpdateHost updates an existing host
func (c *Client) UpdateHost(hostID string, updates map[string]any) error {
	params := updates
	params["hostid"] = hostID

	_, err := c.call("host.update", params)
	return err
}

// DeleteHost deletes a host
func (c *Client) DeleteHost(hostID string) error {
	_, err := c.call("host.delete", []string{hostID})
	return err
}

// DisableHost disables a host (status=1)
func (c *Client) DisableHost(hostID string) error {
	return c.UpdateHost(hostID, map[string]any{
		"status": 1, // 0=monitored, 1=unmonitored
	})
}

// PushHistory sends multiple item values to Zabbix using history.push (Zabbix 7.0+)
func (c *Client) PushHistory(ctx context.Context, data []HistoryValue) (any, error) {
	return c.call("history.push", data)
}

// HistoryValue represents a single value to push to Zabbix
type HistoryValue struct {
	Host  string `json:"host"`
	Key   string `json:"key"`
	Value any    `json:"value"`
}

// GetProblems retrieves active problems
func (c *Client) GetProblems(params map[string]any) (any, error) {
	return c.call("problem.get", params)
}

// GetHostByIP retrieves a single host by its interface IP
func (c *Client) GetHostByIP(ip string) (*Host, error) {
	params := map[string]any{
		"output": "extend",
		"filter": map[string]any{
			"ip": []string{ip},
		},
		"selectInterfaces": "extend",
	}

	result, err := c.call("hostinterface.get", params)
	if err != nil {
		return nil, err
	}

	interfaces, ok := result.([]any)
	if !ok || len(interfaces) == 0 {
		return nil, nil
	}

	// Get hostid from the first interface
	iface, ok := interfaces[0].(map[string]any)
	if !ok {
		return nil, nil
	}

	hostID, ok := iface["hostid"].(string)
	if !ok {
		return nil, nil
	}

	// Get full host data
	hosts, err := c.GetHosts(map[string]any{"hostid": hostID})
	if err != nil || len(hosts) == 0 {
		return nil, err
	}

	return &hosts[0], nil
}

// GetItems retrieves all items for a specific host
func (c *Client) GetItems(hostID string) ([]Item, error) {
	params := map[string]any{
		"output":  []string{"itemid", "name", "key_", "lastvalue", "value_type"},
		"hostids": hostID,
		"filter": map[string]any{
			"status": 0, // Enabled items only
		},
	}

	result, err := c.call("item.get", params)
	if err != nil {
		return nil, err
	}

	itemsRaw, ok := result.([]any)
	if !ok {
		return nil, nil
	}

	items := make([]Item, 0, len(itemsRaw))
	for _, it := range itemsRaw {
		itemData, _ := json.Marshal(it)
		var item Item
		_ = json.Unmarshal(itemData, &item)
		items = append(items, item)
	}

	return items, nil
}
