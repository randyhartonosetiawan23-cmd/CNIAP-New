# Feature Flag API Endpoints
"""
API for managing feature toggles.
Only SuperAdmin can toggle features.
"""

from fastapi import APIRouter, Depends, HTTPException, status

from app.api import deps
from app.core.rate_limit import get_rate_limit_dependencies
from app.domains.identity.models.auth_types_model import Permission
from app.domains.system.schemas.feature_schema import (
    FeatureFlagList,
    FeatureFlagRead,
    FeatureFlagUpdate,
    FeatureStatusCheck,
)
from app.domains.system.services.feature_service import feature_service

router = APIRouter()


@router.get(
    "/",
    dependencies=[Depends(deps.PermissionChecker(Permission.SETTINGS_READ))],
)
async def list_features(
    session: deps.SessionDep,
) -> FeatureFlagList:
    """
    List all feature flags.

    Requires: SETTINGS_READ permission.
    """
    features = await feature_service.get_all(session)
    enabled_count = sum(1 for f in features if f.is_enabled)

    return FeatureFlagList(
        features=[FeatureFlagRead.model_validate(f) for f in features],
        total=len(features),
        enabled_count=enabled_count,
        disabled_count=len(features) - enabled_count,
    )


@router.get(
    "/{feature_name}",
)
async def get_feature(
    feature_name: str,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,  # Require auth
) -> FeatureFlagRead:
    """
    Get single feature flag status.
    """
    feature = await feature_service.get_by_name(session, feature_name)

    if not feature:
        raise HTTPException(
            status_code=404,
            detail=f"Feature '{feature_name}' not found",
        )

    return FeatureFlagRead.model_validate(feature)


@router.get(
    "/{feature_name}/status",
)
async def check_feature_status(
    feature_name: str,
    session: deps.SessionDep,
    _: deps.CurrentUserDep,  # [SECURITY] Require auth — was unguarded
) -> FeatureStatusCheck:
    """
    Quick status check for a feature.

    [SECURITY] Now requires authentication (previously unguarded).
    """
    feature = await feature_service.get_by_name(session, feature_name)

    if not feature:
        # Return disabled for unknown features
        return FeatureStatusCheck(
            name=feature_name,
            is_enabled=False,
            is_core=False,
        )

    return FeatureStatusCheck(
        name=feature.name,
        is_enabled=feature.is_enabled,
        is_core=feature.is_core,
    )


@router.put(
    "/{feature_name}",
    dependencies=get_rate_limit_dependencies("write"),
)
async def toggle_feature(
    feature_name: str,
    update: FeatureFlagUpdate,
    session: deps.SessionDep,
    current_user: deps.SuperUserDep,  # SuperAdmin only
) -> FeatureFlagRead:
    """
    Toggle feature on/off.

    [SECURITY] SuperAdmin only.
    [CONSTRAINT] Core features cannot be disabled.
    """
    success, message = await feature_service.toggle(
        session,
        feature_name,
        update.is_enabled,
        current_user.username,
    )

    if not success:
        raise HTTPException(status_code=400, detail=message)

    feature = await feature_service.get_by_name(session, feature_name)
    return FeatureFlagRead.model_validate(feature)


@router.post(
    "/seed",
    dependencies=[Depends(deps.get_current_active_superuser)],
    status_code=status.HTTP_201_CREATED,
)
async def seed_features(
    session: deps.SessionDep,
) -> dict:
    """
    Seed initial feature flags from registry.

    [SECURITY] SuperAdmin only.
    """
    result = await feature_service.seed_features(session)
    return {
        "message": "Features seeded successfully",
        **result,
    }
