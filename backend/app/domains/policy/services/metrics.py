"""
Policy Engine Prometheus Metrics.

Provides observability for:
- Policy evaluations (count, latency, decisions)
- Policy deployments (success, failure, version)
- Engine communication (messages sent, failures)

Standards:
- OpenMetrics format
- Prometheus best practices for naming
"""

from prometheus_client import Counter, Gauge, Histogram

# ==============================================================================
# EVALUATION METRICS
# ==============================================================================

POLICY_EVALUATIONS_TOTAL = Counter(
    "policy_evaluations_total",
    "Total number of policy evaluations",
    [
        "scope",
        "decision",
    ],  # Labels: scope=authorization|accounting, decision=permit|deny
)

POLICY_EVALUATION_LATENCY = Histogram(
    "policy_evaluation_duration_seconds",
    "Policy evaluation latency in seconds",
    ["scope"],
    buckets=[0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0],
)

POLICY_MATCHED_RULES = Counter(
    "policy_matched_rules_total",
    "Total number of rules matched",
    ["rule_name", "effect"],  # Labels: rule_name, effect=permit|deny
)

POLICY_NO_MATCH = Counter(
    "policy_no_match_total",
    "Total evaluations with no matching rule (default permit)",
    ["scope"],
)


# ==============================================================================
# DEPLOYMENT METRICS
# ==============================================================================

POLICY_DEPLOYMENTS_TOTAL = Counter(
    "policy_deployments_total",
    "Total number of policy deployments",
    ["target", "status"],  # Labels: target=rust|go, status=success|failure
)

POLICY_DEPLOYMENT_LATENCY = Histogram(
    "policy_deployment_duration_seconds",
    "Policy deployment latency in seconds",
    ["target"],
    buckets=[0.1, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0],
)

POLICY_VERSION = Gauge(
    "policy_version_current",
    "Current deployed policy version",
)

POLICY_RULES_ACTIVE = Gauge(
    "policy_rules_active",
    "Number of currently active policy rules",
    ["mode"],  # Labels: mode=enforce|shadow|disabled
)


# ==============================================================================
# ENGINE COMMUNICATION METRICS
# ==============================================================================

POLICY_MESSAGES_SENT = Counter(
    "policy_messages_sent_total",
    "Total messages sent to engines",
    ["queue", "status"],  # Labels: queue name, status=success|failure
)

POLICY_MESSAGE_SIZE_BYTES = Histogram(
    "policy_message_size_bytes",
    "Size of messages sent to engines in bytes",
    ["queue"],
    buckets=[100, 500, 1000, 5000, 10000, 50000, 100000],
)


# ==============================================================================
# RATE LIMITING METRICS
# ==============================================================================

POLICY_RATE_LIMITED = Counter(
    "policy_rate_limited_total",
    "Total evaluations rejected due to rate limiting",
    ["source"],  # Labels: source IP or identifier
)

POLICY_THROTTLE_ACTIVE = Gauge(
    "policy_throttle_active",
    "Whether throttling is currently active (1=yes, 0=no)",
)


# ==============================================================================
# [H05-FIX] DEAD LETTER QUEUE (DLQ) METRICS
# ==============================================================================

DLQ_MESSAGES_TOTAL = Counter(
    "policy_dlq_messages_total",
    "Total messages sent to Dead Letter Queue",
    ["queue", "reason"],  # Labels: original queue, failure reason
)

DLQ_MESSAGES_CURRENT = Gauge(
    "policy_dlq_messages_current",
    "Current number of messages in DLQ",
    ["queue"],
)

DLQ_RETRIES_TOTAL = Counter(
    "policy_dlq_retries_total",
    "Total DLQ retry attempts",
    ["queue", "status"],  # Labels: queue, status=success|failure
)

DLQ_MESSAGES_ACKNOWLEDGED = Counter(
    "policy_dlq_acknowledged_total",
    "Total DLQ messages manually acknowledged (removed without retry)",
)

DLQ_MAX_RETRIES_EXCEEDED = Counter(
    "policy_dlq_max_retries_exceeded_total",
    "Total messages that exceeded max retry attempts",
    ["queue"],
)


# ==============================================================================
# [L02-FIX] TASKIQ SCHEDULED TASK METRICS
# ==============================================================================

TASKIQ_TASKS_TOTAL = Counter(
    "taskiq_tasks_total",
    "Total TaskIQ tasks executed",
    ["task_name", "status"],  # Labels: task name, status=success|failure|skipped
)

TASKIQ_TASK_DURATION = Histogram(
    "taskiq_task_duration_seconds",
    "TaskIQ task execution duration in seconds",
    ["task_name"],
    buckets=[0.1, 0.5, 1.0, 5.0, 10.0, 30.0, 60.0, 300.0, 600.0],
)

TASKIQ_TASKS_PENDING = Gauge(
    "taskiq_tasks_pending",
    "Number of pending TaskIQ tasks",
)

TASKIQ_RETRIES_TOTAL = Counter(
    "taskiq_retries_total",
    "Total TaskIQ task retries",
    ["task_name"],
)


# ==============================================================================
# HELPER FUNCTIONS
# ==============================================================================


def record_evaluation(scope: str, decision: str, latency: float) -> None:
    """Record a policy evaluation with metrics."""
    POLICY_EVALUATIONS_TOTAL.labels(scope=scope, decision=decision).inc()
    POLICY_EVALUATION_LATENCY.labels(scope=scope).observe(latency)


def record_deployment(
    target: str,
    success: bool,
    latency: float,
    rules_count: int,
) -> None:
    """Record a policy deployment with metrics."""
    POLICY_DEPLOYMENTS_TOTAL.labels(
        target=target,
        status="success" if success else "failure",
    ).inc()
    POLICY_DEPLOYMENT_LATENCY.labels(target=target).observe(latency)

    if success:
        # Update active rules gauge only on success
        POLICY_RULES_ACTIVE.labels(mode="total").set(rules_count)


def record_message(queue: str, success: bool, size_bytes: int) -> None:
    """Record a message sent to an engine."""
    POLICY_MESSAGES_SENT.labels(
        queue=queue,
        status="success" if success else "failure",
    ).inc()

    if success:
        POLICY_MESSAGE_SIZE_BYTES.labels(queue=queue).observe(size_bytes)


def update_policy_version(version: int) -> None:
    """Update the current policy version gauge."""
    POLICY_VERSION.set(version)


def update_active_rules(enforce: int, shadow: int, disabled: int) -> None:
    """Update the active rules gauge by mode."""
    POLICY_RULES_ACTIVE.labels(mode="enforce").set(enforce)
    POLICY_RULES_ACTIVE.labels(mode="shadow").set(shadow)
    POLICY_RULES_ACTIVE.labels(mode="disabled").set(disabled)


def record_rate_limited(source: str) -> None:
    """Record a rate-limited evaluation."""
    POLICY_RATE_LIMITED.labels(source=source).inc()


# ==============================================================================
# [H05-FIX] DLQ METRIC HELPERS
# ==============================================================================


def record_dlq_message(queue: str, reason: str) -> None:
    """Record a message added to DLQ."""
    DLQ_MESSAGES_TOTAL.labels(queue=queue, reason=reason).inc()


def update_dlq_current(queue: str, count: int) -> None:
    """Update current DLQ message count for a queue."""
    DLQ_MESSAGES_CURRENT.labels(queue=queue).set(count)


def record_dlq_retry(queue: str, success: bool) -> None:
    """Record a DLQ retry attempt."""
    DLQ_RETRIES_TOTAL.labels(
        queue=queue,
        status="success" if success else "failure",
    ).inc()


def record_dlq_acknowledged() -> None:
    """Record a manually acknowledged DLQ message."""
    DLQ_MESSAGES_ACKNOWLEDGED.inc()


def record_dlq_max_retries(queue: str) -> None:
    """Record when a message exceeds max retries."""
    DLQ_MAX_RETRIES_EXCEEDED.labels(queue=queue).inc()


# ==============================================================================
# [L02-FIX] TASKIQ METRIC HELPERS
# ==============================================================================


def record_taskiq_execution(
    task_name: str,
    status: str,
    duration: float,
) -> None:
    """
    Record a TaskIQ task execution.

    Args:
        task_name: Name of the task
        status: One of "success", "failure", "skipped"
        duration: Execution time in seconds
    """
    TASKIQ_TASKS_TOTAL.labels(task_name=task_name, status=status).inc()
    TASKIQ_TASK_DURATION.labels(task_name=task_name).observe(duration)


def update_taskiq_pending(count: int) -> None:
    """Update the count of pending TaskIQ tasks."""
    TASKIQ_TASKS_PENDING.set(count)


def record_taskiq_retry(task_name: str) -> None:
    """Record a TaskIQ task retry."""
    TASKIQ_RETRIES_TOTAL.labels(task_name=task_name).inc()
