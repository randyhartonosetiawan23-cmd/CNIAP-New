"""Regression tests for the RabbitMQ service-account bootstrap contract."""

# [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Verify the RabbitMQ bootstrap remains secret-backed and idempotent.
# REASON  : definitions.json does not persist the application service account.
# IMPACT  : RabbitMQ startup readiness and FastAPI/worker AMQP authentication.
# REF     : CNIAP-RABBITMQ-USER-BOOTSTRAP-2026-09-22

from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
BOOTSTRAP = PROJECT_ROOT / "deployment/rabbitmq/rabbitmq-bootstrap.sh"
COMPOSE = PROJECT_ROOT / "deployment/docker-compose.dev.yml"


def test_rabbitmq_bootstrap_is_secret_backed_and_idempotent() -> None:
    script = BOOTSTRAP.read_text(encoding="utf-8")

    assert "cat /run/secrets/rabbitmq_pass" in script
    assert 'while ! users="$(rabbitmqctl list_users 2>/dev/null)"' in script
    assert "rabbitmqctl change_password cniap_admin" in script
    assert "rabbitmqctl add_user cniap_admin" in script
    assert "rabbitmqctl set_permissions -p / cniap_admin '.*' '.*' '.*'" in script


def test_rabbitmq_compose_gates_health_on_bootstrapped_auth() -> None:
    compose = COMPOSE.read_text(encoding="utf-8")

    assert (
        "./rabbitmq/rabbitmq-bootstrap.sh:/usr/local/bin/cniap-rabbitmq-bootstrap.sh:ro"
    ) in compose
    assert "exec /bin/sh /usr/local/bin/cniap-rabbitmq-bootstrap.sh" in compose
    assert "rabbitmqctl authenticate_user cniap_admin" in compose
