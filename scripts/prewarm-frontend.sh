#!/bin/bash
# ============================================================================
# CNIAP v2 - Frontend Pre-warming Utility
# ============================================================================
# Purpose: Pre-compile all Next.js pages for instant navigation
# Author: CNIAP Development Team
# Version: 2.0.0
# Security: OWASP compliant, no secrets, safe for automation
# ============================================================================

set -euo pipefail

# ============================================================================
# CONFIGURATION
# ============================================================================
BASE_URL="${1:-http://localhost:3000}"
LOG_FILE="${2:-/tmp/cniap-prewarm-$(date +%Y%m%d-%H%M%S).log}"
MAX_ATTEMPTS=60
TIMEOUT_PER_PAGE=30
DELAY_BETWEEN_PAGES=0.3

# ============================================================================
# COLORS & FORMATTING (Enterprise Theme)
# ============================================================================
readonly COLOR_RESET="\033[0m"
readonly COLOR_BOLD="\033[1m"
readonly COLOR_DIM="\033[2m"

# Brand colors
readonly COLOR_PRIMARY="\033[38;5;33m"    # Navy Blue (CNIAP Primary)
readonly COLOR_SUCCESS="\033[38;5;42m"    # Green
readonly COLOR_WARNING="\033[38;5;214m"   # Orange
readonly COLOR_ERROR="\033[38;5;196m"     # Red
readonly COLOR_INFO="\033[38;5;117m"      # Light Blue

# Icons
readonly ICON_CHECK="✓"
readonly ICON_CROSS="✗"
readonly ICON_WARN="⚠"
readonly ICON_INFO="ℹ"
readonly ICON_ROCKET="🚀"
readonly ICON_FIRE="🔥"
readonly ICON_CHART="📊"

# ============================================================================
# CRITICAL PAGES (Enterprise Priority Routes)
# ============================================================================
declare -a CRITICAL_PAGES=(
    "/"
    "/dashboard"
    "/login"
)

# ============================================================================
# CORE APPLICATION PAGES
# ============================================================================
declare -a CORE_PAGES=(
    "/users"
    "/users/import"
    "/radius-users"
    "/sessions"
    "/topology"
    "/network-map"
)

# ============================================================================
# AUTOMATION & POLICY PAGES
# ============================================================================
declare -a AUTOMATION_PAGES=(
    "/automation"
    "/automation/ansible"
    "/automation/compliance"
    "/automation/templates"
    "/automation/ztp"
    "/policy"
)

# ============================================================================
# ANALYTICS & MONITORING PAGES
# ============================================================================
declare -a ANALYTICS_PAGES=(
    "/analytics"
    "/analytics/flows"
    "/analytics/reports"
    "/infrastructure"
    "/infrastructure/status"
    "/zabbix"
    "/noc"
    "/noc/wallboard"
    "/monitoring"
)

# ============================================================================
# BILLING & MANAGEMENT PAGES
# ============================================================================
declare -a BUSINESS_PAGES=(
    "/billing"
    "/vouchers"
    "/plans"
    "/hotspot"
    "/hotspot/plans"
    "/hotspot/vouchers"
)

# ============================================================================
# ADMIN & SETTINGS PAGES
# ============================================================================
declare -a ADMIN_PAGES=(
    "/settings"
    "/settings/general"
    "/settings/system"
    "/settings/features"
    "/settings/password"
    "/settings/portal"
    "/settings/sessions"
    "/audit"
    "/profiles"
    "/ipam"
    "/discovery"
    "/nas"
    "/device-access"
    "/academic"
    "/ai"
    "/assets"
    "/executive"
    "/portal"
    "/portal/register"
    "/portal/reset"
    "/profile"
    "/traffic"
)

# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

print_header() {
    echo -e "${COLOR_BOLD}${COLOR_PRIMARY}"
    echo "╔════════════════════════════════════════════════════════════════════╗"
    echo "║                                                                    ║"
    echo "║               CNIAP v2 - Frontend Pre-warming Utility             ║"
    echo "║                                                                    ║"
    echo "║         Campus Network Intelligence & Automation Platform         ║"
    echo "║                                                                    ║"
    echo "╚════════════════════════════════════════════════════════════════════╝"
    echo -e "${COLOR_RESET}"
}

print_section() {
    echo -e "\n${COLOR_BOLD}${COLOR_PRIMARY}━━━ $1 ━━━${COLOR_RESET}"
}

print_info() {
    echo -e "${COLOR_INFO}${ICON_INFO} $1${COLOR_RESET}"
}

print_success() {
    echo -e "${COLOR_SUCCESS}${ICON_CHECK} $1${COLOR_RESET}"
}

print_warning() {
    echo -e "${COLOR_WARNING}${ICON_WARN} $1${COLOR_RESET}"
}

print_error() {
    echo -e "${COLOR_ERROR}${ICON_CROSS} $1${COLOR_RESET}"
}

print_progress() {
    local current=$1
    local total=$2
    local percentage=$((current * 100 / total))
    local filled=$((percentage / 2))
    local empty=$((50 - filled))
    
    printf "\r${COLOR_PRIMARY}Progress: [${COLOR_SUCCESS}"
    printf "%${filled}s" | tr ' ' '█'
    printf "${COLOR_DIM}"
    printf "%${empty}s" | tr ' ' '░'
    printf "${COLOR_PRIMARY}] ${COLOR_BOLD}%3d%%${COLOR_RESET} (%d/%d)" "$percentage" "$current" "$total"
}

log_message() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG_FILE"
}

wait_for_server() {
    print_section "Server Readiness Check"
    print_info "Target URL: ${COLOR_BOLD}$BASE_URL${COLOR_RESET}"
    print_info "Max attempts: ${COLOR_BOLD}$MAX_ATTEMPTS${COLOR_RESET} (timeout: ${COLOR_BOLD}$((MAX_ATTEMPTS * 2))s${COLOR_RESET})"
    echo ""
    
    local attempt=0
    while ! curl -sf -m 5 "$BASE_URL" > /dev/null 2>&1; do
        attempt=$((attempt + 1))
        if [ $attempt -ge $MAX_ATTEMPTS ]; then
            print_error "Server not ready after $MAX_ATTEMPTS attempts ($((MAX_ATTEMPTS * 2))s)"
            log_message "ERROR: Server not reachable at $BASE_URL"
            exit 1
        fi
        printf "\r${COLOR_DIM}   Waiting... attempt %d/%d ${COLOR_RESET}" "$attempt" "$MAX_ATTEMPTS"
        sleep 2
    done
    
    echo "" # New line after progress
    print_success "Server is ready and responding!"
    log_message "INFO: Server confirmed ready at $BASE_URL"
}

warm_page_group() {
    local group_name=$1
    shift
    local pages=("$@")
    local group_success=0
    local group_failed=0
    
    print_section "$group_name (${#pages[@]} pages)"
    
    for page in "${pages[@]}"; do
        local url="$BASE_URL$page"
        printf "${COLOR_DIM}   %-45s${COLOR_RESET}" "$page"
        
        if curl -sf -m "$TIMEOUT_PER_PAGE" "$url" > /dev/null 2>&1; then
            echo -e "${COLOR_SUCCESS}${ICON_CHECK}${COLOR_RESET}"
            group_success=$((group_success + 1))
            log_message "SUCCESS: $page"
        else
            echo -e "${COLOR_WARNING}${ICON_WARN} skipped${COLOR_RESET}"
            group_failed=$((group_failed + 1))
            log_message "SKIPPED: $page (may require auth or not exist)"
        fi
        
        sleep "$DELAY_BETWEEN_PAGES"
    done
    
    echo -e "${COLOR_DIM}   └─ Group result: ${COLOR_SUCCESS}$group_success success${COLOR_RESET}${COLOR_DIM}, ${COLOR_WARNING}$group_failed skipped${COLOR_RESET}"
    
    # Return counts via global variables
    TOTAL_SUCCESS=$((TOTAL_SUCCESS + group_success))
    TOTAL_FAILED=$((TOTAL_FAILED + group_failed))
}

print_summary() {
    local total=$((TOTAL_SUCCESS + TOTAL_FAILED))
    local success_rate=0
    
    if [ $total -gt 0 ]; then
        success_rate=$((TOTAL_SUCCESS * 100 / total))
    fi
    
    print_section "Pre-warming Summary"
    echo ""
    echo -e "  ${COLOR_PRIMARY}${ICON_CHART} Total Pages Processed:${COLOR_RESET} ${COLOR_BOLD}$total${COLOR_RESET}"
    echo -e "  ${COLOR_SUCCESS}${ICON_CHECK} Successfully Warmed:${COLOR_RESET}   ${COLOR_BOLD}$TOTAL_SUCCESS${COLOR_RESET}"
    echo -e "  ${COLOR_WARNING}${ICON_WARN} Skipped:${COLOR_RESET}              ${COLOR_BOLD}$TOTAL_FAILED${COLOR_RESET}"
    echo -e "  ${COLOR_PRIMARY}${ICON_ROCKET} Success Rate:${COLOR_RESET}          ${COLOR_BOLD}${success_rate}%${COLOR_RESET}"
    echo ""
    
    if [ $success_rate -ge 80 ]; then
        print_success "Pre-warming completed successfully! Navigation will be instant! ${ICON_FIRE}"
    elif [ $success_rate -ge 50 ]; then
        print_warning "Pre-warming partially successful. Some pages may still compile on first visit."
    else
        print_error "Pre-warming had issues. Check logs: $LOG_FILE"
    fi
    
    echo -e "\n${COLOR_DIM}  Log file: ${COLOR_RESET}$LOG_FILE"
    log_message "SUMMARY: $TOTAL_SUCCESS success, $TOTAL_FAILED skipped, ${success_rate}% success rate"
}

# ============================================================================
# MAIN EXECUTION
# ============================================================================

main() {
    # Initialize counters
    TOTAL_SUCCESS=0
    TOTAL_FAILED=0
    
    # Print header
    clear
    print_header
    
    # Initialize log
    echo "# CNIAP Frontend Pre-warming Log - $(date)" > "$LOG_FILE"
    log_message "INFO: Starting pre-warm process for $BASE_URL"
    
    # Wait for server
    wait_for_server
    
    # Warm page groups
    warm_page_group "Critical Pages" "${CRITICAL_PAGES[@]}"
    warm_page_group "Core Application" "${CORE_PAGES[@]}"
    warm_page_group "Automation & Policy" "${AUTOMATION_PAGES[@]}"
    warm_page_group "Analytics & Monitoring" "${ANALYTICS_PAGES[@]}"
    warm_page_group "Billing & Management" "${BUSINESS_PAGES[@]}"
    warm_page_group "Admin & Settings" "${ADMIN_PAGES[@]}"
    
    # Print summary
    echo ""
    print_summary
    
    echo -e "\n${COLOR_SUCCESS}${ICON_ROCKET} Frontend is now optimized for instant navigation!${COLOR_RESET}\n"
}

# Run main function
main "$@"
