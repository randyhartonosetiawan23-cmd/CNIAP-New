
import ipaddress
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import func
from sqlmodel import select
from structlog import get_logger

from app.domains.ipam.models import IPAddress, Subnet, Vlan, VlanCategory
from app.domains.ipam.schemas import (
    IPAddressCreate,
    SubnetCreate,
    SubnetUpdate,
)
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.ipam")


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


class IPAMService(CRUDBase[Subnet, SubnetCreate, SubnetUpdate]):
    """
    Service Layer for IP Address Management (IPAM).

    Features:
    - Subnet CRUD with overlap detection
    - VLAN CRUD with site scoping
    - IP address allocation and tracking
    """

    # ==========================================================================
    # VLAN MANAGEMENT
    # ==========================================================================

    async def get_vlan(
        self,
        session: AsyncSession,
        vlan_id: int,
    ) -> Vlan | None:
        """Get VLAN by ID."""
        return await session.get(Vlan, vlan_id)

    async def get_vlan_by_vid(
        self,
        session: AsyncSession,
        vid: int,
        site_id: int | None = None,
    ) -> Vlan | None:
        """Get VLAN by VLAN ID and optional site."""
        stmt = select(Vlan).where(
            Vlan.vid == vid,
            Vlan.is_deleted.is_(False),
        )
        if site_id:
            stmt = stmt.where(Vlan.site_id == site_id)
        else:
            stmt = stmt.where(Vlan.site_id.is_(None))  # Global VLAN

        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_vlans(
        self,
        session: AsyncSession,
        *,
        site_id: int | None = None,
        category: VlanCategory | None = None,
        include_deleted: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Vlan]:
        """Get VLANs with optional filtering."""
        stmt = select(Vlan).order_by(Vlan.vid)

        if not include_deleted:
            stmt = stmt.where(Vlan.is_deleted.is_(False))
        if site_id is not None:
            stmt = stmt.where(Vlan.site_id == site_id)
        if category:
            stmt = stmt.where(Vlan.category == category)

        stmt = stmt.offset(offset).limit(limit)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def create_vlan(
        self,
        session: AsyncSession,
        *,
        vid: int,
        name: str,
        category: VlanCategory = VlanCategory.OTHER,
        description: str | None = None,
        site_id: int | None = None,
        tags: list[str] | None = None,
        created_by: str | None = None,
    ) -> Vlan:
        """
        Create a new VLAN.

        Validates:
        - VID range (1-4094)
        - Uniqueness within site
        """
        if vid < 1 or vid > 4094:
            msg = "VLAN ID must be between 1 and 4094"
            raise ValueError(msg)

        # Check uniqueness
        existing = await self.get_vlan_by_vid(session, vid, site_id)
        if existing:
            site_label = f"site {site_id}" if site_id else "global scope"
            msg = f"VLAN {vid} already exists in {site_label}"
            raise ValueError(msg)

        vlan = Vlan(
            vid=vid,
            name=name,
            category=category,
            description=description,
            site_id=site_id,
            tags=tags or [],
            is_active=True,
            is_deleted=False,
            created_at=utcnow(),
            created_by=created_by,
        )

        session.add(vlan)
        await session.commit()
        await session.refresh(vlan)

        logger.info(
            "ipam.vlan.created",
            vlan_id=vlan.id,
            vid=vid,
            name=name,
            site_id=site_id,
        )

        return vlan

    async def update_vlan(
        self,
        session: AsyncSession,
        vlan_id: int,
        *,
        name: str | None = None,
        category: VlanCategory | None = None,
        description: str | None = None,
        tags: list[str] | None = None,
        is_active: bool | None = None,
        updated_by: str | None = None,
    ) -> Vlan | None:
        """Update VLAN properties."""
        vlan = await session.get(Vlan, vlan_id)
        if not vlan or vlan.is_deleted:
            return None

        if name is not None:
            vlan.name = name
        if category is not None:
            vlan.category = category
        if description is not None:
            vlan.description = description
        if tags is not None:
            vlan.tags = tags
        if is_active is not None:
            vlan.is_active = is_active

        vlan.updated_by = updated_by
        vlan.version += 1

        session.add(vlan)
        await session.commit()
        await session.refresh(vlan)

        logger.info("ipam.vlan.updated", vlan_id=vlan_id)
        return vlan

    async def delete_vlan(
        self,
        session: AsyncSession,
        vlan_id: int,
        *,
        hard_delete: bool = False,
    ) -> bool:
        """Delete VLAN (soft delete by default)."""
        vlan = await session.get(Vlan, vlan_id)
        if not vlan:
            return False

        # Check if VLAN has subnets
        subnet_count = await session.execute(
            select(func.count(Subnet.id)).where(Subnet.vlan_id == vlan_id),
        )
        if subnet_count.scalar() or 0 > 0:
            msg = "Cannot delete VLAN with associated subnets"
            raise ValueError(msg)

        if hard_delete:
            await session.delete(vlan)
        else:
            vlan.is_deleted = True
            vlan.is_active = False
            session.add(vlan)

        await session.commit()

        logger.info("ipam.vlan.deleted", vlan_id=vlan_id, hard=hard_delete)
        return True

    # ==========================================================================
    # SUBNET MANAGEMENT
    # ==========================================================================

    async def create_subnet(
        self,
        session: AsyncSession,
        obj_in: SubnetCreate,
        created_by: str | None = None,
    ) -> Subnet:
        """
        Create Subnet with overlap validation.
        """
        # Validate CIDR format
        try:
            new_network = ipaddress.ip_network(obj_in.cidr, strict=False)
        except ValueError as e:
            msg = f"Invalid CIDR format: {e}"
            raise ValueError(msg) from e

        # Check for overlapping subnets
        existing_subnets = await session.execute(select(Subnet.cidr))
        for (cidr,) in existing_subnets:
            existing_network = ipaddress.ip_network(cidr, strict=False)
            if new_network.overlaps(existing_network):
                msg = f"Subnet {obj_in.cidr} overlaps with existing subnet {cidr}"
                raise ValueError(
                    msg,
                )

        return await self.create(session, obj_in=obj_in, created_by=created_by)

    async def get_subnet_utilization(
        self,
        session: AsyncSession,
        subnet_id: int,
    ) -> dict[str, Any]:
        """Get subnet utilization statistics."""
        subnet = await session.get(Subnet, subnet_id)
        if not subnet:
            return {"error": "Subnet not found"}

        network = ipaddress.ip_network(subnet.cidr, strict=False)
        total_hosts = network.num_addresses - 2  # Exclude network and broadcast

        # Count allocated IPs
        allocated_result = await session.execute(
            select(func.count(IPAddress.id)).where(IPAddress.subnet_id == subnet_id),
        )
        allocated = allocated_result.scalar() or 0

        return {
            "subnet_id": subnet_id,
            "cidr": subnet.cidr,
            "total_hosts": total_hosts,
            "allocated": allocated,
            "available": total_hosts - allocated,
            "utilization_percent": (
                round((allocated / total_hosts) * 100, 2) if total_hosts > 0 else 0
            ),
        }

    async def allocate_ip(
        self,
        session: AsyncSession,
        subnet_id: int,
        obj_in: IPAddressCreate,
        created_by: str | None = None,
    ) -> IPAddress:
        """
        Allocate new IP Address manually (Static).
        """
        # 1. Check if Subnet Exists
        subnet = await session.get(Subnet, subnet_id)
        if not subnet:
            msg = f"Subnet ID {subnet_id} not found."
            raise ValueError(msg)

        # 2. Validate IP within Subnet
        net = ipaddress.ip_network(subnet.cidr, strict=False)
        ip = ipaddress.ip_address(obj_in.address)
        if ip not in net:
            msg = f"IP {obj_in.address} is not within subnet {subnet.cidr}"
            raise ValueError(msg)

        # 3. Check Duplication
        existing = await session.execute(
            select(IPAddress).where(IPAddress.address == obj_in.address),
        )
        if existing.scalar_one_or_none():
            msg = f"IP {obj_in.address} is already in use."
            raise ValueError(msg)

        # 4. Create
        db_obj = IPAddress(
            subnet_id=subnet_id,
            address=obj_in.address,
            status=obj_in.status,
            hostname=obj_in.hostname,
            mac_address=obj_in.mac_address,
            description=obj_in.description,
            device_id=obj_in.device_id,
            created_at=datetime.now(UTC),
        )
        session.add(db_obj)
        await session.commit()
        await session.refresh(db_obj)

        logger.info(
            "ipam.ip.allocated",
            ip=obj_in.address,
            subnet=subnet.cidr,
            user=created_by,
        )
        return db_obj

    async def release_ip(
        self,
        session: AsyncSession,
        ip_address: str,
    ) -> bool:
        """Release an allocated IP address."""
        result = await session.execute(
            select(IPAddress).where(IPAddress.address == ip_address),
        )
        ip_obj = result.scalar_one_or_none()

        if not ip_obj:
            return False

        await session.delete(ip_obj)
        await session.commit()

        logger.info("ipam.ip.released", ip=ip_address)
        return True

    async def get_next_available_ip(
        self,
        session: AsyncSession,
        subnet_id: int,
    ) -> str | None:
        """
        Find next available IP in subnet.
        Strategy: Brute force scan subnet range vs allocated IPs.
        (Optimization: Use bitset/bitmap if scale is large).
        """
        subnet = await session.get(Subnet, subnet_id)
        if not subnet:
            return None

        network = ipaddress.ip_network(subnet.cidr)

        # Get all used IPs
        result = await session.execute(
            select(IPAddress.address).where(IPAddress.subnet_id == subnet_id),
        )
        used_ips = {str(addr) for addr in result.scalars().all()}

        # Iteration (Skip Network & Broadcast)
        # [PERFORMANCE WARNING] Jangan gunakan untuk /16 atau lebih besar tanpa limitasi iterasi
        max_iterations = 1000  # Safety limit
        count = 0
        for ip in network.hosts():
            count += 1
            if count > max_iterations:
                logger.warning("ipam.next_ip.iteration_limit", subnet_id=subnet_id)
                break

            ip_str = str(ip)
            # Skip Gateway if defined
            if subnet.gateway and ip_str == str(subnet.gateway):
                continue
            if subnet.dhcp_start and subnet.dhcp_end:
                # Skip DHCP range
                # Ensure types are consistent for comparison
                try:
                    dhcp_start_obj = ipaddress.ip_address(str(subnet.dhcp_start))
                    dhcp_end_obj = ipaddress.ip_address(str(subnet.dhcp_end))
                    current_ip_obj = ipaddress.ip_address(ip_str)

                    if (
                        current_ip_obj.version == dhcp_start_obj.version
                    ):  # Type safety check
                        if dhcp_start_obj <= current_ip_obj <= dhcp_end_obj:
                            continue
                except ValueError:
                    logger.debug("ipam.invalid_dhcp_range")
                    continue

            if ip_str not in used_ips:
                return ip_str

        return None


# Singleton instance
ipam_service = IPAMService(Subnet)
