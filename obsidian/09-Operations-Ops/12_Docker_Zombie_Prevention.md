# CNIAP Enterprise - Docker Zombie Prevention System

## Overview
Comprehensive Docker cleanup and zombie container prevention system.

## Quick Reference

### Daily Development
```bash
# Start services (recommended - with cleanup)
make up-clean

# Restart services (with cleanup)
make restart-clean

# Stop services (clean shutdown)
make down-clean
```

### Zombie Prevention

#### Cleanup Modes

**Light Cleanup (Safe)**
```bash
make cleanup-light
# OR
./scripts/docker-cleanup.sh light
```
- Removes stopped containers
- Cleans orphaned networks
- Removes dangling images
- ✅ Safe for active development

**Standard Cleanup (Recommended)**
```bash
make cleanup-standard
# OR
./scripts/docker-cleanup.sh standard
```
- Stops project containers gracefully
- Removes zombie containers
- Fixes container name conflicts
- Cleans networks, images, cache
- ✅ Recommended for regular use

**Deep Cleanup (Caution)**
```bash
make cleanup-deep
# OR
./scripts/docker-cleanup.sh deep
```
- All standard cleanup
- Removes build cache
- Optional volume removal (prompts)
- ⚠️  Use with caution (may remove data)

**Health Check**
```bash
make docker-health
# OR
./scripts/docker-cleanup.sh health
```
- Checks for zombie containers
- Checks for orphaned resources
- Shows disk usage
- ✅ Non-destructive

### Emergency Cleanup

**Force Stop All**
```bash
make down-force
```
- Force stops all project containers
- Removes containers immediately
- ⚠️  Use when normal shutdown fails

**System Prune (Destructive)**
```bash
make docker-prune
```
- Removes ALL unused Docker resources
- ❌ DESTRUCTIVE - prompts for confirmation

## Zombie Container Prevention

### What are Zombie Containers?

Zombie containers adalah containers yang stuck in states:
- `dead` - Container terminated abnormally
- `removing` - Stuck while being removed
- Name conflicts - Old containers blocking new ones

### Common Causes

1. **Improper shutdown** - `Ctrl+C` tanpa graceful shutdown
2. **Name conflicts** - Starting services dengan nama sama
3. **Orphan networks** - Networks tidak ter-cleanup
4. **Signal handling issues** - Containers tidak respond ke SIGTERM

### Prevention Strategies

#### 1. Proper Shutdown
```bash
# ✅ GOOD - Graceful shutdown
make down-clean

# ❌ BAD - Abrupt termination
docker-compose down  # Without timeout
Ctrl+C  # May leave zombies
```

#### 2. Clean Startup
```bash
# ✅ GOOD - Remove orphans
make up-clean

# ✅ GOOD - Full restart with cleanup
make restart-clean
```

#### 3. Regular Health Checks
```bash
# Run daily
make docker-health

# Weekly cleanup
make cleanup-standard
```

#### 4. Container Configuration

All containers use `init: true` in docker-compose.yml:
```yaml
services:
  backend:
    init: true  # ✅ Prevents zombie processes
    # ...
```

Benefits:
- Proper signal forwarding
- Zombie process reaping
- Clean shutdown handling

## Docker Compose Enhancements

### Zombie Prevention Features

```yaml
# Infrastructure timeout
down --timeout 30  # Graceful 30s shutdown

# Orphan removal
up -d --remove-orphans  # Clean startup

# Health checks
healthcheck:
  interval: 10s
  timeout: 5s
  retries: 10
  start_period: 90s
```

### Container Best Practices

```yaml
services:
  example:
    # !! CRITICAL: Enable init process
    init: true

    # * Resource limits (prevent runaway containers)
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 1G

    # * Restart policy
    restart: unless-stopped

    # * Proper logging
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

## Troubleshooting

### Container Won't Stop
```bash
# Check container status
docker ps -a | grep campus_nms

# Force stop specific container
docker stop -t 5 <container_name>
docker rm -f <container_name>

# OR use our script
make down-force
```

### Name Conflict Error
```
Error: Container name "xyz" already in use
```

**Solution:**
```bash
# Run standard cleanup
make cleanup-standard

# OR manually remove
docker rm -f <container_name>
```

### Zombie Containers Found
```bash
# Find zombies
docker ps -a --filter "status=dead"
docker ps -a --filter "status=removing"

# Remove zombies
make cleanup-standard
```

### Orphaned Networks
```bash
# List orphaned networks
docker network ls --filter "dangling=true"

# Clean up
make cleanup-light
```

### Disk Space Issues
```bash
# Check usage
docker system df

# Clean up
make cleanup-deep
```

## Automation

### Cron Job (Weekly Cleanup)
```bash
# Add to crontab
0 3 * * 0 cd /path/to/campus-nms && make cleanup-standard
```

### Pre-commit Hook
```bash
# .git/hooks/pre-push
#!/bin/bash
make docker-health || exit 1
```

## Best Practices

### Development Workflow

```bash
# Morning startup
make cleanup-light
make up-clean

# During development
make restart-clean  # When changing config

# End of day
make down-clean
```

### CI/CD Integration

```bash
# Before tests
make cleanup-standard

# Run tests
make test

# After tests (always cleanup)
trap 'make down-force' EXIT
```

### Production Deployment

```bash
# Pre-deployment health check
make docker-health

# Deploy
make down-clean
make up-clean

# Post-deployment verification
docker ps
make docker-health
```

## Monitoring

### Health Check Script
```bash
#!/bin/bash
# Add to monitoring system

# Run health check
if ! make docker-health; then
  # Alert team
  echo "Zombie containers detected!"
  make cleanup-standard
fi
```

### Metrics to Monitor
- Container count (should be stable)
- Zombie container count (should be 0)
- Disk usage (watch for growth)
- Network count (orphans indicate issues)

## Safety Guidelines

### Safe Operations ✅
- `make up-clean` - Daily startup
- `make restart-clean` - Configuration changes
- `make docker-health` - Health checks
- `make cleanup-light` - Weekly cleanup
- `make cleanup-standard` - Monthly cleanup

### Caution Required ⚠️
- `make down-force` - Emergency only
- `make cleanup-deep` - Understand implications
- `make docker-prune` - DESTRUCTIVE

### Never Do ❌
- `docker system prune -af --volumes` without backup
- Force kill Docker daemon
- Delete `/var/lib/docker` manually

## Related Documentation
- [Docker Compose Best Practices](https://docs.docker.com/compose/production/)
- [Container Lifecycle](https://docs.docker.com/engine/reference/run/)
- [Init Process](https://docs.docker.com/config/containers/multi-service_container/)
