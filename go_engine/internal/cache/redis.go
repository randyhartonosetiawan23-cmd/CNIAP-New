// Package cache provides Redis client for Go Engine
//
// Responsibilities:
//   - Store job results for FastAPI to query
//   - Share Redis DB=1 with TaskIQ result backend
//   - Connection pooling for performance
package cache

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

const (
	// [PERF] Result TTL: 1 day (same as TaskIQ)
	resultTTL = 24 * time.Hour
)

// Client wraps Redis client with Go Engine specific methods
type Client struct {
	rdb *redis.Client
	ctx context.Context
}

// NewClient creates a new Redis client
// Supports both standalone and Sentinel URLs
func NewClient(url string) (*Client, error) {
	var rdb *redis.Client

	// [RESILIENCE] Check for Sentinel URL format
	// Example: redis+sentinel://host1:26379,host2:26379/mymaster/1
	if len(url) > 15 && url[:15] == "redis+sentinel:" {
		// Manual parsing for Sentinel URL as go-redis ParseURL doesn't support it directly
		// Simplistic parser for CNIAP format
		var masterName string
		var db int

		// Strip prefix
		clean := url[17:] // remove "redis+sentinel://"
		parts := strings.Split(clean, "/")
		if len(parts) >= 3 {
			sentinelAddrs := strings.Split(parts[0], ",")
			masterName = parts[1]
			_, _ = fmt.Sscanf(parts[2], "%d", &db) // Ignore error, db defaults to 0

			rdb = redis.NewFailoverClient(&redis.FailoverOptions{
				MasterName:    masterName,
				SentinelAddrs: sentinelAddrs,
				DB:            db,
				PoolSize:      10,
			})
		}
	}

	if rdb == nil {
		// Default to standalone
		opt, err := redis.ParseURL(url)
		if err != nil {
			return nil, fmt.Errorf("failed to parse Redis URL: %w", err)
		}
		opt.PoolSize = 10

		// [SECURITY] Strict TLS by default for Zero Trust compliance.
		// Use SKIP_TLS_VERIFY=true only for dev environments with self-signed certs.
		skipVerify := os.Getenv("SKIP_TLS_VERIFY") == "true"

		if opt.TLSConfig != nil {
			opt.TLSConfig.InsecureSkipVerify = skipVerify
		} else if strings.HasPrefix(url, "rediss:") {
			opt.TLSConfig = &tls.Config{
				InsecureSkipVerify: skipVerify,
			}
		}

		// [SECURITY] Load mTLS client certificates if they exist
		certPath := os.Getenv("REDIS_CERT_PATH")
		if certPath == "" {
			certPath = "/app/certs/redis/client.crt"
		}
		keyPath := os.Getenv("REDIS_KEY_PATH")
		if keyPath == "" {
			keyPath = "/app/certs/redis/client.key"
		}
		caPath := os.Getenv("REDIS_CA_PATH")
		if caPath == "" {
			caPath = "/app/certs/redis/ca.crt"
		}

		if _, err := os.Stat(certPath); err == nil {
			cert, err := tls.LoadX509KeyPair(certPath, keyPath)
			if err == nil {
				if opt.TLSConfig == nil {
					opt.TLSConfig = &tls.Config{InsecureSkipVerify: skipVerify}
				}
				opt.TLSConfig.Certificates = []tls.Certificate{cert}

				// [SECURITY] Load CA cert into RootCAs for strict verification
				caData, err := os.ReadFile(caPath)
				if err == nil {
					caPool := x509.NewCertPool()
					if caPool.AppendCertsFromPEM(caData) {
						opt.TLSConfig.RootCAs = caPool
						// If we have a valid CA, we SHOULD NOT skip verify unless explicitly forced
						if !skipVerify {
							opt.TLSConfig.InsecureSkipVerify = false
							log.Printf("[cache] Strict TLS enabled: Verified Redis with CA from %s", caPath)
						}
					}
				}
				log.Printf("[cache] Loaded mTLS client certificates from %s", certPath)
			} else {
				log.Printf("[cache] Warning: Failed to load mTLS keypair: %v", err)
			}
		}

		rdb = redis.NewClient(opt)
	}

	// Test connection
	ctx := context.Background()
	if err := rdb.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("failed to ping Redis: %w", err)
	}

	log.Printf("[cache] Connected to Redis (Sentinel/Standalone)")

	return &Client{
		rdb: rdb,
		ctx: ctx,
	}, nil
}

// SetResult stores a job result in Redis
//
// Key format: taskiq:result:{task_id}
// Matches TaskIQ result backend key pattern
func (c *Client) SetResult(taskID string, result any) error {
	key := fmt.Sprintf("taskiq:result:%s", taskID)

	// Serialize to JSON
	data, err := json.Marshal(result)
	if err != nil {
		return fmt.Errorf("failed to marshal result: %w", err)
	}

	// Store with TTL
	if err := c.rdb.Set(c.ctx, key, data, resultTTL).Err(); err != nil {
		return fmt.Errorf("failed to set result: %w", err)
	}

	log.Printf("[cache] Stored result for task: %s", taskID)
	return nil
}

// GetResult retrieves a job result from Redis
func (c *Client) GetResult(taskID string) (map[string]any, error) {
	key := fmt.Sprintf("taskiq:result:%s", taskID)

	data, err := c.rdb.Get(c.ctx, key).Result()
	if err == redis.Nil {
		return nil, fmt.Errorf("result not found for task: %s", taskID)
	} else if err != nil {
		return nil, fmt.Errorf("failed to get result: %w", err)
	}

	// Deserialize
	var result map[string]any
	if err := json.Unmarshal([]byte(data), &result); err != nil {
		return nil, fmt.Errorf("failed to unmarshal result: %w", err)
	}

	return result, nil
}

// SetCache stores arbitrary data in Redis
func (c *Client) SetCache(key string, value any, ttl time.Duration) error {
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("failed to marshal value: %w", err)
	}

	if err := c.rdb.Set(c.ctx, key, data, ttl).Err(); err != nil {
		return fmt.Errorf("failed to set cache: %w", err)
	}

	return nil
}

// GetCache retrieves arbitrary data from Redis
func (c *Client) GetCache(key string, dest any) error {
	data, err := c.rdb.Get(c.ctx, key).Result()
	if err == redis.Nil {
		return fmt.Errorf("key not found: %s", key)
	} else if err != nil {
		return fmt.Errorf("failed to get cache: %w", err)
	}

	if err := json.Unmarshal([]byte(data), dest); err != nil {
		return fmt.Errorf("failed to unmarshal value: %w", err)
	}

	return nil
}

// GetCacheString retrieves a string value from Redis (for accounting handler)
func (c *Client) GetCacheString(key string) (string, error) {
	data, err := c.rdb.Get(c.ctx, key).Result()
	if err == redis.Nil {
		return "", nil
	} else if err != nil {
		return "", fmt.Errorf("failed to get cache: %w", err)
	}
	return data, nil
}

// SetAdd adds member(s) to a Redis set
func (c *Client) SetAdd(key string, members ...any) error {
	if err := c.rdb.SAdd(c.ctx, key, members...).Err(); err != nil {
		return fmt.Errorf("failed to add to set: %w", err)
	}
	return nil
}

// SetRemove removes member(s) from a Redis set
func (c *Client) SetRemove(key string, members ...any) error {
	if err := c.rdb.SRem(c.ctx, key, members...).Err(); err != nil {
		return fmt.Errorf("failed to remove from set: %w", err)
	}
	return nil
}

// Keys returns all keys matching a pattern
func (c *Client) Keys(pattern string) ([]string, error) {
	keys, err := c.rdb.Keys(c.ctx, pattern).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to get keys: %w", err)
	}
	return keys, nil
}

// HSet stores field-value pairs in a Redis hash
func (c *Client) HSet(key string, values map[string]any) error {
	if err := c.rdb.HSet(c.ctx, key, values).Err(); err != nil {
		return fmt.Errorf("failed to hset: %w", err)
	}
	return nil
}

// GetRedis returns the underlying redis.Client for direct access.
func (c *Client) GetRedis() *redis.Client {
	return c.rdb
}

// HGetAll retrieves all fields and values from a Redis hash
func (c *Client) HGetAll(key string) (map[string]string, error) {
	result, err := c.rdb.HGetAll(c.ctx, key).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to hgetall: %w", err)
	}
	return result, nil
}

// HealthCheck tests Redis connectivity
func (c *Client) HealthCheck() error {
	return c.rdb.Ping(c.ctx).Err()
}

// Close closes the Redis connection
func (c *Client) Close() error {
	return c.rdb.Close()
}
