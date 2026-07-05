"""Add process_transition method to IncidentManager."""

from pathlib import Path

service_path = Path("/app/app/domains/observability/services/nas_outage_service.py")
content = service_path.read_text()

if "process_transition" in content:
    print("process_transition already exists, skipping")
    exit(0)

# Find insertion point: after acknowledge_incident's return
marker = "        return incident\n\n    async def resolve_incident("
new_code = """        return incident

    async def process_transition(
        self,
        nas_id: int,
        signal_source: str,
        previous_state: str,
        new_state: str,
        observed_at: datetime,
        reason_code: str,
        confidence: float,
        evidence: dict,
        session: AsyncSession,
    ) -> None:
        \"\"\"Process a single state transition from NATS push (Phase 2).

        Converts the push event into DetectedTransition objects and feeds
        the existing open_or_update / close_incident logic.
        \"\"\"
        from app.domains.observability.models.nas_outage_model import (
            TelemetryChannelState,
        )

        state_map = {
            "healthy": TelemetryChannelState.HEALTHY,
            "degraded": TelemetryChannelState.DEGRADED,
            "inactive": TelemetryChannelState.INACTIVE,
            "unknown": TelemetryChannelState.UNKNOWN,
            "stale": TelemetryChannelState.STALE,
        }
        prev = state_map.get(previous_state, TelemetryChannelState.UNKNOWN)
        new = state_map.get(new_state, TelemetryChannelState.UNKNOWN)

        transition = DetectedTransition(
            nas_id=nas_id,
            signal_source=signal_source,
            previous_state=prev,
            new_state=new,
            observed_at=observed_at,
            reason_code=reason_code,
            confidence=confidence,
            evidence=evidence,
        )

        current_states = {signal_source: new_state}

        is_healthy_new = new in (
            TelemetryChannelState.HEALTHY,
            TelemetryChannelState.UNKNOWN,
        )

        if is_healthy_new:
            all_healthy = self._all_healthy(current_states)
            if all_healthy:
                await self.close_incident(
                    nas_id, [transition], current_states, session,
                    annotation="Auto-resolved: %s recovered (%s)" % (signal_source, reason_code),
                )
        else:
            await self.open_or_update_incident(
                nas_id, [transition], current_states, session,
            )

    async def resolve_incident("""

# Find second occurrence (the actual resolve_incident after acknowledge_incident)
idx = content.find(marker)
if idx == -1:
    print("ERROR: Could not find insertion point")
    exit(1)

content = content[:idx] + new_code + content[idx + len(marker) :]
service_path.write_text(content)
print("process_transition method added successfully!")
