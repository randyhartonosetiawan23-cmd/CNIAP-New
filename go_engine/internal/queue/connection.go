// Package queue provides RabbitMQ connection management for Go Engine
//
// Design:
//   - Single long-lived connection per process (best practice)
//   - Multiple channels for concurrent operations
//   - Automatic reconnection with exponential backoff
//   - Graceful shutdown handling
//
// Reference: https://www.rabbitmq.com/docs/connections
package queue

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	// Reconnection settings
	initialReconnectDelay = 1 * time.Second
	maxReconnectDelay     = 30 * time.Second
	reconnectBackoffMult  = 2
)

// Connection manages RabbitMQ connection with auto-recovery
type Connection struct {
	url        string
	conn       *amqp.Connection
	channels   map[string]*amqp.Channel
	channelsMu sync.RWMutex

	// Lifecycle
	ctx        context.Context
	cancel     context.CancelFunc
	shutdownCh chan struct{}

	// Callbacks
	onConnected    func()
	onDisconnected func()
}

// NewConnection creates a new RabbitMQ connection manager
func NewConnection(url string) *Connection {
	ctx, cancel := context.WithCancel(context.Background())

	return &Connection{
		url:        url,
		channels:   make(map[string]*amqp.Channel),
		ctx:        ctx,
		cancel:     cancel,
		shutdownCh: make(chan struct{}),
	}
}

// Connect establishes connection to RabbitMQ with auto-recovery
func (c *Connection) Connect() error {
	log.Println("[queue] Connecting to RabbitMQ...")

	var conn *amqp.Connection
	var err error

	if strings.HasPrefix(c.url, "amqps://") {
		tlsConfig := &tls.Config{MinVersion: tls.VersionTLS12}

		if os.Getenv("RABBITMQ_TLS_SKIP_VERIFY") == "true" {
			log.Println("[queue] WARNING: RABBITMQ_TLS_SKIP_VERIFY=true; RabbitMQ certificate verification is disabled")
			tlsConfig.InsecureSkipVerify = true
		}

		certPath := "/app/certs/rabbitmq/client.crt"
		keyPath := "/app/certs/rabbitmq/client.key"
		caPath := "/app/certs/rabbitmq/ca.crt"

		if _, errStat := os.Stat(certPath); errStat == nil {
			cert, errTL := tls.LoadX509KeyPair(certPath, keyPath)
			if errTL == nil {
				tlsConfig.Certificates = []tls.Certificate{cert}

				caData, errRD := os.ReadFile(caPath)
				if errRD == nil {
					caPool := x509.NewCertPool()
					if caPool.AppendCertsFromPEM(caData) {
						tlsConfig.RootCAs = caPool
						tlsConfig.InsecureSkipVerify = false
					}
				}
				log.Printf("[queue] Loaded mTLS client certificates from %s", certPath)
			}
		}

		conn, err = amqp.DialTLS(c.url, tlsConfig)
	} else {
		conn, err = amqp.Dial(c.url)
	}

	if err != nil {
		return fmt.Errorf("failed to connect: %w", err)
	}

	c.conn = conn
	log.Println("[queue] Connected to RabbitMQ")

	if c.onConnected != nil {
		c.onConnected()
	}

	// Monitor connection errors
	go c.monitorConnection()

	return nil
}

// monitorConnection watches for connection failures and triggers reconnection
func (c *Connection) monitorConnection() {
	connErrors := c.conn.NotifyClose(make(chan *amqp.Error))

	select {
	case err := <-connErrors:
		if err != nil {
			log.Printf("[queue] Connection lost: %v. Reconnecting...", err)

			if c.onDisconnected != nil {
				c.onDisconnected()
			}

			c.reconnect()
		}
	case <-c.ctx.Done():
		log.Println("[queue] Connection monitor stopped")
	}
}

// reconnect attempts to reconnect with exponential backoff
func (c *Connection) reconnect() {
	delay := initialReconnectDelay

	for {
		select {
		case <-c.ctx.Done():
			return
		case <-time.After(delay):
			log.Printf("[queue] Attempting reconnection (delay: %v)...", delay)

			if err := c.Connect(); err != nil {
				log.Printf("[queue] Reconnection failed: %v", err)

				// Exponential backoff
				delay *= reconnectBackoffMult
				if delay > maxReconnectDelay {
					delay = maxReconnectDelay
				}
				continue
			}

			log.Println("[queue] Reconnection successful")
			return
		}
	}
}

// GetChannel returns a channel by name, creating if doesn't exist
func (c *Connection) GetChannel(name string) (*amqp.Channel, error) {
	c.channelsMu.RLock()
	ch, exists := c.channels[name]
	c.channelsMu.RUnlock()

	if exists && !ch.IsClosed() {
		return ch, nil
	}

	// Create new channel
	c.channelsMu.Lock()
	defer c.channelsMu.Unlock()

	ch, err := c.conn.Channel()
	if err != nil {
		return nil, fmt.Errorf("failed to create channel: %w", err)
	}

	c.channels[name] = ch
	log.Printf("[queue] Created channel: %s", name)

	return ch, nil
}

// SetCallbacks sets connection lifecycle callbacks
func (c *Connection) SetCallbacks(onConnected, onDisconnected func()) {
	c.onConnected = onConnected
	c.onDisconnected = onDisconnected
}

// Close gracefully shuts down the connection
func (c *Connection) Close() error {
	log.Println("[queue] Closing RabbitMQ connection...")

	c.cancel() // Stop monitoring

	// Close all channels
	c.channelsMu.Lock()
	for name, ch := range c.channels {
		if err := ch.Close(); err != nil {
			log.Printf("[queue] Error closing channel %s: %v", name, err)
		}
	}
	c.channelsMu.Unlock()

	// Close connection
	if c.conn != nil && !c.conn.IsClosed() {
		if err := c.conn.Close(); err != nil {
			return fmt.Errorf("failed to close connection: %w", err)
		}
	}

	close(c.shutdownCh)
	log.Println("[queue] Connection closed")

	return nil
}
