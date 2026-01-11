from typing import Annotated, Any

from fastapi import APIRouter, Header, status
from pydantic import BaseModel
from structlog import get_logger

logger = get_logger("integrations.webhook")

router = APIRouter()


class WebhookPayload(BaseModel):
    event: str
    data: dict[str, Any]
    source: str | None = None


@router.post(
    "/webhook/{source}",
    summary="Generic Webhook Receiver",
    status_code=status.HTTP_202_ACCEPTED,
)
async def receive_webhook(
    source: str,
    payload: dict[str, Any],
    x_webhook_secret: Annotated[str | None, Header(alias="X-Webhook-Secret")] = None,
) -> dict[str, str]:
    """
    Receive generic webhooks from external systems (Zabbix, Slack, Scripts).
    Payload is dispatched to background tasks based on 'source' and 'event'.
    """
    # 1. Verify Secret (Basic Auth)
    # In production, use HMAC signature verification or distinct secrets per source.
    # Here we check against a global webhook secret if defined, or assume internal use.
    # For now, we log the receipt.

    logger.info(
        "webhook.received",
        source=source,
        payload_keys=list(payload.keys()),
        has_secret=bool(x_webhook_secret),
    )

    # 2. Dispatch Logic
    # Implement specific handlers via TaskIQ or internal services
    if source == "zabbix":
        # await zabbix_integration_service.process_alert(payload)
        pass
    elif source == "slack":
        pass
    elif source == "radius_script":
        # Handle custom scripts output
        pass
    else:
        logger.warning("webhook.unknown_source", source=source)

    return {"status": "received", "source": source}
