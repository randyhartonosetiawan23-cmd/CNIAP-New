#!/bin/bash
#
# CNIAP v2.3.0 - Production Setup Script
#
# This script configures:
# - FreeRADIUS EAP-TLS/PEAP certificates
# - FreeRADIUS sqlcounter rate limiting (H04)
# - Discovery subnets environment
# - NAS secret migration
#
# Usage: ./setup_production.sh [--generate-certs] [--migrate-secrets] [--all]
#

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${SCRIPT_DIR}/../backend"
RADIUS_CONFIG="${BACKEND_DIR}/radius-config"
CERTS_DIR="${RADIUS_CONFIG}/certs"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# =============================================================================
# 1. FreeRADIUS EAP-TLS/PEAP Certificate Setup (H02)
# =============================================================================
setup_eap_certificates() {
    log_info "Setting up EAP-TLS/PEAP certificates..."

    cd "${CERTS_DIR}"

    # Check if certificates already exist
    if [[ -f "server.pem" && -f "ca.pem" ]]; then
        log_warn "Certificates already exist. Use --force-certs to regenerate."
        return 0
    fi

    # Generate certificates using FreeRADIUS make system
    if [[ -f "Makefile" ]]; then
        log_info "Generating certificates using FreeRADIUS Makefile..."

        # Set environment for certificate generation
        export RADIUS_CERT_PASS="${RADIUS_CERT_PASS:-changeme}"

        # Generate all certificates
        make ca.pem
        make server.pem
        make client.pem
        make dh

        log_success "Certificates generated successfully!"
        log_warn "IMPORTANT: Change the default certificate password in production!"
    else
        log_error "Makefile not found in ${CERTS_DIR}"
        log_info "Please run: cd ${CERTS_DIR} && make"
        return 1
    fi
}

# =============================================================================
# 2. FreeRADIUS sqlcounter Rate Limiting Setup (H04)
# =============================================================================
setup_sqlcounter() {
    log_info "Setting up FreeRADIUS sqlcounter for rate limiting..."

    # Enable sqlcounter module
    MODS_ENABLED="${RADIUS_CONFIG}/mods-enabled"

    if [[ ! -L "${MODS_ENABLED}/sqlcounter" ]]; then
        ln -sf ../mods-available/sqlcounter "${MODS_ENABLED}/sqlcounter"
        log_success "sqlcounter module enabled"
    else
        log_info "sqlcounter module already enabled"
    fi

    # Add sqlcounter to post-auth section if not present
    DEFAULT_SITE="${RADIUS_CONFIG}/sites-available/default"

    if ! grep -q "dailycounter" "${DEFAULT_SITE}"; then
        log_warn "You need to manually add sqlcounter to post-auth section in ${DEFAULT_SITE}"
        log_info "Add the following after 'exec' in the post-auth section:"
        echo ""
        echo "    # [H04-FIX] Rate limiting counters"
        echo "    dailycounter"
        echo "    weeklycounter"
        echo "    monthlycounter"
        echo ""
    else
        log_info "sqlcounter already configured in default site"
    fi

    log_success "sqlcounter setup complete!"
}

# =============================================================================
# 3. Environment Variables Setup
# =============================================================================
setup_environment() {
    log_info "Setting up environment variables..."

    ENV_FILE="${BACKEND_DIR}/.env"
    ENV_EXAMPLE="${BACKEND_DIR}/.env.example"

    # Discovery subnets
    if ! grep -q "DISCOVERY_SUBNETS" "${ENV_FILE}" 2>/dev/null; then
        echo "" >> "${ENV_FILE}"
        echo "# [M01-FIX] Network discovery subnets (comma-separated CIDRs)" >> "${ENV_FILE}"
        echo "DISCOVERY_SUBNETS=192.168.1.0/24,10.0.0.0/16" >> "${ENV_FILE}"
        log_success "Added DISCOVERY_SUBNETS to .env"
    else
        log_info "DISCOVERY_SUBNETS already configured"
    fi

    # Discovery SNMP community
    if ! grep -q "DISCOVERY_SNMP_COMMUNITY" "${ENV_FILE}" 2>/dev/null; then
        echo "DISCOVERY_SNMP_COMMUNITY=public" >> "${ENV_FILE}"
        log_success "Added DISCOVERY_SNMP_COMMUNITY to .env"
    fi

    # RADIUS certificate password
    if ! grep -q "RADIUS_CERT_PASS" "${ENV_FILE}" 2>/dev/null; then
        echo "" >> "${ENV_FILE}"
        echo "# [H02-FIX] FreeRADIUS certificate password" >> "${ENV_FILE}"
        echo "RADIUS_CERT_PASS=changeme" >> "${ENV_FILE}"
        log_warn "Added RADIUS_CERT_PASS - CHANGE THIS IN PRODUCTION!"
    fi

    log_success "Environment variables configured!"
}

# =============================================================================
# 4. NAS Secret Migration
# =============================================================================
migrate_nas_secrets() {
    log_info "Running NAS secret migration..."

    cd "${BACKEND_DIR}"

    # Check if virtual environment exists
    if [[ -d ".venv" ]]; then
        source .venv/bin/activate
        python -m app.security.encryption migrate
        log_success "NAS secrets migrated to encrypted format!"
    elif command -v uv &> /dev/null; then
        uv run python -m app.security.encryption migrate
        log_success "NAS secrets migrated to encrypted format!"
    else
        log_warn "No Python environment found. Run manually:"
        log_info "cd ${BACKEND_DIR} && python -m app.security.encryption migrate"
    fi
}

# =============================================================================
# 5. Verify Setup
# =============================================================================
verify_setup() {
    log_info "Verifying setup..."

    ERRORS=0

    # Check certificates
    if [[ -f "${CERTS_DIR}/server.pem" ]]; then
        log_success "✓ Server certificate exists"
    else
        log_error "✗ Server certificate missing"
        ((ERRORS++))
    fi

    if [[ -f "${CERTS_DIR}/ca.pem" ]]; then
        log_success "✓ CA certificate exists"
    else
        log_error "✗ CA certificate missing"
        ((ERRORS++))
    fi

    # Check sqlcounter
    if [[ -L "${RADIUS_CONFIG}/mods-enabled/sqlcounter" ]]; then
        log_success "✓ sqlcounter module enabled"
    else
        log_error "✗ sqlcounter module not enabled"
        ((ERRORS++))
    fi

    # Check environment
    if [[ -f "${BACKEND_DIR}/.env" ]]; then
        if grep -q "DISCOVERY_SUBNETS" "${BACKEND_DIR}/.env"; then
            log_success "✓ DISCOVERY_SUBNETS configured"
        else
            log_warn "⚠ DISCOVERY_SUBNETS not set"
        fi
    else
        log_error "✗ .env file missing"
        ((ERRORS++))
    fi

    echo ""
    if [[ ${ERRORS} -eq 0 ]]; then
        log_success "All checks passed!"
    else
        log_error "${ERRORS} check(s) failed"
    fi

    return ${ERRORS}
}

# =============================================================================
# Main
# =============================================================================
print_usage() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  --generate-certs    Generate EAP-TLS/PEAP certificates"
    echo "  --setup-sqlcounter  Enable FreeRADIUS sqlcounter (H04)"
    echo "  --setup-env         Configure environment variables"
    echo "  --migrate-secrets   Migrate NAS secrets to encrypted format"
    echo "  --verify            Verify setup"
    echo "  --all               Run all setup steps"
    echo "  --help              Show this help message"
}

main() {
    echo ""
    echo "╔═══════════════════════════════════════════════════════════════════╗"
    echo "║           CNIAP v2.3.0 - Production Setup Script                  ║"
    echo "╚═══════════════════════════════════════════════════════════════════╝"
    echo ""

    if [[ $# -eq 0 ]]; then
        print_usage
        exit 0
    fi

    while [[ $# -gt 0 ]]; do
        case "$1" in
            --generate-certs)
                setup_eap_certificates
                shift
                ;;
            --setup-sqlcounter)
                setup_sqlcounter
                shift
                ;;
            --setup-env)
                setup_environment
                shift
                ;;
            --migrate-secrets)
                migrate_nas_secrets
                shift
                ;;
            --verify)
                verify_setup
                shift
                ;;
            --all)
                setup_environment
                setup_sqlcounter
                setup_eap_certificates
                migrate_nas_secrets
                verify_setup
                shift
                ;;
            --help)
                print_usage
                exit 0
                ;;
            *)
                log_error "Unknown option: $1"
                print_usage
                exit 1
                ;;
        esac
    done

    echo ""
    log_info "Setup complete! Next steps:"
    echo "  1. Review and update .env file with production values"
    echo "  2. Restart FreeRADIUS: systemctl restart freeradius"
    echo "  3. Test EAP authentication with a client"
    echo ""
}

main "$@"
