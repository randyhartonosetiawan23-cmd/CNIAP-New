# RabbitMQ 4.2 Configuration Reference

## Overview

Dokumentasi konfigurasi RabbitMQ 4.2 untuk CNIAP berdasarkan research official docs pada 2026-12-14.

## Valid Configuration Keys (rabbitmq.conf)

### Networking
| Key | Default | Description |
|-----|---------|-------------|
| `listeners.tcp.default` | 5672 | AMQP port |
| `listeners.ssl.default` | (none) | TLS port |
| `num_acceptors.tcp` | 10 | TCP acceptor processes |
| `heartbeat` | 60 | Heartbeat interval (seconds) |

### Memory & Disk
| Key | Default | Description |
|-----|---------|-------------|
| `vm_memory_high_watermark.relative` | 0.6 | Memory % untuk flow control |
| `vm_memory_high_watermark.absolute` | (none) | Absolute memory limit |
| `disk_free_limit.absolute` | 50MB | Minimum free disk |

### Channels & Sessions
| Key | Default | Description |
|-----|---------|-------------|
| `channel_max` | 2047 | Max AMQP 0-9-1 channels per connection |
| `session_max_per_connection` | 64 | Max AMQP 1.0 sessions |
| `link_max_per_session` | 256 | Max AMQP 1.0 links |

### Queues
| Key | Default | Options | Description |
|-----|---------|---------|-------------|
| `queue_leader_locator` | client-local | balanced, client-local | Queue placement strategy |
| `consumer_timeout` | 1800000 | ms | Consumer idle timeout |
| `max_message_size` | 16777216 | bytes | Max message size (16MB) |

### Default User
| Key | Default | Description |
|-----|---------|-------------|
| `default_user` | guest | Default username |
| `default_pass` | guest | Default password |
| `default_vhost` | / | Default virtual host |
| `default_user_tags.administrator` | true | Admin tag |
| `default_permissions.configure` | .* | Configure regex |
| `default_permissions.read` | .* | Read regex |
| `default_permissions.write` | .* | Write regex |

### Security
| Key | Default | Description |
|-----|---------|-------------|
| `loopback_users.guest` | true | Restrict guest to localhost |
| `loopback_users.<username>` | false | Restrict user to localhost |

### Statistics
| Key | Default | Options | Description |
|-----|---------|---------|-------------|
| `collect_statistics` | none | none, coarse, fine | Statistics mode |
| `collect_statistics_interval` | 5000 | ms | Collection interval |

### Logging
| Key | Default | Options |
|-----|---------|---------|
| `log.console.level` | info | debug, info, warning, error |
| `log.file.level` | info | debug, info, warning, error |

## ⚠️ INVALID Keys (Will Cause Boot Failure)

Berikut adalah keys yang **TIDAK VALID** di RabbitMQ 4.2 dan akan menyebabkan error `failed_to_prepare_configuration`:

| Invalid Key | Error Message | Correct Alternative |
|-------------|---------------|---------------------|
| `max_channels_per_connection` | "unknown variable" | Use `channel_max` |
| `max_connections` | "unknown variable" | Use resource limits |
| `default_permissions` (without suffix) | "unknown variable" | Use `default_permissions.configure/read/write` |

## Deprecated Features (RabbitMQ 4.x)

| Feature | Status | Replacement |
|---------|--------|-------------|
| Classic Queue Mirroring | **REMOVED** | Quorum Queues |
| Global QoS | Deprecated | Per-consumer QoS |
| RAM Nodes | Deprecated | Disk nodes |
| Management Metrics | Deprecated | Prometheus plugin |

### Configuring Deprecated Features
```ini
# Permit deprecated feature
deprecated_features.permit.management_metrics_collection = true

# Deny deprecated feature (test removal)
deprecated_features.permit.some_feature = false
```

## Management Plugin Settings

| Key | Description |
|-----|-------------|
| `management.load_definitions` | Path to definitions.json |
| `management.db_cache_multiplier` | Cache multiplier (default: 5) |

## TLS Configuration (Production)

```ini
listeners.ssl.default = 5671
ssl_options.cacertfile = /etc/rabbitmq/certs/ca.crt
ssl_options.certfile = /etc/rabbitmq/certs/server.crt
ssl_options.keyfile = /etc/rabbitmq/certs/server.key
ssl_options.verify = verify_peer
ssl_options.fail_if_no_peer_cert = true
```

## References

- [RabbitMQ Configuration](https://www.rabbitmq.com/docs/configure)
- [RabbitMQ Deprecated Features](https://www.rabbitmq.com/docs/deprecated-features)
- [RabbitMQ 4.0 Release Notes](https://www.rabbitmq.com/release-information)
- [RabbitMQ Prometheus Integration](https://www.rabbitmq.com/docs/prometheus)

---

**Last Updated:** 2026-12-14
**RabbitMQ Version:** 4.2-management-alpine
