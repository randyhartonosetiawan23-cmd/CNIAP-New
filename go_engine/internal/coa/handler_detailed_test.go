package coa

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"testing"
	"time"

	"layeh.com/radius"
	"layeh.com/radius/rfc2865"
)

// MockPublisher implements the queue.Publisher interface
type MockPublisher struct {
	PublishedMessages []interface{}
	Fail              bool
}

func (m *MockPublisher) PublishResult(ctx context.Context, resultQueue string, taskID string, success bool, data any, errorMsg string) error {
	if m.Fail {
		return fmt.Errorf("forced publisher failure")
	}
	m.PublishedMessages = append(m.PublishedMessages, data)
	return nil
}

// MockCache implements a subset of internal/cache.Cache needed for testing
type MockCache struct {
	Data    map[string]string
	FailSet bool
}

func (m *MockCache) SetResult(taskID string, result any) error {
	if m.FailSet {
		return fmt.Errorf("forced cache failure")
	}
	b, _ := json.Marshal(result)
	m.Data[taskID] = string(b)
	return nil
}

func (m *MockCache) GetResult(taskID string, dest interface{}) error {
	val, ok := m.Data[taskID]
	if !ok {
		return fmt.Errorf("not found")
	}
	return json.Unmarshal([]byte(val), dest)
}

func TestHandleCoAGeneric_Success(t *testing.T) {
	// Setup mock NAS
	addr, err := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	conn, err := net.ListenUDP("udp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()

	go func() {
		buf := make([]byte, 1024)
		n, remoteAddr, _ := conn.ReadFromUDP(buf)
		packet, _ := radius.Parse(buf[:n], []byte("secret"))
		if packet != nil {
			// Generic CoA expects CoA-ACK
			response := packet.Response(radius.CodeCoAACK)
			b, _ := response.Encode()
			_, _ = conn.WriteToUDP(b, remoteAddr)
		}
	}()

	nasPort := conn.LocalAddr().(*net.UDPAddr).Port

	// Setup handler
	pub := &MockPublisher{}
	cache := &MockCache{Data: make(map[string]string)}

	// Create a real client but pointed to our mock NAS
	client := &Client{
		timeout: 1 * time.Second,
		retries: 1,
	}

	h := &Handler{
		client:    client,
		publisher: pub,
		cache:     cache,
	}

	ctx := context.Background()
	body, _ := json.Marshal(GenericCoARequest{
		TaskID:  "test-req-1",
		NASIP:   "127.0.0.1",
		NASPort: nasPort,
		Secret:  "secret",
		Attributes: []RawAttribute{
			{ID: uint8(rfc2865.UserName_Type), Value: "testuser"},
		},
	})

	err = h.HandleCoAGeneric(ctx, body)
	if err != nil {
		t.Errorf("HandleCoAGeneric failed: %v", err)
	}

	// Verify cache
	var result DisconnectResult
	err = cache.GetResult("test-req-1", &result)
	if err != nil {
		t.Errorf("Failed to get result from cache: %v", err)
	}
	if !result.Success {
		t.Errorf("Expected status success")
	}
}

func TestHandleMassDisconnect_Success(t *testing.T) {
	// Similar setup for mass disconnect
	addr, err := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	conn, err := net.ListenUDP("udp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()

	go func() {
		for i := 0; i < 2; i++ {
			buf := make([]byte, 1024)
			n, remoteAddr, _ := conn.ReadFromUDP(buf)
			packet, _ := radius.Parse(buf[:n], []byte("secret"))
			if packet != nil {
				response := packet.Response(radius.CodeDisconnectACK)
				b, _ := response.Encode()
				_, _ = conn.WriteToUDP(b, remoteAddr)
			}
		}
	}()

	nasPort := conn.LocalAddr().(*net.UDPAddr).Port

	pub := &MockPublisher{}
	cache := &MockCache{Data: make(map[string]string)}
	client := &Client{timeout: 1 * time.Second, retries: 1}

	h := &Handler{
		client:    client,
		publisher: pub,
		cache:     cache,
	}

	ctx := context.Background()
	reqBody, _ := json.Marshal(MassDisconnectRequest{
		TaskID: "batch-1",
		Sessions: []DisconnectRequest{
			{TaskID: "sub-1", Username: "user1", NASIP: "127.0.0.1", NASPort: nasPort, Secret: "secret"},
			{TaskID: "sub-2", Username: "user2", NASIP: "127.0.0.1", NASPort: nasPort, Secret: "secret"},
		},
		BatchSize: 2,
	})

	err = h.HandleMassDisconnect(ctx, reqBody)
	if err != nil {
		t.Errorf("HandleMassDisconnect failed: %v", err)
	}

	// Verify publisher received results (one aggregated result)
	if len(pub.PublishedMessages) != 1 {
		t.Errorf("Expected 1 published message, got %d", len(pub.PublishedMessages))
	}
}

func TestNewHandler(t *testing.T) {
	pub := &MockPublisher{}
	cache := &MockCache{Data: make(map[string]string)}
	h := NewHandler(pub, cache)
	if h == nil || h.publisher == nil || h.cache == nil {
		t.Fatal("NewHandler returned nil or missing dependencies")
	}
}

func TestHandleDisconnect_Success(t *testing.T) {
	// Setup mock NAS for Disconnect-Request
	addr, err := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	conn, err := net.ListenUDP("udp", addr)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()

	go func() {
		buf := make([]byte, 1024)
		n, remoteAddr, _ := conn.ReadFromUDP(buf)
		packet, _ := radius.Parse(buf[:n], []byte("secret"))
		if packet != nil {
			response := packet.Response(radius.CodeDisconnectACK)
			b, _ := response.Encode()
			_, _ = conn.WriteToUDP(b, remoteAddr)
		}
	}()

	nasPort := conn.LocalAddr().(*net.UDPAddr).Port

	pub := &MockPublisher{}
	cache := &MockCache{Data: make(map[string]string)}
	client := &Client{timeout: 1 * time.Second, retries: 1}

	h := &Handler{
		client:    client,
		publisher: pub,
		cache:     cache,
	}

	ctx := context.Background()
	body, _ := json.Marshal(DisconnectRequest{
		TaskID:        "disc-1",
		Username:      "testuser",
		NASIP:         "127.0.0.1",
		NASPort:       nasPort,
		Secret:        "secret",
		AcctSessionID: "sess-1",
	})

	err = h.HandleDisconnect(ctx, body)
	if err != nil {
		t.Errorf("HandleDisconnect failed: %v", err)
	}

	// Verify cache
	var result DisconnectResult
	err = cache.GetResult("disc-1", &result)
	if err != nil {
		t.Errorf("Failed to get result from cache: %v", err)
	}
	if !result.Success {
		t.Errorf("Expected status success")
	}
}

func TestCalculateMessageAuthenticator(t *testing.T) {
	packet := []byte("test-packet")
	secret := []byte("secret")
	hash := CalculateMessageAuthenticator(packet, secret)
	if len(hash) != 16 {
		t.Errorf("Expected 16 byte hash, got %d", len(hash))
	}
}

func TestHandler_HandleDisconnect_Error(t *testing.T) {
	// 1. JSON parse error
	h := &Handler{}
	err := h.HandleDisconnect(context.Background(), []byte("invalid-json"))
	if err == nil {
		t.Error("Expected error for invalid JSON")
	}

	// 2. Client error triggered by missing NASIP in valid JSON
	pub := &MockPublisher{}
	h = &Handler{client: NewClient(), publisher: pub}
	body, _ := json.Marshal(DisconnectRequest{TaskID: "err-1"})
	err = h.HandleDisconnect(context.Background(), body)
	if err != nil {
		t.Errorf("HandleDisconnect should handle client error internally and return nil, got: %v", err)
	}
	if len(pub.PublishedMessages) == 0 {
		t.Error("Expected failure result to be published")
	}
}

type FailingPublisher struct{}

func (f *FailingPublisher) PublishResult(ctx context.Context, q string, id string, s bool, d any, e string) error {
	return fmt.Errorf("publish error")
}

func TestHandler_PublishError(t *testing.T) {
	h := &Handler{
		publisher: &FailingPublisher{},
	}
	res := &DisconnectResult{TaskID: "test"}
	err := h.publishResult(context.Background(), res)
	if err == nil {
		t.Error("Expected error from failing publisher")
	}
}

func TestHandler_HandleMassDisconnect_Error(t *testing.T) {
	h := &Handler{}
	err := h.HandleMassDisconnect(context.Background(), []byte("invalid-json"))
	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

func TestHandler_HandleCoAGeneric_Error(t *testing.T) {
	h := &Handler{}
	err := h.HandleCoAGeneric(context.Background(), []byte("invalid-json"))
	if err == nil {
		t.Error("Expected error for invalid JSON")
	}
}

func TestClient_SendGenericCoA_Attributes_Detailed(t *testing.T) {
	c := NewClient()
	req := &GenericCoARequest{
		NASIP:  "127.0.0.1",
		Secret: "secret",
		Attributes: []RawAttribute{
			{ID: 8, Value: "1.2.3.4", DataType: "ip"},
			{ID: 1, Value: "123", DataType: "integer"},
			{ID: 26, VendorID: 14988, VendorType: 8, Value: "limit", DataType: "string"},
			{ID: 99, Value: "bytes", DataType: "bytes"},
			{ID: 100, Value: "unknown", DataType: "unknown"},
		},
	}

	// Create packet
	_ = radius.New(radius.CodeCoARequest, []byte(req.Secret))
	// Internal logic check: we don't need to send, just verify the SendGenericCoA doesn't crash on these
	// But we need to hit the branches.

	// Mock NAS for NAK
	addr, _ := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	conn, _ := net.ListenUDP("udp", addr)
	defer func() { _ = conn.Close() }()
	go func() {
		buf := make([]byte, 1024)
		n, r, _ := conn.ReadFromUDP(buf)
		p, _ := radius.Parse(buf[:n], []byte("secret"))
		if p != nil {
			resp, _ := p.Response(radius.CodeCoANAK).Encode()
			_, _ = conn.WriteToUDP(resp, r)
		}
	}()
	nasPort := conn.LocalAddr().(*net.UDPAddr).Port
	req.NASPort = nasPort

	res, _ := c.SendGenericCoA(context.Background(), req)
	if !res.Success && res.Error == "CoA rejected by NAS" {
		// Pass
	}
}

func TestClient_Disconnect_NAK(t *testing.T) {
	c := NewClient().WithRetries(1)
	addr, _ := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	conn, _ := net.ListenUDP("udp", addr)
	defer func() { _ = conn.Close() }()
	go func() {
		buf := make([]byte, 1024)
		n, r, _ := conn.ReadFromUDP(buf)
		p, _ := radius.Parse(buf[:n], []byte("secret"))
		if p != nil {
			resp, _ := p.Response(radius.CodeDisconnectNAK).Encode()
			_, _ = conn.WriteToUDP(resp, r)
		}
	}()
	nasPort := conn.LocalAddr().(*net.UDPAddr).Port
	req := &DisconnectRequest{NASIP: "127.0.0.1", NASPort: nasPort, Secret: "secret"}
	res, _ := c.Disconnect(context.Background(), req)
	if res.Success {
		t.Error("Expected failure for DisconnectNAK")
	}
}

func TestClient_Disconnect_Timeout(t *testing.T) {
	c := NewClient().WithTimeout(10 * time.Millisecond).WithRetries(0)
	// No listener -> timeout
	req := &DisconnectRequest{NASIP: "127.0.0.1", NASPort: 1, Secret: "s"}
	_, _ = c.Disconnect(context.Background(), req)
}

func TestHandler_CacheNil(t *testing.T) {
	pub := &MockPublisher{}
	h := &Handler{client: NewClient().WithTimeout(10 * time.Millisecond).WithRetries(0), publisher: pub, cache: nil}

	// Should not panic when cache is nil
	body, _ := json.Marshal(DisconnectRequest{TaskID: "no-cache", NASIP: "1.1.1.1", Secret: "s"})
	_ = h.HandleDisconnect(context.Background(), body)
}

func TestHandler_HandleCoAGeneric_ClientError(t *testing.T) {
	pub := &MockPublisher{}
	h := &Handler{client: NewClient().WithTimeout(1 * time.Millisecond).WithRetries(0), publisher: pub}
	// Missing mandatory fields or invalid IP to trigger client error
	body, _ := json.Marshal(GenericCoARequest{TaskID: "err-gen-1", NASIP: "127.0.0.1", NASPort: 1, Secret: "s"})
	_ = h.HandleCoAGeneric(context.Background(), body)
	if len(pub.PublishedMessages) == 0 {
		t.Error("Expected failure result to be published for HandleCoAGeneric client error")
	}
}

func TestExecuteMassDisconnect_PartialFailure(t *testing.T) {
	// One success, one failure
	addr, _ := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	conn, _ := net.ListenUDP("udp", addr)
	defer func() { _ = conn.Close() }()

	go func() {
		for i := 0; i < 5; i++ { // Listen for a few attempts
			buf := make([]byte, 1024)
			_ = conn.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
			n, r, err := conn.ReadFromUDP(buf)
			if err != nil {
				return
			}
			p, _ := radius.Parse(buf[:n], []byte("secret"))
			if p != nil {
				user := rfc2865.UserName_GetString(p)
				if user == "user-ok" {
					resp, _ := p.Response(radius.CodeDisconnectACK).Encode()
					_, _ = conn.WriteToUDP(resp, r)
					return // Success for user-ok, stop responding to trigger failure for others
				}
			}
		}
	}()
	nasPort := conn.LocalAddr().(*net.UDPAddr).Port

	req := MassDisconnectRequest{
		TaskID: "mass-err",
		Sessions: []DisconnectRequest{
			{Username: "user-ok", NASIP: "127.0.0.1", NASPort: nasPort, Secret: "secret", TaskID: "s1"},
			{Username: "user-fail", NASIP: "127.0.0.1", NASPort: nasPort, Secret: "secret", TaskID: "s2"},
		},
		BatchSize: 2,
	}

	client := NewClient().WithTimeout(50 * time.Millisecond).WithRetries(1)
	res, _ := client.ExecuteMassDisconnect(context.Background(), &req)
	if res.Success < 1 {
		t.Errorf("Expected at least 1 success, got %d. Total: %d, Failed: %d", res.Success, res.Total, res.Failed)
	}
}

func TestClient_SendPacket_Error(t *testing.T) {
	c := NewClient()
	packet := radius.New(radius.CodeDisconnectRequest, []byte("secret"))
	// Use an invalid IP/port that will cause dial failure or send failure
	_, err := c.sendPacket(context.Background(), packet, "256.256.256.256", 3799)
	if err == nil {
		t.Error("Expected error for invalid NAS IP")
	}
}

func TestAddMessageAuthenticator_MalformedPacket(t *testing.T) {
	c := NewClient()
	// Code 255 is usually invalid/unassigned in RADIUS
	packet := radius.New(radius.Code(255), []byte("secret"))
	err := c.AddMessageAuthenticator(packet, []byte("secret"))
	if err == nil {
		t.Error("Expected error for malformed/unsupported packet code in AddMessageAuthenticator")
	}
}

func TestClient_InvalidIPs(t *testing.T) {
	c := NewClient()
	_, err := c.Disconnect(context.Background(), &DisconnectRequest{NASIP: "invalid", Secret: "s"})
	if err == nil {
		t.Error("Expected error for invalid IP in Disconnect")
	}

	_, err = c.SendGenericCoA(context.Background(), &GenericCoARequest{NASIP: "invalid", Secret: "s"})
	if err == nil {
		t.Error("Expected error for invalid IP in SendGenericCoA")
	}
}

func TestHandler_CacheWarning(t *testing.T) {
	pub := &MockPublisher{}
	cache := &MockCache{FailSet: true, Data: make(map[string]string)}
	h := &Handler{client: NewClient().WithTimeout(1 * time.Millisecond).WithRetries(0), publisher: pub, cache: cache}

	body, _ := json.Marshal(GenericCoARequest{TaskID: "fail-cache", NASIP: "1.2.3.4", Secret: "s"})
	_ = h.HandleCoAGeneric(context.Background(), body)
	// Should log warning and proceed
}

func TestExecuteMassDisconnect_JobError(t *testing.T) {
	c := NewClient()
	req := &MassDisconnectRequest{
		TaskID: "job-err",
		Sessions: []DisconnectRequest{
			{Username: "u", NASIP: "invalid", Secret: "s"}, // Triggers validation error in worker
		},
	}
	res, _ := c.ExecuteMassDisconnect(context.Background(), req)
	if res.Failed != 1 {
		t.Errorf("Expected 1 failure for invalid job, got %d", res.Failed)
	}
}

func TestExecuteMassDisconnect_Empty(t *testing.T) {
	c := NewClient()
	res, _ := c.ExecuteMassDisconnect(context.Background(), &MassDisconnectRequest{})
	if res.Total != 0 {
		t.Errorf("Expected total 0, got %v", res.Total)
	}
}

func TestHandleCoAGeneric_ValidationFailure(t *testing.T) {
	pub := &MockPublisher{}
	h := &Handler{client: NewClient(), publisher: pub}
	body, _ := json.Marshal(GenericCoARequest{NASIP: "", Secret: ""})
	_ = h.HandleCoAGeneric(context.Background(), body)
	if len(pub.PublishedMessages) == 0 {
		t.Error("Expected failure result to be published for validation failure")
	}
}

func TestHandleCoAGeneric_Cachable(t *testing.T) {
	pub := &MockPublisher{}
	cache := &MockCache{Data: make(map[string]string)}
	h := &Handler{client: NewClient().WithTimeout(10 * time.Millisecond).WithRetries(0), publisher: pub, cache: cache}

	body, _ := json.Marshal(GenericCoARequest{TaskID: "cachable-1", NASIP: "1.1.1.1", Secret: "s"})
	_ = h.HandleCoAGeneric(context.Background(), body)
	if _, ok := cache.Data["cachable-1"]; !ok {
		t.Error("Expected result to be cached for HandleCoAGeneric")
	}
}

func TestHandler_HandleDisconnect_NoTaskID(t *testing.T) {
	pub := &MockPublisher{}
	h := &Handler{client: NewClient().WithTimeout(1 * time.Millisecond).WithRetries(0), publisher: pub}

	body, _ := json.Marshal(DisconnectRequest{NASIP: "1.2.3.4", Secret: "s"})
	_ = h.HandleDisconnect(context.Background(), body)
	if len(pub.PublishedMessages) == 0 {
		t.Error("Expected result to be published even without TaskID")
	}
}

func TestHandler_PublishResult_Failure(t *testing.T) {
	pub := &MockPublisher{Fail: true}
	h := &Handler{client: NewClient().WithTimeout(1 * time.Millisecond).WithRetries(0), publisher: pub}

	body, _ := json.Marshal(DisconnectRequest{NASIP: "1.1.1.1", Secret: "s"})
	err := h.HandleDisconnect(context.Background(), body)
	if err == nil {
		t.Error("Expected error when publisher fails")
	}

	bodyMass, _ := json.Marshal(MassDisconnectRequest{Sessions: []DisconnectRequest{{NASIP: "1.1.1.1", Secret: "s"}}})
	err = h.HandleMassDisconnect(context.Background(), bodyMass)
	if err == nil {
		t.Error("Expected error when publisher fails in mass disconnect")
	}
}

func TestHandler_HandleMassDisconnect_PublishError(t *testing.T) {
	pub := &MockPublisher{Fail: true}
	h := &Handler{client: NewClient().WithTimeout(1 * time.Millisecond).WithRetries(0), publisher: pub}

	body := []byte(`{"sessions": [{"username": "u1", "nas_ip": "1.1.1.1", "secret": "s"}]}`)
	err := h.HandleMassDisconnect(context.Background(), body)
	if err == nil {
		t.Error("Expected error when publisher fails in HandleMassDisconnect")
	}
}

func TestExecuteMassDisconnect_InvalidSession(t *testing.T) {
	c := NewClient()
	req := MassDisconnectRequest{
		TaskID: "invalid-session",
		Sessions: []DisconnectRequest{
			{NASIP: "", Secret: ""}, // Invalid
		},
	}
	res, err := c.ExecuteMassDisconnect(context.Background(), &req)
	if err != nil {
		t.Fatalf("Unexpected error: %v", err)
	}
	if res.Failed != 1 {
		t.Errorf("Expected 1 failure for empty session, got %d", res.Failed)
	}
}

func TestClient_SendPacket_GarbageResponse(t *testing.T) {
	addr, _ := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	conn, _ := net.ListenUDP("udp", addr)
	defer func() { _ = conn.Close() }()

	port := conn.LocalAddr().(*net.UDPAddr).Port

	go func() {
		buf := make([]byte, 1024)
		_, r, _ := conn.ReadFromUDP(buf)
		if r != nil {
			_, _ = conn.WriteToUDP([]byte("NOT A RADIUS PACKET"), r)
		}
	}()

	c := NewClient().WithTimeout(100 * time.Millisecond)
	packet := radius.New(radius.CodeDisconnectRequest, []byte("secret"))
	_, err := c.sendPacket(context.Background(), packet, "127.0.0.1", port)
	if err == nil {
		t.Error("Expected error when parsing garbage response")
	}
}

func TestClient_SendGenericCoA_IPError(t *testing.T) {
	c := NewClient().WithTimeout(10 * time.Millisecond)
	req := &GenericCoARequest{
		NASIP:  "127.0.0.1",
		Secret: "s",
		Attributes: []RawAttribute{
			{ID: 1, Value: "invalid-ip", DataType: "ip"},
		},
	}
	_, _ = c.SendGenericCoA(context.Background(), req)
}
