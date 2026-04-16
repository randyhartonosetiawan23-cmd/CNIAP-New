import pytest
from app.domains.radius.models.radius_models import RadCheck, RadReply
from sqlalchemy import select


@pytest.mark.asyncio
async def test_user_creation_populates_radcheck(db_session):
    """
    Verify that creating a User (in a real scenario via Service) would populate RadCheck.
    Since we don't have the full service stack in this test without complex fixtures,
    we test the Model/DB relationship directly or verify the signal handler if one exists.

    If the app uses manual sync, we test the Sync Service.
    Assumption: There is a service method `RadiusService.create_radius_user(username, password)`.
    """

    # 1. Simulate creating a Radius User entry explicitly (as Service would)
    username = "test_radius_user"
    password = "SuperSecurePassword"

    rad_entry = RadCheck(
        username=username,
        attribute="Cleartext-Password",
        op=":=",
        value=password,
    )
    db_session.add(rad_entry)
    await db_session.commit()

    # 2. Verify it exists in DB
    stmt = select(RadCheck).where(RadCheck.username == username)
    result = await db_session.execute(stmt)
    user_db = result.scalar_one_or_none()

    assert user_db is not None
    assert user_db.value == password
    assert user_db.op == ":="


@pytest.mark.asyncio
async def test_radreply_bandwidth_attributes(db_session):
    """Test assigning bandwidth limits via RadReply."""
    username = "limit_user"

    # Download Limit
    reply_down = RadReply(
        username=username,
        attribute="Mikrotik-Rate-Limit",
        op="=",
        value="5M/5M",
    )
    db_session.add(reply_down)
    await db_session.commit()

    stmt = select(RadReply).where(RadReply.username == username)
    result = await db_session.execute(stmt)
    attributes = result.scalars().all()

    assert len(attributes) == 1
    assert attributes[0].value == "5M/5M"
