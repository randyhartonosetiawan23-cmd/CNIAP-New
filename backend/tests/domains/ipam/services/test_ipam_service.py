"""
IPAM Service Unit Tests.

Tests for:
- VLAN CRUD operations
- VLAN validation (VID range, uniqueness)
- Subnet management functions
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from app.domains.ipam.models.ipam_models import VlanCategory
from app.domains.ipam.services.ipam_service import ipam_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# =============================================================================
# VLAN CRUD TESTS
# =============================================================================


class TestVlanService:
    """Tests for VLAN management functions."""

    @pytest.mark.asyncio
    async def test_create_vlan_success(
        self,
        db_session: AsyncSession,
        sample_vlan_data: dict,
    ) -> None:
        """Test successful VLAN creation."""
        vlan = await ipam_service.create_vlan(
            db_session,
            vid=sample_vlan_data["vid"],
            name=sample_vlan_data["name"],
            category=VlanCategory.USER_STAFF,
            description=sample_vlan_data["description"],
            created_by="test_user",
        )

        assert vlan is not None
        assert vlan.vid == sample_vlan_data["vid"]
        assert vlan.name == sample_vlan_data["name"]
        assert vlan.is_active is True

    @pytest.mark.asyncio
    async def test_create_vlan_invalid_vid_too_low(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test VLAN creation with invalid VID (< 1)."""
        with pytest.raises(ValueError, match="VLAN ID must be between 1 and 4094"):
            await ipam_service.create_vlan(
                db_session,
                vid=0,
                name="Invalid VLAN",
            )

    @pytest.mark.asyncio
    async def test_create_vlan_invalid_vid_too_high(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test VLAN creation with invalid VID (> 4094)."""
        with pytest.raises(ValueError, match="VLAN ID must be between 1 and 4094"):
            await ipam_service.create_vlan(
                db_session,
                vid=4095,
                name="Invalid VLAN",
            )

    @pytest.mark.asyncio
    async def test_create_vlan_duplicate_vid(
        self,
        db_session: AsyncSession,
        sample_vlan_data: dict,
    ) -> None:
        """Test VLAN creation with duplicate VID in same site."""
        # Create first VLAN
        await ipam_service.create_vlan(
            db_session,
            vid=sample_vlan_data["vid"],
            name="First VLAN",
        )

        # Try to create duplicate
        with pytest.raises(ValueError, match="already exists"):
            await ipam_service.create_vlan(
                db_session,
                vid=sample_vlan_data["vid"],
                name="Duplicate VLAN",
            )

    @pytest.mark.asyncio
    async def test_get_vlans_list(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test retrieving list of VLANs."""
        # Create some VLANs
        for i in range(1, 4):
            await ipam_service.create_vlan(
                db_session,
                vid=i,
                name=f"VLAN-{i}",
            )

        vlans = await ipam_service.get_vlans(db_session, limit=10)

        assert len(vlans) >= 3

    @pytest.mark.asyncio
    async def test_update_vlan(
        self,
        db_session: AsyncSession,
        sample_vlan_data: dict,
    ) -> None:
        """Test VLAN update."""
        # Create VLAN
        vlan = await ipam_service.create_vlan(
            db_session,
            vid=sample_vlan_data["vid"],
            name=sample_vlan_data["name"],
        )

        # Update it
        updated = await ipam_service.update_vlan(
            db_session,
            vlan.id,
            name="Updated VLAN Name",
            description="New description",
        )

        assert updated is not None
        assert updated.name == "Updated VLAN Name"
        assert updated.description == "New description"

    @pytest.mark.asyncio
    async def test_delete_vlan_soft(
        self,
        db_session: AsyncSession,
        sample_vlan_data: dict,
    ) -> None:
        """Test soft delete of VLAN."""
        vlan = await ipam_service.create_vlan(
            db_session,
            vid=sample_vlan_data["vid"],
            name=sample_vlan_data["name"],
        )

        result = await ipam_service.delete_vlan(
            db_session,
            vlan.id,
            hard_delete=False,
        )

        assert result is True

        # VLAN should still exist but be marked deleted
        deleted_vlan = await ipam_service.get_vlan(db_session, vlan.id)
        assert deleted_vlan is not None
        assert deleted_vlan.is_deleted is True
