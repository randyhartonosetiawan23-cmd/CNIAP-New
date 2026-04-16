# Feature Guard Middleware
"""
[SECURITY] Middleware to check if a feature is enabled before allowing access.
Returns 503 Service Unavailable if feature is disabled.
"""

from typing import TYPE_CHECKING, Annotated, Any

from fastapi import Depends, HTTPException, status
from structlog import get_logger

from app.db.session import get_session
from app.domains.system.services.feature_service import feature_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("feature_guard")


class FeatureGuard:
    """
    FastAPI Dependency to enforce feature toggles.

    Usage:
        @router.post("/vouchers", dependencies=[Depends(FeatureGuard("voucher"))])
        async def create_voucher(): ...

    Returns 503 if feature is disabled.
    """

    def __init__(self, feature_name: str) -> None:
        """
        Initialize with feature name to check.

        Args:
            feature_name: The feature flag name (e.g., "voucher", "ml_traffic")
        """
        self.feature_name = feature_name

    async def __call__(
        self,
        session: Annotated[AsyncSession, Depends(get_session)],
    ) -> bool:
        """
        Check if feature is enabled.

        Raises:
            HTTPException 503 if feature is disabled.
        """
        try:
            is_enabled = await feature_service.is_enabled(session, self.feature_name)
        except Exception:
            # [SECURITY] If DB error occurs, default to enabled to prevent 500
            # This allows the endpoint to handle errors gracefully
            logger.warning(
                "feature_guard.db_error",
                feature=self.feature_name,
                reason="Database unavailable, defaulting to enabled",
            )
            return True

        if not is_enabled:
            logger.warning(
                "feature_guard.blocked",
                feature=self.feature_name,
                reason="Feature is disabled",
            )
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    f"Feature '{self.feature_name}' is disabled. "
                    "Contact your administrator."
                ),
            )

        return True


def require_feature(feature_name: str) -> Any:
    """
    Decorator-style function to create FeatureGuard dependency.

    Usage:
        @router.get("/analytics", dependencies=[require_feature("ml_traffic")])
    """
    return Depends(FeatureGuard(feature_name))


__all__ = ["FeatureGuard", "require_feature"]
