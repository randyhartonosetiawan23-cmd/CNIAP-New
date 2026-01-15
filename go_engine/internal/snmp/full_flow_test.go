package snmp

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
)

// MockClient simulates the SNMP interaction
type MockClient struct {
	mock.Mock
}

func (m *MockClient) Get(target string, oids []string) ([]Result, error) {
	args := m.Called(target, oids)
	return args.Get(0).([]Result), args.Error(1)
}

func (m *MockClient) Walk(target string, rootOid string) ([]Result, error) {
	args := m.Called(target, rootOid)
	return args.Get(0).([]Result), args.Error(1)
}

func (m *MockClient) GetBulk(targets []string, oids []string) map[string][]Result {
	args := m.Called(targets, oids)
	return args.Get(0).(map[string][]Result)
}

func TestHandler_FullFlow(t *testing.T) {
	// 1. Setup Mock
	mockClient := new(MockClient)
	
	// Expectation: Walk called on target IP with specific OID
	mockClient.On("Walk", "192.168.1.1", "1.3.6.1.2.1.1.1.0").Return([]Result{
		{
			Target: "192.168.1.1",
			OID:    "1.3.6.1.2.1.1.1.0",
			Value:  "Cisco IOS Simulation",
			Type:   "OctetString",
		},
	}, nil)

	// 2. Initialize Handler
	handler := NewHandler("public", 1*time.Second, 1)

	// 3. Inject Mock Logic (Override Factory)
	// Since we are in package snmp, we can modify private field clientFactory
	handler.clientFactory = func(cfg *ClientConfig) SNMPClient {
		return mockClient
	}

	// 4. Create Simulated Request Message
	reqPayload := Request{
		RequestID: "test-req-123",
		Action:    "walk",
		Targets: []TargetSpec{
			{IP: "192.168.1.1"},
		},
		OIDs: []string{"1.3.6.1.2.1.1.1.0"},
	}
	reqBody, _ := json.Marshal(reqPayload)

	// 5. Execute Handle (Simulate Worker consuming message)
	respBody, err := handler.Handle(context.Background(), reqBody)

	// 6. Verification
	assert.NoError(t, err)
	assert.NotNil(t, respBody)

	var resp Response
	err = json.Unmarshal(respBody, &resp)
	assert.NoError(t, err)

	assert.Equal(t, "test-req-123", resp.RequestID)
	assert.Equal(t, "success", resp.Status)
	assert.Len(t, resp.Results, 1)
	assert.True(t, resp.Results[0].Success)
	assert.Equal(t, "Cisco IOS Simulation", resp.Results[0].Results[0].Value)

	// Assert Mock Expectations
	mockClient.AssertExpectations(t)
}
