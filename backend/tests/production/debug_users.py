import requests

BASE_URL = "http://127.0.0.1:8000/api/v1"
ADMIN_EMAIL = "admin@campus.nms"
ADMIN_PASSWORD = "DevAdmin@Cniap2025!"


def get_token():
    try:
        response = requests.post(
            f"{BASE_URL}/login/access-token",
            data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
            timeout=10,
        )
        if response.status_code == 200:
            return response.json().get("access_token")
        return None
    except Exception:
        return None


token = get_token()
headers = {"Authorization": f"Bearer {token}"}

try:
    r = requests.get(f"{BASE_URL}/radius/users", headers=headers, timeout=10)
except Exception as e:
    print(f"Request failed: {e}")  # noqa: T201

try:
    r = requests.get(
        f"{BASE_URL}/radius/users?search=radius_test_user_v1",
        headers=headers,
        timeout=10,
    )
except Exception as e:
    print(f"Request failed: {e}")  # noqa: T201
