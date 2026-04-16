import pytest
import respx
from app.integrations.mikrotik.mikrotik_api import MikrotikClient, MikrotikQueue
from httpx import Response


@pytest.fixture
def mikrotik_client():
    return MikrotikClient(
        host="192.168.88.1",
        username="admin",
        password="password",
    )


@pytest.mark.asyncio
async def test_health_check_success(mikrotik_client):
    with respx.mock(base_url="https://192.168.88.1:443/rest") as respx_mock:
        respx_mock.get("/system/resource").mock(
            return_value=Response(
                200,
                json=[
                    {
                        "version": "7.8",
                        "uptime": "1d",
                        "cpu-load": "5",
                    },
                ],
            ),
        )

        health = await mikrotik_client.health_check()
        assert health["connected"] is True
        assert health["version"] == "7.8"


@pytest.mark.asyncio
async def test_get_queues(mikrotik_client):
    with respx.mock(base_url="https://192.168.88.1:443/rest") as respx_mock:
        respx_mock.get("/queue/simple").mock(
            return_value=Response(
                200,
                json=[
                    {
                        ".id": "*1",
                        "name": "queue1",
                        "target": "1.1.1.1/32",
                        "max-limit": "10M/10M",
                    },
                    {".id": "*2", "name": "queue2", "target": "2.2.2.2/32"},
                ],
            ),
        )

        queues = await mikrotik_client.get_queues()
        assert len(queues) == 2
        assert queues[0].name == "queue1"
        assert queues[0].max_limit == "10M/10M"


@pytest.mark.asyncio
async def test_add_queue_new(mikrotik_client):
    with respx.mock(base_url="https://192.168.88.1:443/rest") as respx_mock:
        # 0. Initial Idempotent PUT attempt (fails because we want to test fallback)
        respx_mock.put("/queue/simple/new_queue").mock(return_value=Response(404))

        # 1. Search returns empty
        respx_mock.get("/queue/simple", params={"name": "new_queue"}).mock(
            return_value=Response(200, json=[]),
        )

        # 2. Create (PUT to collection)
        create_route = respx_mock.put("/queue/simple").mock(
            return_value=Response(201, json={".id": "*3"}),
        )

        q = MikrotikQueue(name="new_queue", target="192.168.1.50", max_limit="5M/5M")
        result = await mikrotik_client.add_queue(q)

        assert result is True
        assert create_route.called


@pytest.mark.asyncio
async def test_add_queue_update(mikrotik_client):
    with respx.mock(base_url="https://192.168.88.1:443/rest") as respx_mock:
        # 0. Initial Idempotent PUT attempt
        respx_mock.put("/queue/simple/existing_queue").mock(return_value=Response(404))

        # 1. Search returns existing
        respx_mock.get("/queue/simple", params={"name": "existing_queue"}).mock(
            return_value=Response(200, json=[{".id": "*99"}]),
        )

        # 2. Update (PATCH to ID)
        update_route = respx_mock.patch("/queue/simple/*99").mock(
            return_value=Response(200, json={".id": "*99"}),
        )

        q = MikrotikQueue(name="existing_queue", target="192.168.1.50")
        result = await mikrotik_client.add_queue(q)

        assert result is True
        assert update_route.called


@pytest.mark.asyncio
async def test_add_ip_to_firewall(mikrotik_client):
    with respx.mock(base_url="https://192.168.88.1:443/rest") as respx_mock:
        respx_mock.put("/ip/firewall/address-list").mock(
            return_value=Response(201, json={".id": "*50"}),
        )

        result = await mikrotik_client.add_ip_to_list(
            "blocked_users",
            "10.0.0.99",
            timeout="1h",
        )
        assert result is True
