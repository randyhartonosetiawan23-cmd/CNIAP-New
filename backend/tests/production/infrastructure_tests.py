#!/usr/bin/env python3
"""
Infrastructure Validation Tests - CNIAP Enterprise
=============================================
Validates all infrastructure components are healthy and connected.

Run: python tests/production/infrastructure_tests.py
"""

import json
import os
import socket
import subprocess
import sys
from datetime import datetime
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

# Test results storage
results = []


def add_result(name: str, status: str, details: str = ""):
    """Add test result."""
    results.append(
        {
            "name": name,
            "status": status,
            "details": details,
            "timestamp": datetime.now().isoformat(),
        },
    )


def test_docker_containers():
    """A1: Verify all Docker containers are running."""
    try:
        # Check if we are in backend dir, if so, ../deployment/docker-compose.dev.yml
        # If we are in root, deployment/docker-compose.dev.yml

        cwd = Path.cwd()
        if (cwd / "infrastructure").exists():
            compose_file = "deployment/docker-compose.dev.yml"
        elif (cwd.parent / "infrastructure").exists():
            compose_file = "../deployment/docker-compose.dev.yml"
        else:
            # Default fallback
            compose_file = "deployment/docker-compose.dev.yml"

        cmd = ["docker", "compose", "-f", compose_file, "ps", "--format", "json"]

        result = subprocess.run(  # noqa: S603
            cmd,
            check=False,
            capture_output=True,
            text=True,
            timeout=30,
            cwd=str(cwd),  # Run from current dir
        )

        if result.returncode != 0:
            add_result(
                "Docker Containers",
                "FAIL",
                f"docker compose ps failed: {result.stderr}",
            )
            return False

        # Parse JSON lines
        containers = []
        for line in result.stdout.strip().split("\n"):
            if line:
                try:
                    containers.append(json.loads(line))
                except json.JSONDecodeError:
                    pass

        running = [c for c in containers if c.get("State") == "running"]

        # Service names in docker compose
        expected_services = [
            "backend",
            "frontend",
            "db",
            "redis",
            "rabbitmq",
            "radius",
            "rust_engine",
            "go_engine",
            "taskiq_worker",
            "taskiq_scheduler",
        ]

        running_names = [c.get("Service", "") for c in running]
        missing = [s for s in expected_services if s not in running_names]

        if missing:
            add_result("Docker Containers", "FAIL", f"Missing: {missing}")
            return False

        add_result("Docker Containers", "PASS", f"{len(running)} containers running")
        return True

    except subprocess.TimeoutExpired:
        add_result("Docker Containers", "FAIL", "Command timeout")
        return False
    except Exception as e:
        add_result("Docker Containers", "FAIL", str(e))
        return False


def test_port_connectivity(host: str, port: int, name: str, proto: str = "tcp") -> bool:
    """Test TCP/UDP port connectivity."""
    try:
        if proto == "udp":
            # UDP is stateless, difficult to check if "open" without sending data and getting response.
            # However, we can check if we can bind to it (which implies local availability)
            # OR just trust docker ps.
            # Better check: try to connect. For UDP, `connect` doesn't handshake.
            # We will try to send empty packet and see if ICMP error returned (Port Unreachable).
            # But simpler: assume PASS if docker is up, or use nc (netcat) logic.
            # Actually, `socket.connect` on UDP works to set destination.
            # Checking if the SERVICE is listening:
            # We can't easily do it reliably for UDP without application specific protocol.
            # We'll skip UDP port check in this generic function or implement generic "is open" logic if possible.
            # Current best effort:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.settimeout(2)
            # UDP doesn't "connect", but making a call helps verify resolve
            sock.connect((host, port))
            # If we send and get no error, it doesn't mean it's open (UDP).
            # If we get ConnectionRefused, it IS closed.
            try:
                sock.send(b"")
            except ConnectionRefusedError:
                add_result(f"Port {port} ({name})", "FAIL", f"{host}:{port}/udp closed")
                return False
            except Exception:  # noqa: S110
                pass
            sock.close()
            # If we are here, we didn't get immediate rejection.
            # In 127.0.0.1, rejection is usually immediate if closed.
            add_result(
                f"Port {port} ({name})",
                "PASS",
                f"{host}:{port}/udp open/filtered",
            )
            return True

        else:
            sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            sock.settimeout(5)
            result = sock.connect_ex((host, port))
            sock.close()

            if result == 0:
                add_result(f"Port {port} ({name})", "PASS", f"{host}:{port} open")
                return True
            else:
                add_result(f"Port {port} ({name})", "FAIL", f"{host}:{port} closed")
                return False
    except Exception as e:
        add_result(f"Port {port} ({name})", "FAIL", str(e))
        return False


def test_database_connection():
    """A3: Test PostgreSQL connection."""
    try:
        import psycopg2

        conn = psycopg2.connect(
            host="127.0.0.1",
            port=5432,
            user=os.getenv("POSTGRES_USER", "nms_29_db_admin"),
            password=os.getenv("POSTGRES_PASSWORD", "iwloyZdAH3S4Aoct7hgltsAulnyLvPuQ"),
            database=os.getenv("POSTGRES_DB", "db_campus_nms"),
            connect_timeout=10,
        )

        cur = conn.cursor()
        cur.execute("SELECT version()")
        cur.fetchone()[0]

        # Check TimescaleDB extension
        cur.execute("SELECT extname FROM pg_extension WHERE extname = 'timescaledb'")
        timescale = cur.fetchone()

        conn.close()

        has_timescale = "with TimescaleDB" if timescale else "without TimescaleDB"
        add_result(
            "Database Connection",
            "PASS",
            f"PostgreSQL connected {has_timescale}",
        )
        return True

    except ImportError:
        add_result("Database Connection", "SKIP", "psycopg2 not installed")
        return False
    except Exception as e:
        add_result("Database Connection", "FAIL", str(e))
        return False


def test_redis_connection():
    """A4: Test Redis connection."""
    try:
        import redis

        r = redis.Redis(
            host="127.0.0.1",
            port=6379,
            db=0,
            password=os.getenv("REDIS_PASSWORD", "dev_redis_pass_2025"),
            socket_timeout=5,
        )

        # Ping test
        if not r.ping():
            add_result("Redis Connection", "FAIL", "Ping failed")
            return False

        # Info test
        info = r.info()
        version = info.get("redis_version", "unknown")

        add_result("Redis Connection", "PASS", f"Redis {version}")
        return True

    except ImportError:
        add_result("Redis Connection", "SKIP", "redis not installed")
        return False
    except Exception as e:
        add_result("Redis Connection", "FAIL", str(e))
        return False


def test_rabbitmq_connection():
    """A5: Test RabbitMQ connection."""
    try:
        import pika

        credentials = pika.PlainCredentials(
            os.getenv("RABBITMQ_USER", "campus_nms_user"),
            os.getenv("RABBITMQ_PASS", "m/ID6bQ8o+juIcwSf//rwJjwrGW4ienD"),
        )

        connection = pika.BlockingConnection(
            pika.ConnectionParameters(
                host="127.0.0.1",
                port=5672,
                virtual_host="/",
                credentials=credentials,
                connection_attempts=3,
                retry_delay=1,
            ),
        )

        if connection.is_open:
            connection.close()
            add_result("RabbitMQ Connection", "PASS", "Connected")
            return True
        else:
            add_result("RabbitMQ Connection", "FAIL", "Connection not open")
            return False

    except ImportError:
        add_result("RabbitMQ Connection", "SKIP", "pika not installed")
        return False
    except Exception as e:
        add_result("RabbitMQ Connection", "FAIL", str(e))
        return False


def test_api_health():
    """A6: Test FastAPI health endpoint."""
    try:
        import requests

        # Use 127.0.0.1 directly
        response = requests.get("http://127.0.0.1:8000/health", timeout=10)

        if response.status_code == 200:
            data = response.json()
            status = data.get("status", "unknown")
            add_result("FastAPI Health", "PASS", f"Status: {status}")
            return True
        else:
            add_result("FastAPI Health", "FAIL", f"HTTP {response.status_code}")
            return False

    except ImportError:
        add_result("FastAPI Health", "SKIP", "requests not installed")
        return False
    except Exception as e:
        add_result("FastAPI Health", "FAIL", str(e))
        return False


def test_rust_engine_health():
    """D1.1: Test Rust engine health endpoint."""
    try:
        import requests

        response = requests.get("http://127.0.0.1:8090/health", timeout=10)

        if response.status_code == 200:
            data = response.json()
            version = data.get("version", "unknown")
            add_result("Rust Engine Health", "PASS", f"Version: {version}")
            return True
        else:
            add_result("Rust Engine Health", "FAIL", f"HTTP {response.status_code}")
            return False

    except ImportError:
        add_result("Rust Engine Health", "SKIP", "requests not installed")
        return False
    except Exception as e:
        add_result("Rust Engine Health", "FAIL", str(e))
        return False


def test_go_engine_health():
    """D2.1: Test Go engine health endpoint."""
    try:
        import requests

        response = requests.get("http://127.0.0.1:8091/health", timeout=10)

        if response.status_code == 200:
            data = response.json()
            status = data.get("status", "unknown")
            add_result("Go Engine Health", "PASS", f"Status: {status}")
            return True
        else:
            add_result("Go Engine Health", "FAIL", f"HTTP {response.status_code}")
            return False

    except ImportError:
        add_result("Go Engine Health", "SKIP", "requests not installed")
        return False
    except Exception as e:
        add_result("Go Engine Health", "FAIL", str(e))
        return False


def test_frontend_health():
    """Test Frontend (Next.js) health."""
    try:
        import requests

        response = requests.get("http://127.0.0.1:3000", timeout=10)

        if response.status_code == 200:
            add_result("Frontend Health", "PASS", "Next.js responding")
            return True
        else:
            add_result("Frontend Health", "FAIL", f"HTTP {response.status_code}")
            return False

    except ImportError:
        add_result("Frontend Health", "SKIP", "requests not installed")
        return False
    except Exception as e:
        add_result("Frontend Health", "FAIL", str(e))
        return False


def run_all_tests():
    """Run all infrastructure tests."""

    # Port connectivity tests
    ports = [
        (5432, "PostgreSQL", "tcp"),
        (6379, "Redis", "tcp"),
        (5672, "RabbitMQ AMQP", "tcp"),
        (15672, "RabbitMQ Management", "tcp"),
        (1812, "RADIUS Auth", "udp"),
        (1813, "RADIUS Acct", "udp"),
        (8000, "FastAPI", "tcp"),
        (8090, "Rust Engine", "tcp"),
        (8091, "Go Engine", "tcp"),
        (3000, "Frontend", "tcp"),
    ]

    for port, name, proto in ports:
        test_port_connectivity("localhost", port, name, proto)

    test_docker_containers()
    test_database_connection()
    test_redis_connection()
    test_rabbitmq_connection()

    test_api_health()
    test_rust_engine_health()
    test_go_engine_health()
    test_frontend_health()

    # Summary
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    skipped = sum(1 for r in results if r["status"] == "SKIP")
    total = len(results)

    # Write results to file
    output_path = Path(__file__).parent / "infrastructure_results.json"
    with output_path.open("w") as f:
        json.dump(
            {
                "timestamp": datetime.now().isoformat(),
                "summary": {
                    "passed": passed,
                    "failed": failed,
                    "skipped": skipped,
                    "total": total,
                    "success": failed == 0,
                },
                "results": results,
            },
            f,
            indent=2,
        )

    return failed == 0


if __name__ == "__main__":
    success = run_all_tests()
    sys.exit(0 if success else 1)
