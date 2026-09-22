// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-01] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Make RabbitMQ connection and channel lifecycle reconnect-safe.
// REASON      : Reconnects replaced the connection while cached channels and publishers still referenced the old transport.
// RISK        : AMQP channels are recreated after reconnect; in-flight publishes may return an error and be handled by the queue retry policy.
// MITIGATION  : Roll back the three queue source files using /tmp/cniap-coa-queue-backup-20260901/ before any deployment.
// TESTING     : Focused queue regression tests; full Go race, vet, and integration validation remain required.
// APPROVAL    : Pending reviewer approval.
// REF         : none
// ============================================================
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
	"errors"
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

// ErrNotConnected indicates that a channel cannot be created because the
// connection manager has not established a usable RabbitMQ connection.
var ErrNotConnected = errors.New("rabbitmq connection is not available")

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

	shutdownOnce sync.Once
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

	// Replace the transport and invalidate every channel created from the old
	// connection. AMQP channels are scoped to their connection and cannot be
	// reused after a reconnect.
	c.channelsMu.Lock()
	oldConn := c.conn
	oldChannels := c.channels
	c.conn = conn
	c.channels = make(map[string]*amqp.Channel)
	c.channelsMu.Unlock()

	for name, oldChannel := range oldChannels {
		if oldChannel != nil && !oldChannel.IsClosed() {
			if closeErr := oldChannel.Close(); closeErr != nil {
				log.Printf("[queue] Error closing stale channel %s: %v", name, closeErr)
			}
		}
	}
	if oldConn != nil && oldConn != conn && !oldConn.IsClosed() {
		if closeErr := oldConn.Close(); closeErr != nil {
			log.Printf("[queue] Error closing stale RabbitMQ connection: %v", closeErr)
		}
	}

	log.Println("[queue] Connected to RabbitMQ")

	if c.onConnected != nil {
		c.onConnected()
	}

	// Monitor connection errors
	go c.monitorConnection(conn)

	return nil
}

// monitorConnection watches for connection failures and triggers reconnection
func (c *Connection) monitorConnection(conn *amqp.Connection) {
	connErrors := conn.NotifyClose(make(chan *amqp.Error, 1))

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
	c.channelsMu.Lock()
	defer c.channelsMu.Unlock()

	if ch, exists := c.channels[name]; exists && ch != nil && !ch.IsClosed() {
		return ch, nil
	}

	if c.conn == nil || c.conn.IsClosed() {
		return nil, fmt.Errorf("%w: cannot create channel %q", ErrNotConnected, name)
	}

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

	// Detach resources while holding the lifecycle lock, then close them
	// outside the lock so a broker/client callback cannot deadlock the manager.
	c.channelsMu.Lock()
	channels := c.channels
	conn := c.conn
	c.channels = make(map[string]*amqp.Channel)
	c.conn = nil
	c.channelsMu.Unlock()

	for name, ch := range channels {
		if ch != nil && !ch.IsClosed() {
			if err := ch.Close(); err != nil {
				log.Printf("[queue] Error closing channel %s: %v", name, err)
			}
		}
	}

	if conn != nil && !conn.IsClosed() {
		if err := conn.Close(); err != nil {
			return fmt.Errorf("failed to close connection: %w", err)
		}
	}

	c.shutdownOnce.Do(func() { close(c.shutdownCh) })
	log.Println("[queue] Connection closed")

	return nil
}
