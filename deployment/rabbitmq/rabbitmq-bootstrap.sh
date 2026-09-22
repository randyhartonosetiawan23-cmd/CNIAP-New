#!/bin/sh
set -eu

# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-22] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Bootstrap the configured RabbitMQ service account after broker readiness.
# REASON      : RabbitMQ skips default-user seeding when definitions.json is loaded.
# RISK        : Broker startup can fail if the secret or RabbitMQ node is unavailable.
# MITIGATION  : Fail closed, retain the existing rollback image, and keep the
#               bootstrap idempotent for both fresh and existing volumes.
# TESTING     : sh -n, isolated backend regression, broker restart, TLS auth,
#               topology verification, and full post-deploy health checks.
# APPROVAL    : User explicitly requested completion through stable deployment.
# REF         : CNIAP-RABBITMQ-USER-BOOTSTRAP-2026-09-22
# ============================================================

docker-entrypoint.sh rabbitmq-server &
rabbitmq_pid=$!

stop_rabbitmq() {
    kill -TERM "$rabbitmq_pid" 2>/dev/null || true
    wait "$rabbitmq_pid" || true
}

trap stop_rabbitmq INT TERM

while ! users="$(rabbitmqctl list_users 2>/dev/null)"; do
    if ! kill -0 "$rabbitmq_pid" 2>/dev/null; then
        if wait "$rabbitmq_pid"; then
            exit 0
        fi
        rabbitmq_exit=$?
        exit "$rabbitmq_exit"
    fi
    sleep 1
done

password="$(cat /run/secrets/rabbitmq_pass)"
if printf '%s\n' "$users" | awk '$1 == "cniap_admin" { found = 1 } END { exit(found ? 0 : 1) }'; then
    rabbitmqctl change_password cniap_admin "$password"
else
    rabbitmqctl add_user cniap_admin "$password"
fi
rabbitmqctl set_permissions -p / cniap_admin '.*' '.*' '.*'

wait "$rabbitmq_pid"
