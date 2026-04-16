"""
Config Search Service.

[CONFIG] Full-text search for device configurations.
"""


import re
from typing import TYPE_CHECKING, Any

from sqlmodel import select
from structlog import get_logger

from app.domains.config.models.config_models import ConfigSnapshot

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("config.search")


class ConfigSearchService:
    """
    Service to search within device configurations.
    """

    async def search(
        self,
        session: AsyncSession,
        query: str,
        *,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """
        Search for text patterns in latest device configs.
        Examples: "vlan 10", "interface GigabitEthernet1/0/1", "ip address 192.168"

        Args:
            session: Database session
            query: Search query string
            limit: Maximum results to return

        Returns:
            List of matching config entries with context
        """
        if not query or len(query) < 3:
            logger.warning("config.search.query_too_short", query=query)
            return []

        logger.info("config.search.start", query=query)

        try:
            # [PERF] Use Database-side filtering (ILIKE) instead of fetching all
            # This is much more efficient than Python-side loop

            stmt = (
                select(ConfigSnapshot)
                .where(
                    # Use ILIKE for case-insensitive search
                    ConfigSnapshot.content.ilike(f"%{query}%"),
                )
                .order_by(
                    ConfigSnapshot.device_name,
                    ConfigSnapshot.created_at.desc(),
                )
                .limit(limit)
            )

            result = await session.execute(stmt)
            snapshots = result.scalars().all()

            matches: list[dict[str, Any]] = []

            for snapshot in snapshots:
                # Still need to extract context in Python, but we only process matches now
                context = self._extract_match_context(snapshot.content, query)
                matches.append(
                    {
                        "device_id": snapshot.device_id,
                        "device_name": snapshot.device_name,
                        "config_type": snapshot.config_type.value,
                        "match_context": context,
                        "snapshot_id": str(snapshot.id),
                        "created_at": snapshot.created_at.isoformat(),
                    },
                )

            logger.info(
                "config.search.complete",
                query=query,
                matches_found=len(matches),
            )
            return matches

        except Exception as e:
            logger.exception("config.search.error", error=str(e))
            return []

    def _extract_match_context(
        self,
        content: str,
        query: str,
        context_lines: int = 2,
    ) -> str:
        """
        Extract lines around the match for context preview.
        """
        lines = content.split("\n")
        query_lower = query.lower()

        for i, line in enumerate(lines):
            if query_lower in line.lower():
                start = max(0, i - context_lines)
                end = min(len(lines), i + context_lines + 1)
                context_block = lines[start:end]
                return "\n".join(context_block)

        return ""

    async def search_regex(
        self,
        session: AsyncSession,
        pattern: str,
        *,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """
        Search configs using regex pattern.
        Useful for complex patterns like IP addresses, interface names.
        """
        try:
            compiled = re.compile(pattern, re.IGNORECASE)
        except re.error as e:
            logger.warning("config.search.invalid_regex", pattern=pattern, error=str(e))
            return []

        logger.info("config.search.regex_start", pattern=pattern)

        try:
            stmt = select(ConfigSnapshot).order_by(
                ConfigSnapshot.device_name,
                ConfigSnapshot.created_at.desc(),
            )
            result = await session.execute(stmt)
            snapshots = result.scalars().all()

            matches: list[dict[str, Any]] = []

            for snapshot in snapshots:
                match = compiled.search(snapshot.content)
                if match:
                    context = self._extract_match_context(
                        snapshot.content,
                        match.group(0),
                    )
                    matches.append(
                        {
                            "device_id": snapshot.device_id,
                            "device_name": snapshot.device_name,
                            "config_type": snapshot.config_type.value,
                            "match_context": context,
                            "matched_text": match.group(0),
                            "snapshot_id": str(snapshot.id),
                            "created_at": snapshot.created_at.isoformat(),
                        },
                    )

                    if len(matches) >= limit:
                        break

            logger.info(
                "config.search.regex_complete",
                pattern=pattern,
                matches_found=len(matches),
            )
            return matches

        except Exception as e:
            logger.exception("config.search.regex_error", error=str(e))
            return []


config_search_service = ConfigSearchService()
