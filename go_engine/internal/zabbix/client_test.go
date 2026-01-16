package zabbix

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// =============================================================================
// Mock Server Helpers
// =============================================================================

func mockZabbixServer(t *testing.T, responses map[string]interface{}) *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req map[string]interface{}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Fatalf("Failed to decode request: %v", err)
		}

		method := req["method"].(string)
		response := map[string]interface{}{
			"jsonrpc": "2.0",
			"id":      1,
		}

		if result, ok := responses[method]; ok {
			response["result"] = result
		} else {
			response["error"] = map[string]interface{}{
				"code":    -32602,
				"message": "Unknown method",
				"data":    method,
			}
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}))
}

// =============================================================================
// Client Creation Tests
// =============================================================================

func TestNewClient_NoAuth(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{})
	defer server.Close()

	cfg := &Config{
		URL:     server.URL,
		Timeout: 5 * time.Second,
	}

	client, err := NewClient(cfg)
	if err != nil {
		t.Fatalf("Failed to create client: %v", err)
	}

	if client.authToken != "" {
		t.Error("Expected empty authToken for no auth")
	}
}

func TestNewClient_WithAuth(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"user.login": "mock-auth-token-12345",
	})
	defer server.Close()

	cfg := &Config{
		URL:      server.URL,
		Username: "Admin",
		Password: "zabbix",
		Timeout:  5 * time.Second,
	}

	client, err := NewClient(cfg)
	if err != nil {
		t.Fatalf("Failed to create client: %v", err)
	}

	if client.authToken != "mock-auth-token-12345" {
		t.Errorf("Expected authToken='mock-auth-token-12345', got '%s'", client.authToken)
	}
}

func TestNewClient_AuthFailure(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		response := map[string]interface{}{
			"jsonrpc": "2.0",
			"id":      1,
			"error": map[string]interface{}{
				"code":    -32602,
				"message": "Invalid params",
				"data":    "Login name or password is incorrect.",
			},
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}))
	defer server.Close()

	cfg := &Config{
		URL:      server.URL,
		Username: "wrong",
		Password: "wrong",
	}

	_, err := NewClient(cfg)
	if err == nil {
		t.Error("Expected error for invalid credentials")
	}
}

// =============================================================================
// Host Operations Tests
// =============================================================================

func TestCreateHost_Success(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"host.create": map[string]interface{}{
			"hostids": []interface{}{"10123"},
		},
	})
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	host := &Host{
		Host: "test-router",
		Name: "Test Router",
		Groups: []Group{
			{GroupID: "2"},
		},
	}

	hostID, err := client.CreateHost(host)
	if err != nil {
		t.Fatalf("CreateHost failed: %v", err)
	}

	if hostID != "10123" {
		t.Errorf("Expected hostID='10123', got '%s'", hostID)
	}
}

func TestGetHosts_WithFilter(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"host.get": []interface{}{
			map[string]interface{}{
				"hostid": "10001",
				"host":   "router1",
				"name":   "Router 1",
			},
			map[string]interface{}{
				"hostid": "10002",
				"host":   "router2",
				"name":   "Router 2",
			},
		},
	})
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	hosts, err := client.GetHosts(map[string]interface{}{
		"host": "router",
	})
	if err != nil {
		t.Fatalf("GetHosts failed: %v", err)
	}

	if len(hosts) != 2 {
		t.Errorf("Expected 2 hosts, got %d", len(hosts))
	}
}

func TestGetHosts_Empty(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"host.get": []interface{}{},
	})
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	hosts, err := client.GetHosts(nil)
	if err != nil {
		t.Fatalf("GetHosts failed: %v", err)
	}

	if len(hosts) != 0 {
		t.Errorf("Expected 0 hosts, got %d", len(hosts))
	}
}

// =============================================================================
// Host Group Tests
// =============================================================================

func TestGetHostGroups(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"hostgroup.get": []interface{}{
			map[string]interface{}{
				"groupid": "1",
				"name":    "Templates",
			},
			map[string]interface{}{
				"groupid": "2",
				"name":    "Linux servers",
			},
		},
	})
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	groups, err := client.GetHostGroups()
	if err != nil {
		t.Fatalf("GetHostGroups failed: %v", err)
	}

	if len(groups) != 2 {
		t.Errorf("Expected 2 groups, got %d", len(groups))
	}
}

func TestCreateHostGroup(t *testing.T) {
	server := mockZabbixServer(t, map[string]interface{}{
		"hostgroup.create": map[string]interface{}{
			"groupids": []interface{}{"50"},
		},
	})
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	groupID, err := client.CreateHostGroup("New Group")
	if err != nil {
		t.Fatalf("CreateHostGroup failed: %v", err)
	}

	if groupID != "50" {
		t.Errorf("Expected groupID='50', got '%s'", groupID)
	}
}

// =============================================================================
// Error Handling Tests
// =============================================================================

func TestCall_ErrorResponse(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		response := map[string]interface{}{
			"jsonrpc": "2.0",
			"id":      1,
			"error": map[string]interface{}{
				"code":    -32602,
				"message": "Invalid params",
				"data":    "Host already exists",
			},
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(response)
	}))
	defer server.Close()

	client := &Client{
		baseURL:    server.URL + "/api_jsonrpc.php",
		httpClient: &http.Client{Timeout: 5 * time.Second},
	}

	_, err := client.call("host.create", map[string]interface{}{})
	if err == nil {
		t.Error("Expected error for Zabbix error response")
	}
}

// =============================================================================
// Struct Tests
// =============================================================================

func TestHost_Struct(t *testing.T) {
	host := Host{
		HostID: "10001",
		Host:   "router1",
		Name:   "Router 1",
		Groups: []Group{{GroupID: "2"}},
		Interfaces: []Interface{
			{Type: 2, Main: 1, UseIP: 1, IP: "192.168.1.1", Port: "161"},
		},
	}

	if host.HostID != "10001" {
		t.Errorf("Expected HostID='10001', got '%s'", host.HostID)
	}
	if host.Host != "router1" {
		t.Errorf("Expected Host='router1', got '%s'", host.Host)
	}
	if host.Name != "Router 1" {
		t.Errorf("Expected Name='Router 1', got '%s'", host.Name)
	}
	if len(host.Groups) != 1 {
		t.Errorf("Expected 1 group, got %d", len(host.Groups))
	}
	if len(host.Interfaces) != 1 {
		t.Errorf("Expected 1 interface, got %d", len(host.Interfaces))
	}
}
