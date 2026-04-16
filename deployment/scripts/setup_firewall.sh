#!/bin/bash
# ============================================================================
# CNIAP Network Security - Local Network Access Only
# Created: 2026-01-22
# Purpose: Configure UFW firewall to restrict access to local network
# ============================================================================

set -euo pipefail

echo "🔒 Configuring UFW Firewall for CNIAP Security..."
echo "=================================================="
echo ""

# Backup current rules
echo "📦 Backing up current firewall rules..."
sudo iptables-save > /tmp/iptables-backup-$(date +%Y%m%d-%H%M%S).rules

# Reset UFW to default (deny all incoming)
echo "🔄 Resetting UFW to secure defaults..."
sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing

echo ""
echo "✅ Default policy set: DENY incoming, ALLOW outgoing"
echo ""

# Allow SSH (CRITICAL - prevent lockout!)
echo "🔑 Allowing SSH access (port 22)..."
sudo ufw allow 22/tcp comment 'SSH Access - DO NOT REMOVE'

echo ""
echo "🌐 Configuring local network whitelist..."

# Allow from campus local network
sudo ufw allow from 10.200.0.0/16 comment 'Campus Local Network'
echo "  ✓ Campus network: 10.200.0.0/16"

# Allow from private networks
sudo ufw allow from 192.168.0.0/16 comment 'Private Network Range'
echo "  ✓ Private range: 192.168.0.0/16"

# Allow Docker bridge networks
sudo ufw allow from 172.16.0.0/12 comment 'Docker Internal Networks'
echo "  ✓ Docker networks: 172.16.0.0/12"

# Allow localhost
sudo ufw allow from 127.0.0.1 comment 'Localhost'
echo "  ✓ Localhost: 127.0.0.1"

echo ""
echo "🚀 Enabling firewall..."
sudo ufw --force enable

echo ""
echo "📊 Current firewall status:"
echo "----------------------------"
sudo ufw status verbose

echo ""
echo "✅ Firewall configuration completed successfully!"
echo ""
echo "⚠️  IMPORTANT NOTES:"
echo "   - Only local network (10.200.0.0/16, 192.168.0.0/16) can access services"
echo "   - SSH (port 22) remains accessible for emergency access"
echo "   - Public internet access is BLOCKED"
echo "   - Backup saved to: /tmp/iptables-backup-*.rules"
echo ""
echo "🔍 To verify: sudo ufw status numbered"
echo "🔙 To rollback: sudo ufw disable"
