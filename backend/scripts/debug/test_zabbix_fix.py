import asyncio

import httpx
from rich.console import Console

console = Console()

# Configuration
API_URL = "http://127.0.0.1:8000/api/v1/zabbix"  # Internal URL
LOGIN_URL = "http://127.0.0.1:8000/api/v1/auth/login"
USERNAME = "admin_core"
PASSWORD = "DevAdmin@Cniap2025!"  # noqa: S105


async def test_zabbix_endpoints() -> None:
    async with httpx.AsyncClient(timeout=30) as client:
        # 1. Login
        console.print("[bold blue]Logging in...[/bold blue]")
        try:
            resp = await client.post(
                LOGIN_URL,
                json={"username": USERNAME, "password": PASSWORD},
            )
            resp.raise_for_status()
            token = resp.json()["access_token"]
            console.print("[green]Login successful[/green]")
            headers = {"Authorization": f"Bearer {token}"}
        except Exception as e:
            console.print(f"[red]Login failed: {e}[/red]")
            if hasattr(e, "response"):
                console.print(e.response.text)
            return

        # 2. Test Get Dashboard
        console.print("\n[bold blue]Testing Dashboard Summary...[/bold blue]")
        try:
            resp = await client.get(f"{API_URL}/dashboard", headers=headers)
            if resp.status_code == 200:
                console.print(f"[green]Dashboard Success:[/green] {resp.json().keys()}")
            else:
                console.print(
                    f"[red]Dashboard Failed ({resp.status_code}):[/red] {resp.text}"
                )
        except Exception as e:
            console.print(f"[red]Dashboard Error: {e}[/red]")

        # 3. Test Get Problems
        console.print("\n[bold blue]Testing Problems List...[/bold blue]")
        try:
            resp = await client.get(
                f"{API_URL}/problems?severity_min=2&limit=10", headers=headers
            )
            if resp.status_code == 200:
                data = resp.json()
                console.print(
                    f"[green]Problems Success:[/green] Got {len(data)} problems"
                )
                if data:
                    console.print(f"Sample: {data[0]}")
            else:
                console.print(
                    f"[red]Problems Failed ({resp.status_code}):[/red] {resp.text}"
                )
        except Exception as e:
            console.print(f"[red]Problems Error: {e}[/red]")


if __name__ == "__main__":
    asyncio.run(test_zabbix_endpoints())
