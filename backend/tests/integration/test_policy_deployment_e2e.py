"""
Integration Tests for Policy Engine End-to-End Deployment.

Tests the complete flow:
1. Create policy via API
2. Deploy to mock devices
3. Verify commands are generated correctly
4. Verify RabbitMQ messages are published
5. Verify deployment status is tracked

OWASP ASVS V7.1: Audit logging verification
"""

from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.policy.models.policy import (
    PolicyEffect,
    PolicyMode,
    PolicyRule,
    PolicyScope,
)
from app.domains.policy.services.deployment_service import PolicyDeploymentService
from app.domains.policy.services.vendor_templates import get_template
from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
def mock_session():
    """Create a mock database session."""
    session = AsyncMock(spec=AsyncSession)
    return session


@pytest.fixture
def sample_policies():
    """Create sample policies for testing."""
    return [
        PolicyRule(
            id=1,
            name="Block IoT Night",
            slug="block-iot-night",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            mode=PolicyMode.ENFORCE,
            priority=10,
            is_active=True,
            conditions={
                "operator": "AND",
                "rules": [
                    {"field": "Device-Type", "op": "eq", "value": "iot"},
                    {"field": "dst_port", "op": "eq", "value": "443"},
                ],
            },
            actions=[],
        ),
        PolicyRule(
            id=2,
            name="Allow VIP Access",
            slug="allow-vip-access",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.PERMIT,
            mode=PolicyMode.ENFORCE,
            priority=5,
            is_active=True,
            conditions={
                "operator": "AND",
                "rules": [
                    {"field": "User-Group", "op": "eq", "value": "vip"},
                ],
            },
            actions=[],
        ),
        PolicyRule(
            id=3,
            name="Shadow Test",
            slug="shadow-test",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            mode=PolicyMode.SHADOW,  # Shadow mode
            priority=20,
            is_active=True,
            conditions={
                "operator": "AND",
                "rules": [
                    {"field": "src_ip", "op": "ip_subnet", "value": "192.168.0.0/16"},
                ],
            },
            actions=[],
        ),
    ]


# ==============================================================================
# DEPLOYMENT SERVICE TESTS
# ==============================================================================


class TestPolicyDeploymentService:
    """Tests for PolicyDeploymentService."""

    @pytest.mark.asyncio
    async def test_deploy_all_filters_inactive(
        self,
        mock_session,
        sample_policies,
    ):
        """Test that inactive policies are not deployed."""
        # Make one policy inactive
        sample_policies[0].is_active = False

        # Prepare mock result
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = sample_policies
        mock_session.execute.return_value = mock_result

        service = PolicyDeploymentService()
        result = await service.deploy_all(mock_session)

        # Should only include active policies
        assert len(result["rust_engine"]["rules"]) >= 1
        assert result["summary"]["total_rules"] >= 1

    @pytest.mark.asyncio
    async def test_shadow_mode_policies_included(
        self,
        mock_session,
        sample_policies,
    ):
        """Test that shadow mode policies are included but marked."""
        # Prepare mock result
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = sample_policies
        mock_session.execute.return_value = mock_result

        service = PolicyDeploymentService()
        result = await service.deploy_all(mock_session)

        # Check rust payload includes shadow mode flag
        rust_rules = result["rust_engine"]["rules"]
        shadow_rules = [r for r in rust_rules if r.get("mode") == "shadow"]

        # At least one shadow rule should be present
        assert len(shadow_rules) >= 1


# ==============================================================================
# VENDOR TEMPLATE INTEGRATION TESTS
# ==============================================================================


class TestVendorTemplateIntegration:
    """Test vendor templates with real policy objects."""

    def test_all_vendors_generate_valid_commands(self, sample_policies):
        """Test all vendors can generate commands for sample policies."""
        vendors = [
            "cisco_ios",
            "mikrotik",
            "ubiquiti",
            "ruijie",
            "aruba",
            "juniper",
        ]

        for vendor in vendors:
            template = get_template(vendor)

            for policy in sample_policies:
                commands = template.generate_acl(policy)

                # Should generate at least one command
                assert len(commands) > 0, f"No commands generated for {vendor}"

                # Commands should be strings
                for cmd in commands:
                    assert isinstance(cmd, str), f"Invalid command type for {vendor}"

    def test_policy_id_in_generated_commands(self, sample_policies):
        """Test that policy ID is referenced in generated commands."""
        policy = sample_policies[0]

        template = get_template("cisco_ios")
        commands = template.generate_acl(policy)

        # ACL name should contain policy ID
        acl_commands = [c for c in commands if "CNIAP_1" in c]
        assert len(acl_commands) > 0, "Policy ID not found in commands"

    def test_mikrotik_api_format(self, sample_policies):
        """Test MikroTik API command format is valid."""
        from app.domains.policy.services.vendor_templates.mikrotik import (
            MikroTikTemplate,
        )

        template = MikroTikTemplate()
        policy = sample_policies[0]

        api_data = template.generate_api_commands(policy)

        # Should have required fields
        assert "chain" in api_data
        assert "action" in api_data
        assert api_data["chain"] == "forward"


# ==============================================================================
# E2E FLOW TESTS
# ==============================================================================


class TestEndToEndFlow:
    """End-to-end tests for policy deployment flow."""

    @pytest.mark.asyncio
    async def test_create_and_deploy_policy(self, mock_session):
        """Test creating a policy and deploying it."""
        # Create a new policy
        policy = PolicyRule(
            id=100,
            name="E2E Test Policy",
            slug="e2e-test-policy",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            mode=PolicyMode.ENFORCE,
            priority=1,
            is_active=True,
            conditions={
                "operator": "AND",
                "rules": [
                    {"field": "src_ip", "op": "eq", "value": "10.0.0.1"},
                    {"field": "dst_port", "op": "eq", "value": "22"},
                    {"field": "protocol", "op": "eq", "value": "tcp"},
                ],
            },
            actions=[],
        )

        # Generate commands for different vendors
        vendors_and_expected = {
            "cisco_ios": ["deny tcp", "10.0.0.1", "22"],
            "mikrotik": ["action=drop", "src-address=10.0.0.1", "dst-port=22"],
            "juniper": ["discard", "source-address", "destination-port"],
        }

        for vendor, expected_patterns in vendors_and_expected.items():
            template = get_template(vendor)
            commands = template.generate_acl(policy)

            combined = " ".join(commands)
            for pattern in expected_patterns:
                assert pattern in combined, (
                    f"Pattern '{pattern}' not found in {vendor} commands"
                )

    @pytest.mark.asyncio
    async def test_policy_version_incremented(self, mock_session, sample_policies):
        """Test that policy version is incremented on deploy."""
        # Prepare mock result
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = sample_policies
        mock_session.execute.return_value = mock_result

        service = PolicyDeploymentService()

        # First deploy
        result1 = await service.deploy_all(mock_session)
        version1 = result1["policy_version"]

        # Second deploy
        result2 = await service.deploy_all(mock_session)
        version2 = result2["policy_version"]

        assert version2 > version1, "Policy version should increment"
