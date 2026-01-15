import pytest


@pytest.mark.asyncio
async def test_hotspot_voucher_crud_flow(auth_async_client, api_base_url):
    # 1) Create voucher template
    tpl_payload = {
        "name": "Test Plan",
        "description": "Pytest plan",
        "session_timeout_minutes": 30,
        "simultaneous_use": 1,
        "max_down_kbps": 2048,
        "max_up_kbps": 1024,
        "max_data_mb": 0,
        "price": 0.0,
    }

    tpl_resp = await auth_async_client.post(
        f"{api_base_url}/hotspot/templates", json=tpl_payload
    )
    assert tpl_resp.status_code == 200
    tpl_data = tpl_resp.json().get("data")
    assert tpl_data
    template_id = tpl_data["id"]

    # 2) Generate vouchers (count=2)
    gen_resp = await auth_async_client.post(
        f"{api_base_url}/hotspot/vouchers/generate",
        json={"template_id": template_id, "count": 2},
    )
    assert gen_resp.status_code == 200
    gen_body = gen_resp.json()
    assert gen_body.get("status") == "success"
    assert gen_body.get("batch_id")

    # 3) List vouchers and capture one id
    list_resp = await auth_async_client.get(f"{api_base_url}/hotspot/vouchers")
    assert list_resp.status_code == 200
    assert "X-Total-Count" in list_resp.headers
    vouchers = list_resp.json()
    assert isinstance(vouchers, list)
    assert vouchers
    voucher_id = vouchers[0]["id"]

    # 4) Get voucher detail
    detail_resp = await auth_async_client.get(
        f"{api_base_url}/hotspot/vouchers/{voucher_id}"
    )
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == voucher_id
    assert detail["code"]

    # 5) Update voucher status to USED
    update_resp = await auth_async_client.patch(
        f"{api_base_url}/hotspot/vouchers/{voucher_id}",
        json={"status": "used", "used_by_mac": "AA:BB:CC:DD:EE:FF"},
    )
    assert update_resp.status_code == 200
    updated = update_resp.json().get("data")
    assert updated
    assert updated["status"] == "used"
    assert updated["used_by_mac"] == "AA:BB:CC:DD:EE:FF"

    # 6) Void voucher (delete)
    delete_resp = await auth_async_client.delete(
        f"{api_base_url}/hotspot/vouchers/{voucher_id}"
    )
    assert delete_resp.status_code == 200
    deleted = delete_resp.json().get("data")
    assert deleted
    assert deleted["status"] == "void"
