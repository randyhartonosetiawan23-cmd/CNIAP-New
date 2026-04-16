// Package accounting — dependency interfaces for testability.
//
// These minimal interfaces allow the Handler to be tested without real
// Redis or RabbitMQ connections.  The concrete *queue.Publisher and
// *cache.Client both satisfy these interfaces automatically.
package accounting

import (
	"context"
	"time"
)

// MessagePublisher abstracts over *queue.Publisher for RabbitMQ publishing.
//
// Only the one method used by Handler is required.
// Implement this interface in tests to capture outgoing messages.
type MessagePublisher interface {
	PublishRaw(ctx context.Context, exchange, routingKey string, body []byte) error
}

// SessionCache abstracts over *cache.Client for Redis session storage.
//
// Only the methods used by Handler.updateSessionCache and
// Handler.LoadNASSecrets are included.
type SessionCache interface {
	SetCache(key string, value any, ttl time.Duration) error
	GetCacheString(key string) (string, error)
	SetAdd(key string, members ...any) error
	SetRemove(key string, members ...any) error
	Keys(pattern string) ([]string, error)
}

// unexported aliases for internal use (backward compatibility).
type messagePublisher = MessagePublisher
type sessionCache = SessionCache
