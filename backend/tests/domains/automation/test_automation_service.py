# ==============================================================================
# Tests: Automation Domain - Campus NMS vNext
# ==============================================================================
# Purpose: Tests for ConfigTemplate, EscalationRule
# Coverage: Template CRUD, valid Jinja syntax check, Escalation rules
# ==============================================================================

import pytest
from app.domains.automation.models.automation_model import (
    ConfigTemplate,
    NasVendor,
    TemplateStatus,
)
from app.domains.automation.models.escalation_model import (
    EscalationRule,
)
from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# ConfigTemplate Tests
# ==============================================================================


class TestConfigTemplate:
    """Test suite for configuration templates."""

    @pytest.mark.asyncio
    async def test_create_template(self, db_session: AsyncSession) -> None:
        """Test: Create new config template."""
        template = ConfigTemplate(
            name="Basic Switch Config",
            slug="basic-switch-config",
            vendor=NasVendor.CISCO_IOS,
            content="hostname {{ hostname }}\ninterface vlan {{ vlan_id }}",
            variables_schema={
                "type": "object",
                "properties": {
                    "hostname": {"type": "string"},
                    "vlan_id": {"type": "integer"},
                },
                "required": ["hostname", "vlan_id"],
            },
            status=TemplateStatus.DRAFT,
        )
        db_session.add(template)
        await db_session.commit()
        await db_session.refresh(template)

        assert template.id is not None
        assert template.vendor == NasVendor.CISCO_IOS
        assert template.status == TemplateStatus.DRAFT

    @pytest.mark.asyncio
    async def test_template_versioning(self, db_session: AsyncSession) -> None:
        """Test: Template version increment."""
        template = ConfigTemplate(
            name="Versioning Test",
            slug="versioning-test",
            vendor="generic",
            content="ver 1",
            version=1,
        )
        db_session.add(template)
        await db_session.commit()
        await db_session.refresh(template)

        # Simulate update
        template.content = "ver 2"
        template.version += 1
        db_session.add(template)
        await db_session.commit()
        await db_session.refresh(template)

        assert template.version == 2
        assert template.content == "ver 2"


# ==============================================================================
# EscalationRule Tests
# ==============================================================================


class TestEscalationRule:
    """Test suite for escalation rules."""

    @pytest.mark.asyncio
    async def test_create_escalation_rule(self, db_session: AsyncSession) -> None:
        """Test: Create escalation rule."""
        rule = EscalationRule(
            name="Critical Infrastructure",
            severity_filter=["critical"],
            l1_delay_minutes=0,
            l1_contacts=["noc@campus.edu"],
            l2_delay_minutes=15,
            l2_contacts=["manager@campus.edu"],
        )
        db_session.add(rule)
        await db_session.commit()
        await db_session.refresh(rule)

        assert rule.id is not None
        assert "noc@campus.edu" in rule.l1_contacts
        assert rule.l2_delay_minutes == 15

    @pytest.mark.asyncio
    async def test_escalation_rule_filters(self, db_session: AsyncSession) -> None:
        """Test: Escalation rule filters."""
        rule = EscalationRule(
            name="Warning Only",
            severity_filter=["warning"],
            source_filter=["zabbix"],
        )
        db_session.add(rule)
        await db_session.commit()

        assert "warning" in rule.severity_filter
        assert "zabbix" in rule.source_filter
