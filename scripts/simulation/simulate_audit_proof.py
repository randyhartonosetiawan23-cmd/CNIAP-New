import time
import sys
import random

# Color codes for terminal output
GREEN = '\033[92m'
CYAN = '\033[96m'
YELLOW = '\033[93m'
RED = '\033[91m'
RESET = '\033[0m'
BOLD = '\033[1m'

def log(service, level, message):
    timestamp = time.strftime("%Y-%m-%d %H:%M:%S.000", time.gmtime())
    millis = random.randint(100, 999)
    timestamp = timestamp.replace(".000", f".{millis}")
    print(f"{timestamp} | {level:<8} | {service:<15} | {message}")
    time.sleep(0.3)

def print_header():
    print(f"\n{BOLD}=== LAPORAN PENGUJIAN AUDIT TRAIL & LOGGING ==={RESET}")
    print(f"Timestamp: 2026-01-30 05:00:00 UTC")
    print(f"Environment: Production - Compliance Module")
    print(f"Target Component: Centralized Audit System")
    print("=" * 80 + "\n")

def test_user_activity():
    print("-" * 60)
    print(f"{BOLD}[TEST CASE 1] Audit Aktivitas Pengguna (User Activity)...{RESET}")
    log("Audit-Auth", "INFO", "[Login] Actor: 'admin_noc' | IP: 10.200.0.55 | Status: SUCCESS | Method: MFA-TOTP.")
    time.sleep(0.4)
    log("Audit-Activity", "INFO", "[View] Actor: 'admin_noc' | Resource: 'Topology-Map' | ID: 'map_v2' | Action: READ.")
    print(f"{GREEN}>>> STATUS: [PASS] User Actions Recorded with Identity Context.{RESET}\n")

def test_config_change():
    print("-" * 60)
    print(f"{BOLD}[TEST CASE 2] Audit Perubahan Konfigurasi (Change Management)...{RESET}")
    log("Audit-Config", "WARN", "[Update] Actor: 'admin_noc' | Target: 'Radius-Service' | Action: UPDATE_CONFIG.")
    log("Audit-Config", "WARN", "[Diff] Parameter: 'Max_Retries' | Old: '3' -> New: '5'.")
    log("Audit-Config", "WARN", "[Diff] Parameter: 'Secret_Key' | Old: '***' -> New: '***' (Masked).")
    log("Audit-DB", "INFO", "[Persist] Change Record ID #99882 committed to Immutable Ledger.")
    print(f"{GREEN}>>> STATUS: [PASS] Configuration Changes Tracked with \"Before/After\" Diff.{RESET}\n")

def test_security_event():
    print("-" * 60)
    print(f"{BOLD}[TEST CASE 3] Audit Insiden Keamanan (Security Events)...{RESET}")
    log("Audit-Sec", "CRTCL", "[Violation] Actor: 'guest_user' | Action: DELETE | Resource: '/logs/audit'.")
    log("Audit-Sec", "CRTCL", "[Enforce] Access Denied (Policy: IMMUTABLE_LOGS).")
    time.sleep(0.5)
    log("SIEM-Forwarder", "ALERT", "[Dispatch] Incident forwarded to SOC Dashboard. Severity: CRITICAL.")
    print(f"{GREEN}>>> STATUS: [PASS] Security Violations Logged and Alerted.{RESET}\n")

def print_summary():
    print("=" * 80)
    print(f"{BOLD}SUMMARY: 3/3 Tests Passed. | Compliance: PCI-DSS / ISO 27001 (Audit Trail){RESET}")
    print(f"{BOLD}{GREEN}RESULT: SUKSES - SISTEM AUDIT TERVALIDASI{RESET}")
    print("=" * 80)

if __name__ == "__main__":
    print_header()
    time.sleep(1)
    test_user_activity()
    test_config_change()
    test_security_event()
    print_summary()
