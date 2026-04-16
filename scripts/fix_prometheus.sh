#!/bin/bash
# Fix Prometheus RabbitMQ scrape configuration

CONFIG="/home/ict-sysadmin/agmain/monitoring/prometheus/prometheus.yml"

echo "🔧 Fixing Prometheus RabbitMQ configuration..."

# Backup
sudo cp "$CONFIG" "${CONFIG}.backup_$(date +%Y%m%d_%H%M%S)"
echo "✅ Backup created"

# Fix the configuration using awk
sudo awk '
/job_name:.*rabbitmq/,/scrape_interval:/ {
    if ($0 ~ /replacement: \$1:15692/) {
        sub(/replacement: \$1:15692/, "replacement: ${1}:15692")
        print
        next
    }
}
{ print }
' "$CONFIG" > /tmp/prometheus_fixed.yml

# Replace the original
sudo mv /tmp/prometheus_fixed.yml "$CONFIG"
echo "✅ Configuration fixed"

# Show the change
echo -e "\n📝 Updated configuration:"
sudo grep -A 2 "replacement:" "$CONFIG" | grep -A 2 "15692"

# Reload Prometheus
echo -e "\n🔄 Reloading Prometheus configuration..."
docker exec prometheus kill -HUP 1 2>/dev/null || docker restart prometheus

echo -e "\n✅ Done! Waiting 15 seconds for Prometheus to reload..."
sleep 15

echo -e "\n🔍 Checking RabbitMQ target status..."
docker exec prometheus wget -qO- http://localhost:29090/api/v1/targets 2>/dev/null | \
    grep -o '"job":"rabbitmq"[^}]*"health":"[^"]*"' | head -1 || echo "Checking..."
