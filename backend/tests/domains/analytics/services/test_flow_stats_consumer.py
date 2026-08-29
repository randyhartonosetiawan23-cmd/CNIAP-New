# [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add regression coverage for flow-stat consumer failure propagation.
# REASON  : Swallowing processing errors causes the JetStream callback to ACK a
#           message that was not persisted, preventing redelivery.
# IMPACT  : NATS flow-stat consumer reliability regression coverage only.
# REF     : CNIAP-FLOW-NATS-REDELIVERY-2026-08-29

from unittest.mock import AsyncMock, patch

import pytest


@pytest.mark.asyncio
async def test_flow_stats_consumer_reraises_processing_failure_for_nak():
    from app.domains.analytics.services.flow_stats_consumer import (
        process_flow_stats_message,
    )

    with patch(
        "app.domains.analytics.services.flow_service.flow_service.process_flow_stats",
        new_callable=AsyncMock,
        side_effect=RuntimeError("cache unavailable"),
    ):
        with pytest.raises(RuntimeError, match="cache unavailable"):
            await process_flow_stats_message(
                b'{"timestamp":"2026-08-29T00:00:00Z",'
                b'"flows_per_second":1,"bytes_per_second":2,'
                b'"active_exporters":1,"dropped_packets":0}',
            )
