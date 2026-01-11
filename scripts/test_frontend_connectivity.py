import sys
import time

import requests

# Configuration
FRONTEND_URL = "http://127.0.0.1:3000"
BACKEND_URL = "http://127.0.0.1:8000"
TIMEOUT = 15  # Increased for Next.js Dev Mode compiling

COLORS = {
    "HEADER": "\033[95m",
    "OKGREEN": "\033[92m",
    "WARNING": "\033[93m",
    "FAIL": "\033[91m",
    "ENDC": "\033[0m",
    "BOLD": "\033[1m",
}

def print_status(message, status):
    if status == "PASS":
        print(f"{message:.<60} {COLORS['OKGREEN']}[PASS]{COLORS['ENDC']}")
    elif status == "FAIL":
        print(f"{message:.<60} {COLORS['FAIL']}[FAIL]{COLORS['ENDC']}")
    elif status == "WARN":
        print(f"{message:.<60} {COLORS['WARNING']}[WARN]{COLORS['ENDC']}")

def check_url(url, description, expected_codes=[200]):
    try:
        start_time = time.time()
        response = requests.get(url, timeout=TIMEOUT)
        duration = (time.time() - start_time) * 1000
        
        if response.status_code in expected_codes:
            print_status(f"Checked {description} ({duration:.0f}ms)", "PASS")
            return True
        else:
            print_status(f"Checked {description} (Got {response.status_code})", "FAIL")
            return False
    except requests.exceptions.ConnectionError:
        print_status(f"Checked {description} (Connection Refused)", "FAIL")
        return False
    except  requests.exceptions.ReadTimeout:
        print_status(f"Checked {description} (TIMEOUT > {TIMEOUT}s)", "FAIL")
        return False
    except Exception as e:
        print_status(f"Checked {description} ({str(e)})", "FAIL")
        return False

def run_connectivity_test():
    print(f"{COLORS['BOLD']}CNIAP Frontend-Backend Connectivity Auto-Test v2{COLORS['ENDC']}")
    print("=" * 70)

    # 1. Backend Health Direct
    print(f"\n{COLORS['HEADER']}[1] Backend Direct Health Check{COLORS['ENDC']}")
    backend_up = check_url(f"{BACKEND_URL}/health", "Direct Backend API Health")
    
    if not backend_up:
        print(f"{COLORS['FAIL']}CRITICAL: Backend seems down. Proxy tests might fail.{COLORS['ENDC']}")

    # 2. Frontend Page Availability (SSR/Static)
    print(f"\n{COLORS['HEADER']}[2] Frontend Page Availability{COLORS['ENDC']}")
    pages = [
        ("/", "Home/Login Page"),
        ("/monitoring", "Monitoring Dashboard"),
        ("/sessions", "Active Sessions"),
        ("/academic", "Academic Analytics"),
        ("/settings", "Settings Page")
    ]
    
    frontend_results = []
    # Sequential instead of parellel to avoid hammering dev server
    for path, name in pages:
        res = check_url(f"{FRONTEND_URL}{path}", name)
        frontend_results.append(res)

    # 3. Proxy Connectivity (Frontend -> Backend)
    print(f"\n{COLORS['HEADER']}[3] Frontend -> Backend Proxy Linkage{COLORS['ENDC']}")
    # This tests if Next.js rewrites /api/v1/* to http://backend:8000/api/v1/* correctly
    # Using /api/v1/openapi.json because it is a guaranteed public endpoint in main.py
    proxy_up = check_url(f"{FRONTEND_URL}/api/v1/openapi.json", "Proxy API Check (/api/v1/openapi.json)")
    
    if proxy_up:
        print(f"\n{COLORS['OKGREEN']}SUCCESS: Frontend is successfully talking to Backend!{COLORS['ENDC']}")
    else:
        print(f"\n{COLORS['FAIL']}FAILURE: Frontend cannot reach Backend via /api/v1 proxy.{COLORS['ENDC']}")
        print("Possible causes:")
        print(" - Backend container is not running (backend:8000)")
        print(" - Next.js rewrites configuration is incorrect.")
        print(" - Docker network isolation issues.")

    # Summary
    success_count = sum(frontend_results) + (1 if backend_up else 0) + (1 if proxy_up else 0)
    total_tests = len(pages) + 2
    
    print("-" * 70)
    print(f"Tests Passed: {success_count}/{total_tests}")
    
    if success_count == total_tests:
        print(f"{COLORS['OKGREEN']}{COLORS['BOLD']}ALL SYSTEMS OPTIMAL.{COLORS['ENDC']}")
        sys.exit(0)
    else:
        print(f"{COLORS['FAIL']}{COLORS['BOLD']}SYSTEM DEGRADED.{COLORS['ENDC']}")
        sys.exit(1)

if __name__ == "__main__":
    try:
        run_connectivity_test()
    except KeyboardInterrupt:
        print("\nTest cancelled.")
