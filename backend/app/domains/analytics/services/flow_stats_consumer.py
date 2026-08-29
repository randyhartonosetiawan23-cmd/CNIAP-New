"""Flow Stats Processor.

Processes flow statistics from NATS (forwarded by Rust Engine via JetStream)
and feeds them into FlowService for processing/caching.
"""

# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Propagate flow-stat processing failures to the JetStream handler.
# REASON      : Swallowing exceptions caused the outer callback to ACK messages
#               that were not cached or broadcast successfully.
# RISK        : A failing message is retried up to the consumer delivery policy;
#               poison messages may reach the existing DLQ path later.
# MITIGATION  : Preserve the structured failure log and re-raise without changing
#               the successful payload or broadcast contract.
# TESTING     : Required: failure-propagation regression test, backend pytest,
#               Ruff, and mypy.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-FLOW-NATS-REDELIVERY-2026-08-29
# ============================================================

import json

from structlog import get_logger

from app.core.websocket import broadcast_event

logger = get_logger("analytics.flow_stats_consumer")


async def process_flow_stats_message(body: bytes) -> None:
    """Process a single flow stats message from Rust Engine.

    Expected payload (FlowStatsMessage):
    {
        "timestamp": "...",
        "flows_per_second": 1234,
        "bytes_per_second": 5678,
        "active_exporters": 3,
        "dropped_packets": 0
    }
    """
    try:
        payload = json.loads(body)

        from app.domains.analytics.services.flow_service import flow_service

        # Wrap payload as envelope if needed
        envelope = payload if "payload" in payload else {"payload": payload}

        await flow_service.process_flow_stats(envelope)

        # Push real-time stats update to WS clients in "dashboard" room
        await broadcast_event(
            event_type="flow_stats_update",
            data={
                "flows_per_second": payload.get("flows_per_second", 0),
                "bytes_per_second": payload.get("bytes_per_second", 0),
                "active_exporters": payload.get("active_exporters", 0),
                # [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
                # CHANGE  : Preserve the source aggregation duration in WS output.
                # REASON  : Rust flow windows are configurable, so consumers need
                #           the denominator used for the published rates.
                # IMPACT  : Additive dashboard WebSocket metadata.
                # REF     : CNIAP-FLOW-TOPTALKER-INTEGRATION-2026-08-29
                "window_seconds": payload.get("window_seconds", 0),
            },
            room="dashboard",
        )

        logger.debug(
            "flow_stats_consumer.processed",
            fps=payload.get("flows_per_second"),
            bps=payload.get("bytes_per_second"),
        )

    except Exception as e:
        logger.exception("flow_stats_consumer.process_failed", error=str(e))
        raise
