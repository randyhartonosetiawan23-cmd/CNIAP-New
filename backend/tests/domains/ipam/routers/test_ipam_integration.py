import pytest
from app.domains.ipam.models import IPAddress, Subnet


@pytest.mark.asyncio
async def test_ipam_flow(db_session):
    # 1. Create Subnet
    subnet = Subnet(
        cidr="192.168.100.0/24",
        name="Test Subnet",
        vlan_id=None,
        gateway="192.168.100.1",
        description="Integration Test",
    )
    db_session.add(subnet)
    await db_session.commit()
    await db_session.refresh(subnet)

    # 2. Allocate First IP (Manual)
    ip1 = IPAddress(
        subnet_id=subnet.id,
        address="192.168.100.2",
        status="active",
        description="Manual Alloc",
    )
    db_session.add(ip1)
    await db_session.commit()

    # 3. Import Service to test logic directly (Mocking API call)
    from app.domains.ipam.services.ipam_service import ipam_service

    # Test Utilization
    stats = await ipam_service.get_subnet_utilization(db_session, subnet.id)
    assert stats["allocated"] == 1
    assert stats["total_hosts"] == 254

    # Test Next IP
    # Should be .3 because .1 (gateway) skipped, .2 taken
    next_ip = await ipam_service.get_next_available_ip(db_session, subnet.id)
    assert next_ip == "192.168.100.3"

    # Allocate via service
    from app.domains.ipam.schemas import IPAddressCreate

    new_ip = await ipam_service.allocate_ip(
        db_session,
        subnet.id,
        IPAddressCreate(address=next_ip, status="reserved", subnet_id=subnet.id),
    )
    assert str(new_ip.address) == "192.168.100.3"

    # Test Next IP again -> .4
    next_ip_2 = await ipam_service.get_next_available_ip(db_session, subnet.id)
    assert next_ip_2 == "192.168.100.4"
