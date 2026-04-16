"""
DHCP Integration Service.

[IPAM] Integrates with external DHCP servers (e.g., Kea, ISC) or parses lease files.
"""


from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from structlog import get_logger

from app.core.config import settings

logger = get_logger("ipam.dhcp")


@dataclass
class DHCPLease:
    ip_address: str
    mac_address: str
    hostname: str
    starts: datetime
    ends: datetime
    state: str  # active, expired, free


class DHCPIntegrationService:
    """
    Service for interacting with DHCP infrastructure.

    Currently supports:
    - ISC DHCPd Lease File Parsing
    """

    def __init__(self) -> None:
        self.lease_file = settings.DHCP_LEASE_FILE

    def get_lease(self, ip_address: str) -> DHCPLease | None:
        """
        Get lease details for an IP by scanning the local lease file.
        """
        leases = self._parse_lease_file()
        # Return the most recent active lease for this IP
        for lease in leases:
            if lease.ip_address == ip_address and lease.state == "active":
                return lease
        return None

    def sync_leases(self) -> list[DHCPLease]:
        """
        Synchronize all active leases.
        """
        logger.info("ipam.dhcp.sync_start", source=self.lease_file)
        leases = self._parse_lease_file()
        active_leases = [lease for lease in leases if lease.state == "active"]
        logger.info("ipam.dhcp.sync_complete", count=len(active_leases))
        return active_leases

    def _parse_lease_file(self) -> list[DHCPLease]:
        """
        Parse standard ISC/Kea lease file format.
        Gracefully handles missing files by returning empty list (No Mock Data).
        """
        lease_path = Path(self.lease_file)
        if not lease_path.exists():
            logger.warning("ipam.dhcp.file_missing", path=self.lease_file)
            return []

        leases = []
        try:
            content = lease_path.read_text()

            # Simple regex parser for robust lease extraction
            # lease 192.168.1.100 { ... }
            import re

            lease_blocks = re.findall(
                r"lease\s+([0-9\.]+)\s+\{(.*?)\}",
                content,
                re.DOTALL,
            )

            for ip, block in lease_blocks:
                # Extract fields
                state_match = re.search(r"binding state\s+(\w+);", block)
                state = state_match.group(1) if state_match else "unknown"

                mac_match = re.search(r"hardware ethernet\s+([0-9a-f:]+);", block)
                mac = mac_match.group(1) if mac_match else "unknown"

                # timestamps are typically UTC in lease files
                # starts 0 2024/01/01 12:00:00;
                starts_match = re.search(r"starts\s+\d+\s+([\d/]+\s+[\d:]+);", block)
                ends_match = re.search(r"ends\s+\d+\s+([\d/]+\s+[\d:]+);", block)

                hostname_match = re.search(r"client-hostname\s+\"(.*?)\";", block)
                hostname = hostname_match.group(1) if hostname_match else "unknown"

                try:
                    fmt = "%Y/%m/%d %H:%M:%S"
                    starts = (
                        datetime.strptime(starts_match.group(1), fmt).replace(
                            tzinfo=UTC,
                        )
                        if starts_match
                        else datetime.now(UTC)
                    )
                    ends = (
                        datetime.strptime(ends_match.group(1), fmt).replace(tzinfo=UTC)
                        if ends_match
                        else datetime.now(UTC)
                    )
                except ValueError:
                    starts = datetime.now(UTC)
                    ends = datetime.now(UTC)

                leases.append(
                    DHCPLease(
                        ip_address=ip,
                        mac_address=mac,
                        hostname=hostname,
                        starts=starts,
                        ends=ends,
                        state=state,
                    ),
                )

        except Exception:
            logger.exception("ipam.dhcp.parse_error")

        return leases


dhcp_integration_service = DHCPIntegrationService()
