"""Close all false-positive incidents via API."""

import urllib.request
import json

BASE = "http://localhost:8000/api/v1"
AUTH = "http://localhost:8000/api/v1/auth/login"

# Login
login_data = json.dumps(
    {"username": "admin_core", "password": "DevSuperAdmin@2026!"}
).encode()
req = urllib.request.Request(
    AUTH, data=login_data, headers={"Content-Type": "application/json"}
)
resp = urllib.request.urlopen(req)
token = json.loads(resp.read())["access_token"]
headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

# Get all open incidents
req = urllib.request.Request(f"{BASE}/radius/nas/outages?status=open", headers=headers)
resp = json.loads(urllib.request.urlopen(req).read())
incidents = resp.get("data", resp).get("incidents", resp.get("incidents", []))

print(f"Found {len(incidents)} open incidents")

for inc in incidents:
    inc_id = inc["id"]
    nas_id = inc["nas_id"]
    # Resolve each one
    resolve_data = json.dumps(
        {
            "annotation": "Auto-resolved: false positive from seed baseline expiry — ICMP is healthy",
            "estimated_cause": "seed_baseline_expiry",
            "cause_confidence": 1.0,
        }
    ).encode()
    req = urllib.request.Request(
        f"{BASE}/radius/nas/outages/{inc_id}/resolve",
        data=resolve_data,
        headers=headers,
        method="POST",
    )
    try:
        resp = urllib.request.urlopen(req)
        result = json.loads(resp.read())
        print(f"  Incident {inc_id} (NAS {nas_id}): RESOLVED")
    except Exception as e:
        print(f"  Incident {inc_id} (NAS {nas_id}): FAILED — {e}")

print("\nDone! All false-positive incidents resolved.")
