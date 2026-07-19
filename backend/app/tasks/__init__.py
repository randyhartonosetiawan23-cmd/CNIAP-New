from .academic_policy_task import enforce_exam_policy_task
from .automation_tasks import (
    backup_single_device_task,
    check_compliance_single_task,
    deploy_config_task,
    scheduled_backup_task,
    scheduled_compliance_task,
)
from .dns_aggregation import aggregate_dns_logs_hourly, cleanup_old_dns_logs
from .generation import generate_bulk_vouchers
from .nas_interface_audit import refresh_nas_interface_monthly_audit_task
from .maintenance_tasks import (
    aggregate_traffic_stats_task,
    cleanup_expired_tokens_task,
    cleanup_old_audit_logs_task,
    cleanup_stale_jobs_task,
    enforce_quotas_task,
    nas_health_check_task,
    optimize_database_task,
    run_ai_analysis_task,
    sync_policy_engine_task,
)
from .metrics_aggregation import (
    aggregate_daily_metrics,
    aggregate_hourly_metrics,
    aggregate_monthly_metrics,
    aggregate_weekly_metrics,
)
from .notifications import (
    send_alert_email_task,
    send_batch_emails_task,
    send_email_task,
    send_quota_warning_task,
    send_telegram_alert_task,
    send_telegram_task,
)
from .privacy_cleanup_task import cleanup_expired_pii, manual_anonymize_user
from .radius_maintenance import cleanup_ghost_sessions_task
from .reports import (
    generate_daily_usage_report,
    generate_report_on_demand,
    generate_weekly_usage_report,
)
from .traffic_aggregation import task_aggregate_daily_traffic
from .zabbix_sync import sync_zabbix_metrics_task, sync_zabbix_status_task
from .nas_outage_tasks import run_single_cycle, start_outage_detection, stop_outage_detection

__all__ = [
    # Metrics aggregation
    "aggregate_daily_metrics",
    # DNS aggregation
    "aggregate_dns_logs_hourly",
    "aggregate_hourly_metrics",
    "aggregate_monthly_metrics",
    # Maintenance
    "aggregate_traffic_stats_task",
    "refresh_nas_interface_monthly_audit_task",
    "aggregate_weekly_metrics",
    # Automation
    "backup_single_device_task",
    "check_compliance_single_task",
    # Privacy
    "cleanup_expired_pii",
    "cleanup_expired_tokens_task",
    # RADIUS maintenance
    "cleanup_ghost_sessions_task",
    "cleanup_old_audit_logs_task",
    "cleanup_old_dns_logs",
    "cleanup_stale_jobs_task",
    "deploy_config_task",
    # Academic policy enforcement
    "enforce_exam_policy_task",
    "enforce_quotas_task",
    # Generation
    "generate_bulk_vouchers",
    # Reports
    "generate_daily_usage_report",
    "generate_report_on_demand",
    "generate_weekly_usage_report",
    "manual_anonymize_user",
    "nas_health_check_task",
    "optimize_database_task",
    "run_ai_analysis_task",
    "scheduled_backup_task",
    "scheduled_compliance_task",
    # Notifications
    "send_alert_email_task",
    "send_batch_emails_task",
    "send_email_task",
    "send_quota_warning_task",
    "send_telegram_alert_task",
    "send_telegram_task",
    "sync_policy_engine_task",
    "sync_zabbix_metrics_task",
    # Zabbix
    "sync_zabbix_status_task",
    # Traffic aggregation
    "task_aggregate_daily_traffic",
    # NAS Outage Detection
    "start_outage_detection",
    "stop_outage_detection",
    "run_single_cycle",
]
