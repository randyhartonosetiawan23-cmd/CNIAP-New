"""Add process_transition method to IncidentManager."""
import re
from pathlib import Path

service_path = Path("/app/app/domains/observability/services/nas_outage_service.py")
content = service_path.read_text()

# Check if process_transition already exists
if "process_transition" in content:
    print("process_transition already exists, skipping")
    exit(0)

# Find the acknowledge_incident method and add process_transition after it
# We insert after the return incident at the end of acknowledge_incident
marker = '''        return incident

    async def resolve_incident('''

replacement = '''        return incident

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
        """Process a single state transition from NATS push (Phase 2).

        Converts the push event into DetectedTransition objects and feeds
        the existing open_or_update / close_incident logic.
        """
        from app.domains.observability.models.nas_outage_model import (
            TelemetryChannelState,
        )

        # Map string states to enum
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

        # Build current_states dict (just this signal)
        current_states = {signal_source: new_state}

        is_healthy_new = new in (
            TelemetryChannelState.HEALTHY,
            TelemetryChannelState.UNKNOWN,
        )

        if is_healthy_new:
            # Check if ALL signals are healthy before closing
            all_healthy = self._all_healthy(current_states)
            if all_healthy:
                await self.close_incident(
                    nas_id, [transition], current_states, session,
                    annotation=f"Auto-resolved: {signal_source} recovered ({reason_code})",
                )
        else:
            await self.open_or_update_incident(
                nas_id, [transition], current_states, session,
            )

    async def resolve_incident(''`

if marker in content:
    content = content.replace(marker, replacement)
    service_path.write_text(content)
    print("process_transition method added successfully!")
else:
    print("ERROR: Could not find insertion point")
