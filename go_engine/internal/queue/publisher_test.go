package queue

import (
	"context"
	"testing"
)

func TestNewPublisher_NilConnection(t *testing.T) {
	conn := NewConnection("amqp://localhost")
	
	// Since conn.conn is nil, GetChannel will panic
	defer func() {
		if r := recover(); r == nil {
			t.Error("Expected panic")
		}
	}()
	_, _ = NewPublisher(conn)
}

func TestPublisher_Close_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}
	err := p.Close()
	if err != nil {
		t.Errorf("Expected nil error %v", err)
	}
}

func TestPublisher_Publish_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}
	
	defer func() {
		if r := recover(); r == nil {
			t.Error("Expected panic on publish with nil channel")
		}
	}()
	
	_ = p.Publish(context.Background(), "test.queue", "TestMsg", map[string]string{"foo": "bar"}, "corr-1")
}

func TestPublisher_PublishResult_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}
	
	defer func() {
		if r := recover(); r == nil {
			t.Error("Expected panic on publish with nil channel")
		}
	}()
	
	_ = p.PublishResult(context.Background(), "test.result", "task-1", true, nil, "")
}

func TestPublisher_PublishRaw_NilChannel(t *testing.T) {
	p := &Publisher{
		conn: nil,
		ch:   nil,
	}
	
	defer func() {
		if r := recover(); r == nil {
			t.Error("Expected panic on publish with nil channel")
		}
	}()
	
	_ = p.PublishRaw(context.Background(), "exchange", "routingKey", []byte("raw message"))
}
