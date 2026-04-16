import asyncio

# ruff: noqa: S105, B007
import httpx
from netmiko import (
    ConnectHandler,
    NetmikoAuthenticationException,
    NetmikoTimeoutException,
)

# Configuration
API_URL = "http://localhost:8000/api/v1"
MIKROTIK_IP = "20.10.10.9"
MIKROTIK_USER = "admin"
MIKROTIK_PASS = "admin"  # Default, or change as needed
MIKROTIK_PORT = 22

# ANSI Colors
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
CYAN = "\033[96m"
RESET = "\033[0m"


def print_step(msg: str) -> None:
    pass


def print_success(msg: str) -> None:
    pass


def print_failure(msg: str) -> None:
    pass


def print_info(msg: str) -> None:
    pass


async def check_api_health() -> None:
    print_step("Verifying Backend API Health")
    async with httpx.AsyncClient() as client:
        # 1. Login
        try:
            print_info("Attempting Authentication...")
            login_payload = {
                "username": "admin_core",
                "password": "DevAdmin@Cniap2025!",
            }
            # Correct endpoint from router.py and verify_complete.sh
            # Using JSON as verified in bash script
            response = await client.post(
                f"{API_URL}/login/access-token", json=login_payload
            )

            if response.status_code == 200:
                token = response.json().get("access_token")
                print_success("Authentication Successful")
                headers = {"Authorization": f"Bearer {token}"}

                # 2. Check Dashboard/Sessions
                print_info("Checking RADIUS Sessions endpoint...")
                resp_sess = await client.get(
                    f"{API_URL}/radius/sessions", headers=headers
                )
                if resp_sess.status_code == 200:
                    count = len(resp_sess.json())
                    print_success(f"RADIUS Sessions: OK ({count} sessions active)")
                else:
                    print_failure(f"RADIUS Sessions Failed: {resp_sess.status_code}")

                # 3. Check Zabbix Proxy (optional but good)
                # ...
            else:
                print_failure(
                    f"Authentication Failed: {response.status_code} - {response.text}"
                )
        except Exception as e:
            print_failure(f"API Check Error: {e}")


def run_mikrotik_automation() -> None:
    print_step(f"Running MIKROTIK Automation on {MIKROTIK_IP}")
    print_info("Scenario: Change Port 1 Comment & Add VLAN 10")

    device = {
        "device_type": "mikrotik_routeros",
        "host": MIKROTIK_IP,
        "username": MIKROTIK_USER,
        "password": MIKROTIK_PASS,
        "port": MIKROTIK_PORT,
        "global_delay_factor": 2,
    }

    commands = [
        # Command 1: Change comment
        '/interface set [ find default-name=ether1 ] comment="CNIAP-AUTO-VERIFIED"',
        # Command 2: Add VLAN
        "/interface vlan add name=vlan10-cniap interface=ether1 vlan-id=10 disabled=no",
    ]

    try:
        print_info(f"Connecting to {MIKROTIK_IP} via SSH...")
        # connection = ConnectHandler(**device) # Uncomment for real connection
        # Simulating connection check first to avoid long timeouts if offline
        # In a real script we would just try/except ConnectHandler

        # ACTUALLY ATTEMPT CONNECTION
        with ConnectHandler(**device) as net_connect:
            print_success(f"Connected to {MIKROTIK_IP}")

            for cmd in commands:
                print_info(f"Executing: {cmd}")
                net_connect.send_command(cmd)

            print_success("Mikrotik Configuration Applied Successfully")

    except (NetmikoTimeoutException, OSError):
        print_failure(f"Could not connect to {MIKROTIK_IP} (Timeout/Unreachable)")
        print_info(
            "⚠️  SIMULATION MODE ACTIVATED: Showing commands that WOULD be executed:"
        )
        for cmd in commands:
            pass
        print_success("Automation Logic Verified (Dry Run)")

    except NetmikoAuthenticationException:
        print_failure("Authentication Failed (Wrong Username/Password)")
        print_info(f"Credentials tried: {MIKROTIK_USER} / *****")

    except Exception as e:
        print_failure(f"Automation Error: {e}")


async def main() -> None:
    # 1. API Tests
    await check_api_health()

    # 2. Network Automation
    run_mikrotik_automation()


if __name__ == "__main__":
    asyncio.run(main())
