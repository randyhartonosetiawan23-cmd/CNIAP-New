package queue

import (
	"testing"
	"time"
)

func TestNewConnection(t *testing.T) {
	conn := NewConnection("amqp://guest:guest@localhost:5672/")
	if conn == nil {
		t.Fatal("Expected Connection")
	}
	if conn.url != "amqp://guest:guest@localhost:5672/" {
		t.Errorf("Expected URL matched, got %s", conn.url)
	}
	if conn.channels == nil {
		t.Error("channels map should be initialized")
	}
	if conn.ctx == nil {
		t.Error("context should be initialized")
	}
	if conn.cancel == nil {
		t.Error("cancel func should be initialized")
	}
}

func TestConnection_SetCallbacks(t *testing.T) {
	conn := NewConnection("amqp://localhost")
	var connected, disconnected bool

	conn.SetCallbacks(func() { connected = true }, func() { disconnected = true })

	if conn.onConnected != nil {
		conn.onConnected()
	}
	if !connected {
		t.Error("Expected onConnected to be called")
	}

	if conn.onDisconnected != nil {
		conn.onDisconnected()
	}
	if !disconnected {
		t.Error("Expected onDisconnected to be called")
	}
}

func TestConnection_Connect_InvalidURL(t *testing.T) {
	conn := NewConnection("invalid_url")
	err := conn.Connect()
	if err == nil {
		t.Error("Expected error for invalid URL")
	}
}

func TestConnection_Close(t *testing.T) {
	conn := NewConnection("amqp://localhost")
	err := conn.Close() // Should safely handle nil conn
	if err != nil {
		t.Errorf("Expected no error on Close, got %v", err)
	}
}

func TestConnection_Reconnect_Cancelled(t *testing.T) {
	conn := NewConnection("invalid_url")
	// cancel the context immediately so reconnect exits
	conn.cancel()

	done := make(chan struct{})
	go func() {
		conn.reconnect()
		close(done)
	}()

	select {
	case <-done:
		// success
	case <-time.After(1 * time.Second):
		t.Error("reconnect did not exit on cancelled context")
	}
}

func TestConnection_GetChannel_NilConn(t *testing.T) {
	conn := NewConnection("amqp://localhost")
	
	// This will panic because conn.conn is nil and we call conn.conn.Channel()
	defer func() {
		if r := recover(); r == nil {
			t.Error("Expected panic when calling GetChannel on nil connection")
		}
	}()
	_, _ = conn.GetChannel("test")
}
