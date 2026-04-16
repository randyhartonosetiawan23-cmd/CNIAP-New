package coa

import (
	"context"
	"testing"

	"layeh.com/radius"
	"layeh.com/radius/rfc2865"
)

func TestAddMessageAuthenticator(t *testing.T) {
	client := NewClient()
	secret := []byte("testing123")
	packet := radius.New(radius.CodeDisconnectRequest, []byte("secret"))

	// Add format attributes
	_ = rfc2865.UserName_Add(packet, []byte("user"))
	_ = rfc2865.NASIPAddress_Add(packet, []byte{192, 168, 1, 1})

	// Calculate and add HMAC
	if err := client.AddMessageAuthenticator(packet, secret); err != nil {
		t.Fatalf("AddMessageAuthenticator failed: %v", err)
	}

	// Verify attribute exists (Attribute 80 is Message-Authenticator)
	// library might use rfc2869.MessageAuthenticator_Type or similar
	// For now, let's use the raw attribute ID 80
	attr := packet.Get(radius.Type(80))
	if attr == nil {
		t.Fatal("Message-Authenticator attribute missing")
	}

	if len(attr) != 16 {
		t.Errorf("Expected 16 byte HMAC, got %d", len(attr))
	}

	// Verify HMAC correctness (re-calculate manually or just trust the lib if we used it correctly)
	// Ideally we decrypt or verify. Here we just ensure it modifies the packet correctly.
}

func TestDisconnectRequestValidation(t *testing.T) {
	client := NewClient()

	// Test empty fields
	req := &DisconnectRequest{}
	_, err := client.Disconnect(context.Background(), req)
	if err == nil {
		t.Error("Expected error for empty request")
	}

	// Test invalid IP
	req.NASIP = "invalid-ip"
	_, err = client.Disconnect(context.Background(), req)
	if err == nil {
		t.Error("Expected error for invalid IP")
	}
}
