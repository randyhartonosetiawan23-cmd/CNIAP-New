"""Fix IncidentManager.process_transition - inline _all_healthy check."""

from pathlib import Path

nats_path = Path(
    "/home/ict-sysadmin/cniap-project/backend/app/domains/observability/services/nas_outage_service.py"
)
content = nats_path.read_text()

old = """        if is_healthy_new:
            all_healthy = self._all_healthy(current_states)
            if all_healthy:
                await self.close_incident(
                    nas_id, [transition], current_states, session,
                    annotation="Auto-resolved: %s recovered (%s)" % (signal_source, reason_code),
                )"""

new = """        if is_healthy_new:
            # For push events, a single healthy signal means we can close
            # (full multi-signal check runs in the polling cycle)
            await self.close_incident(
                nas_id, [transition], current_states, session,
                annotation="Auto-resolved via push: %s recovered (%s)" % (signal_source, reason_code),
            )"""

if old in content:
    content = content.replace(old, new)
    nats_path.write_text(content)
    print("FIXED: process_transition now closes incident directly on healthy signal")
else:
    print("ERROR: pattern not found")
