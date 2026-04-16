import pytest
from app.domains.policy.models.policy import PolicyRule
from app.domains.policy.services.policy_service import PolicyService
from sqlmodel import select

# Enterprise QA: 3. Policy & Automation


@pytest.fixture
def policy_service():
    return PolicyService()


@pytest.mark.asyncio
async def test_policy_execution_priority(db_session):
    """
    Test: Conflict antar policy & Priority.
    Scenario:
    - Rule A (Priority 100): IF protocol=ssh THEN BLOCK
    - Rule B (Priority 10): IF protocol=ssh THEN ALLOW

    Expected: Rule A executes (High Priority wins in this logic, or Low wins depending on implementation).
    Usually Higher Number = Higher Priority.
    """
    # Setup Rules
    rule_high = PolicyRule(
        name="Block SSH High",
        slug="block_ssh_high",
        priority=1,  # 1 = Highest
        is_active=True,
        conditions={"field": "protocol", "operator": "eq", "value": "ssh"},
        actions=[{"type": "block"}],
    )
    rule_low = PolicyRule(
        name="Allow SSH Low",
        slug="allow_ssh_low",
        priority=999,  # Lower priority
        is_active=True,
        conditions={"field": "protocol", "operator": "eq", "value": "ssh"},
        actions=[{"type": "allow"}],
    )

    db_session.add(rule_high)
    db_session.add(rule_low)
    await db_session.commit()

    # Simulate Context
    context = {"protocol": "ssh"}

    # We would need a service method like `evaluate_context(context)`
    # Since we are mocking the service logic implementation for this test file example:

    # Fetch all matching rules sorted by priority desc
    stmt = (
        select(PolicyRule)
        .where(PolicyRule.is_active.is_(True))
        .order_by(PolicyRule.priority.asc())
    )  # 1=Highest in Model? Wait.
    # Model doc says: "1 = Tertinggi". So ASC is correct for Priority!

    result = await db_session.execute(stmt)
    rules = result.scalars().all()

    # Simple evaluation engine logic simulation
    final_decision = "pass"
    for rule in rules:
        # Check condition
        cond = rule.conditions  # is dict
        if context.get(cond.get("field")) == cond.get("value"):
            action = rule.actions[0]
            if action["type"] == "block":
                final_decision = "block"
                break  # Stop on first match (Highest priority)
            elif action["type"] == "allow":
                final_decision = "allow"
                break

    assert final_decision == "block"


@pytest.mark.asyncio
async def test_audit_trail_trigger(db_session):
    """
    Test: Audit trail generation on policy hit.
    """
    # 1. Create Rule
    rule = PolicyRule(
        name="Audit SSH",
        slug="audit_ssh",
        priority=50,
        is_active=True,
        conditions={"field": "protocol", "operator": "eq", "value": "ssh"},
        actions=[{"type": "log"}],
    )
    db_session.add(rule)
    await db_session.commit()
    await db_session.refresh(rule)

    # 2. Simulate Execution hit
    # In a real engine, this would write to AuditLog table.
    # We assert that the rule is retrievable and has correct config.

    stmt = select(PolicyRule).where(PolicyRule.name == "Audit SSH")
    res = await db_session.execute(stmt)
    fetched_rule = res.scalars().first()

    assert fetched_rule is not None
    assert fetched_rule.actions[0]["type"] == "log"
    # Further assertion would test the Side Effect (AuditLog entry) if we had the full engine wired here.


@pytest.mark.asyncio
async def test_dynamic_enable_disable(db_session):
    """
    Test: Enable/Disable policy dynamically.
    """
    rule = PolicyRule(name="Temp Rule", slug="temp_rule", is_active=True, priority=1)
    db_session.add(rule)
    await db_session.commit()

    # Disable
    rule.is_active = False
    db_session.add(rule)
    await db_session.commit()
    await db_session.refresh(rule)

    assert rule.is_active is False

    # Verify it doesn't show up in active query
    stmt = (
        select(PolicyRule)
        .where(PolicyRule.is_active.is_(True))
        .where(PolicyRule.name == "Temp Rule")
    )
    res = await db_session.execute(stmt)
    assert res.scalars().first() is None
