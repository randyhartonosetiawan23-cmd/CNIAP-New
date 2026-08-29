"""Configuration Module - CNIAP Enterprise v0.9
Standard: OWASP ASVS, Zero Trust Architecture
Refactored for Ruff Compliance (ANN101, ANN102, N802, TRY003) & Strict Typing
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Literal

from pydantic import (
    Field,
    PostgresDsn,
    RedisDsn,
    SecretStr,
    computed_field,
    field_validator,
    model_validator,
)
from pydantic.fields import FieldInfo
from pydantic_settings import (
    BaseSettings,
    EnvSettingsSource,
    PydanticBaseSettingsSource,
    SettingsConfigDict,
)


# [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add explicit Pydantic settings-source annotations.
# REASON  : Close mypy no-untyped-def findings without changing source precedence.
# IMPACT  : Backend settings type checking only; runtime configuration behavior is unchanged.
# REF     : CNIAP-0155
class FileAwareEnvSettingsSource(EnvSettingsSource):
    """Env source with support for `<FIELD>_FILE` secret indirection.

    The loader keeps the normal env var precedence, but when a matching
    `<FIELD>_FILE` variable exists it reads the file contents and uses that
    as the field value. This mirrors the Docker secret-file pattern while
    still allowing literal env fallbacks during rollout.
    """

    def get_field_value(
        self,
        field: FieldInfo,
        field_name: str,
    ) -> tuple[Any, str, bool]:
        file_var = f"{field_name}_FILE"
        file_path = os.getenv(file_var)
        if file_path:
            secret_path = Path(file_path.strip())
            if not secret_path.is_file():
                msg = f"{file_var} points to missing secret file: {secret_path}"
                raise ValueError(msg)

            value = secret_path.read_text(encoding="utf-8").rstrip("\r\n")
            return value, field_name, False

        return super().get_field_value(field, field_name)


# --- SETUP PATH ---
# backend/app/core/config.py -> backend/
BASE_DIR = Path(__file__).resolve().parent.parent.parent
ENV_PATH = BASE_DIR / ".env"


class Settings(BaseSettings):
    """Global Application Configuration (Single Source of Truth).
    Implements strict validation for Enterprise Security & Zero Trust Architecture.
    """

    # ------------------------------------------------------------------
    # 1. GENERAL APP INFO
    # ------------------------------------------------------------------
    PROJECT_NAME: str = "CNIAP Enterprise"
    API_V1_STR: str = "/api/v1"
    API_VERSION: str = "1.0.0-RC1"

    # Context environment (Critical for security toggles)
    ENVIRONMENT: Literal["development", "production", "testing"] = "development"

    # [SECURITY] Debug Mode must be FALSE in production
    DEBUG: bool = False

    # Timezone
    TZ: str = "Asia/Makassar"

    # Infrastructure Capacity (Displayed on Public Login)
    CORE_UPLINK_CAPACITY: str = "10.0 Gbps"

    # [REQUIRED] Initial superuser credentials - must be set via environment
    FIRST_SUPERUSER_USERNAME: str  # Required - no default
    FIRST_SUPERUSER_PASSWORD: SecretStr  # Required - no default
    FIRST_SUPERUSER_EMAIL: str  # Required - no default

    # ------------------------------------------------------------------
    # 2. SECURITY & AUTH (OWASP & Zero Trust)
    # ------------------------------------------------------------------
    # [SECURITY] Use SecretStr to prevent leakage in logs/tracebacks
    SECRET_KEY: SecretStr

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Algorithm: HS256 (Symmetric) - RS256 recommended for future federation
    ALGORITHM: str = "HS256"

    # [OWASP] CORS & Host Protection
    BACKEND_CORS_ORIGINS: list[str] = Field(default_factory=list)

    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Resolve bounded CORS defaults and disable JWT query WebSocket auth by default.
    # REASON      : Empty origins previously became wildcard access and URL tokens leaked into logs.
    # RISK        : Legacy WebSocket clients must request one-time tickets or opt into rollback mode.
    # MITIGATION  : Temporarily set WS_ALLOW_LEGACY_QUERY_TOKEN=true while migrating a known client.
    # TESTING     : Config and WebSocket regression suites cover secure defaults and rollback mode.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-0155
    # ============================================================
    WS_ALLOW_LEGACY_QUERY_TOKEN: bool = False
    CORS_ALLOW_CREDENTIALS: bool = True
    TRUSTED_HOSTS: list[str] = Field(default_factory=lambda: ["localhost", "127.0.0.1"])
    ALLOWED_LOCAL_NETWORKS: list[str] = Field(default_factory=list)

    # [OWASP] HTTPS / HSTS Configuration (Production Only)
    # Force HTTP to HTTPS redirect and enable HSTS Header
    SECURE_SSL_REDIRECT: bool = False
    SECURE_HSTS_SECONDS: int = 31536000  # 1 Year
    SECURE_HSTS_INCLUDE_SUBDOMAINS: bool = True
    SECURE_HSTS_PRELOAD: bool = True

    # [ENTERPRISE] Centralized IdP Configuration (Keycloak)
    KEYCLOAK_URL: str | None = None
    KEYCLOAK_REALM: str = "cniap-admin"
    KEYCLOAK_CLIENT_ID: str = "cniap-backend"
    KEYCLOAK_CLIENT_SECRET: SecretStr | None = None
    KEYCLOAK_ADMIN_USERNAME: str | None = None
    KEYCLOAK_ADMIN_PASSWORD: SecretStr | None = None

    # [FEDERATION] SAML 2.0 Configuration (Consolidated in Section 6C)

    # ------------------------------------------------------------------
    # 2B. GLOBAL SSL/TLS TOGGLE (Master Switch for Production)
    # ------------------------------------------------------------------
    # [SECURITY] Set SSL_ENABLED=true for production to enable all SSL at once
    # This simplifies deployment: just change one env var when going to prod
    SSL_ENABLED: bool = False

    # [COMPUTED] Effective SSL settings based on SSL_ENABLED toggle
    @property
    def effective_ssl_redirect(self: Settings) -> bool:
        """Check if SSL redirect should be enabled.

        Returns:
            bool: True if either SSL_ENABLED or SECURE_SSL_REDIRECT is True.

        """
        return self.SSL_ENABLED or self.SECURE_SSL_REDIRECT

    @property
    def effective_postgres_ssl(self: Settings) -> str:
        """Get the effective PostgreSQL SSL mode.

        Upgrades to 'require' if SSL_ENABLED is True and mode was 'disable'.

        Returns:
            str: The effective SSL mode string.

        """
        if self.SSL_ENABLED and self.POSTGRES_SSL_MODE == "disable":
            return "require"
        return self.POSTGRES_SSL_MODE

    @property
    def effective_redis_ssl(self: Settings) -> bool:
        """Returns True if Redis SSL should be enabled."""
        return self.SSL_ENABLED or self.REDIS_SSL

    @property
    def effective_rabbitmq_ssl(self: Settings) -> bool:
        """Returns True if RabbitMQ SSL should be enabled."""
        return self.SSL_ENABLED or self.RABBITMQ_USE_SSL

    @property
    def is_dev(self) -> bool:
        """Check if environment is development."""
        return self.ENVIRONMENT == "development"

    @property
    def is_prod(self) -> bool:
        """Check if environment is production."""
        return self.ENVIRONMENT == "production"

    @property
    def resolved_cors_origins(self) -> list[str]:
        """Return explicit origins, or a bounded localhost set outside production."""
        if self.BACKEND_CORS_ORIGINS:
            return list(self.BACKEND_CORS_ORIGINS)
        if self.ENVIRONMENT in {"development", "testing"}:
            return ["http://localhost:3000", "http://127.0.0.1:3000"]
        msg = "BACKEND_CORS_ORIGINS must not be empty in production!"
        raise ValueError(msg)

    @property
    def is_test(self) -> bool:
        """Check if environment is testing."""
        return self.ENVIRONMENT == "testing"

    # ------------------------------------------------------------------
    # 3. DATABASE (PostgreSQL / TimescaleDB)
    # ------------------------------------------------------------------
    POSTGRES_SERVER: str
    POSTGRES_PORT: int = 5432
    POSTGRES_USER: str
    POSTGRES_DB: str
    POSTGRES_PASSWORD: SecretStr

    # [ZERO TRUST] SSL Mode: 'require' atau 'verify-full' di Production
    POSTGRES_SSL_MODE: Literal[
        "disable",
        "allow",
        "prefer",
        "require",
        "verify-ca",
        "verify-full",
    ] = "prefer"

    # [2026-05-16] engineer@sistem.id
    # CHANGE  : Reduced DB_POOL_SIZE and DB_MAX_OVERFLOW to support PgBouncer transaction pooling.
    # REASON  : Prevent database connection saturation and pool connection management at infrastructure layer.
    # IMPACT  : config.py, Settings::DB_POOL_SIZE, Settings::DB_MAX_OVERFLOW
    # REF     : none
    DB_POOL_SIZE: int = 20
    DB_MAX_OVERFLOW: int = 30
    DB_POOL_TIMEOUT: int = 60  # Increased from 30s (HDD-friendly)
    DB_POOL_RECYCLE: int = 1800  # 30 min (from 1 hour)

    # [FIX N802] Function names converted to lowercase (snake_case)
    # [FIX ANN101] Added explicit type for 'self'

    @computed_field  # type: ignore[misc]
    @property
    def sqlalchemy_database_uri(self: Settings) -> str:
        """URL Async untuk SQLModel + AsyncPG."""
        query = {}
        if self.effective_postgres_ssl != "disable":
            query["ssl"] = self.effective_postgres_ssl

        return str(
            PostgresDsn.build(
                scheme="postgresql+asyncpg",
                username=self.POSTGRES_USER,
                password=self.POSTGRES_PASSWORD.get_secret_value(),
                host=self.POSTGRES_SERVER,
                port=self.POSTGRES_PORT,
                path=f"{self.POSTGRES_DB}",
                query=(
                    f"ssl={self.effective_postgres_ssl}"
                    if self.effective_postgres_ssl != "disable"
                    else None
                ),
            ),
        )

    # [FIX N802]
    # [FIX ANN101] Added explicit type for 'self'
    @computed_field  # type: ignore[misc]
    @property
    def sqlalchemy_sync_uri(self: Settings) -> str:
        """URL Sync untuk Alembic (Migrations)."""
        return str(
            PostgresDsn.build(
                scheme="postgresql",
                username=self.POSTGRES_USER,
                password=self.POSTGRES_PASSWORD.get_secret_value(),
                host=self.POSTGRES_SERVER,
                port=self.POSTGRES_PORT,
                path=f"{self.POSTGRES_DB}",
                query=(
                    f"sslmode={self.effective_postgres_ssl}"
                    if self.effective_postgres_ssl != "disable"
                    else None
                ),
            ),
        )

    # ======================================================================
    # 3B. SENTRY ERROR TRACKING
    # ======================================================================
    SENTRY_DSN: str | None = None
    SENTRY_TRACES_SAMPLE_RATE: float = 0.5
    SENTRY_PROFILING_SAMPLE_RATE: float = 0.5

    # ------------------------------------------------------------------
    # 4. REDIS (Cache & Rate Limiter)
    # ------------------------------------------------------------------
    REDIS_HOST: str
    REDIS_PORT: int = 6379
    REDIS_DB: int = 0
    REDIS_DB_GO: int = 1
    # [DATE: 2026-08-27] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Keep the Rust DB compatibility setting on canonical DB0.
    # REASON  : Rust SNMP telemetry and dynamic schemas share DB0; Redis Cluster
    #           does not support the previous logical DB2 isolation contract.
    # IMPACT  : Backend configuration compatibility and Rust schema synchronization.
    # REF     : NAS-REDIS-DB0-CANONICAL-2026-08-27
    REDIS_DB_RUST: int = 0
    PING_INTERVAL_SECS: int = 2
    REDIS_PASSWORD: SecretStr | None = None
    REDIS_SSL: bool = False
    REDIS_CERT_DIR: str = "/app/certs/redis"

    # [RESILIENCE] Redis Sentinel for High Availability
    # REDIS_TYPE: Literal["standalone", "sentinel"]
    REDIS_TYPE: str = "standalone"
    # List of nodes: ["sentinel1:26379", "sentinel2:26379"]
    REDIS_SENTINELS: list[str] = Field(default_factory=list)
    REDIS_MASTER_NAME: str = "mymaster"

    # [PERF 2026-05-13] Optimized for 32GB RAM + high-frequency telemetry
    REDIS_POOL_SIZE: int = 200  # Increased from 50 (high concurrency)
    REDIS_POOL_TIMEOUT: float = 10.0  # Increased from 5.0 (network-friendly)

    # [FIX N802]
    # [FIX ANN101] Added explicit type for 'self'
    @computed_field  # type: ignore[misc]
    @property
    def redis_url(self: Settings) -> str:
        """URL Redis valid (redis:// atau rediss://).
        Supports redis+sentinel:// for clusters (Rust/Go Engine compatibility).
        """
        if self.REDIS_TYPE == "sentinel" and self.REDIS_SENTINELS:
            # Build sentinel URL format for engines (Rust/Go compatible)
            # Format: redis+sentinel://host1:port1,host2:port2/master_name/db
            nodes = ",".join(self.REDIS_SENTINELS)
            scheme = "rediss+sentinel" if self.effective_redis_ssl else "redis+sentinel"
            return f"{scheme}://{nodes}/{self.REDIS_MASTER_NAME}/{self.REDIS_DB}"

        scheme = "rediss" if self.effective_redis_ssl else "redis"
        password = (
            self.REDIS_PASSWORD.get_secret_value() if self.REDIS_PASSWORD else None
        )

        return str(
            RedisDsn.build(
                scheme=scheme,
                password=password,
                host=self.REDIS_HOST,
                port=self.REDIS_PORT,
                path=f"{self.REDIS_DB}",
            ),
        )

    # [OWASP] Lowercase property name for PEP 8 compliance (N802 fix)
    @property
    def redis_uri(self) -> str:
        """Alias for redis_url to satisfy legacy/cache code."""
        return self.redis_url

    # ------------------------------------------------------------------
    # 5. RABBITMQ (Task Broker)
    # ------------------------------------------------------------------
    # ============================================================
    # CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
    # ============================================================
    # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE      : Require explicit RabbitMQ service credentials in every environment.
    # REASON      : Empty and guest defaults silently disabled broker authentication hygiene.
    # RISK        : Misconfigured development/test processes now fail during settings validation.
    # MITIGATION  : Supply RABBITMQ_USER and RABBITMQ_PASS through env or *_FILE secrets.
    # TESTING     : Settings regression test verifies missing credentials fail closed.
    # APPROVAL    : Pending repository review.
    # REF         : CNIAP-0155
    # ============================================================
    RABBITMQ_HOST: str
    RABBITMQ_PORT: int = 5672
    RABBITMQ_USER: str
    RABBITMQ_PASS: SecretStr
    RABBITMQ_VHOST: str = "/"
    RABBITMQ_HEARTBEAT: int = 120
    """AMQP heartbeat interval (seconds). Default 120 = 6min timeout before drop.
    Higher values tolerate temporary event-loop blocking (DB backup/restore).
    RabbitMQ timeout = 3 x heartbeat interval."""
    RABBITMQ_USE_SSL: bool = False
    RABBITMQ_SSL_CACERT_FILE: str | None = None
    RABBITMQ_SSL_CERT_FILE: str | None = None
    RABBITMQ_SSL_KEY_FILE: str | None = None

    @computed_field  # type: ignore[misc]
    @property
    def rabbitmq_url(self: Settings) -> str:
        """AMQP URL for TaskIQ broker with SSL support."""
        from urllib.parse import quote

        vhost = (
            self.RABBITMQ_VHOST
            if self.RABBITMQ_VHOST.startswith("/")
            else f"/{self.RABBITMQ_VHOST}"
        )

        # [SECURITY] URL-encode password to handle special characters
        password = quote(self.RABBITMQ_PASS.get_secret_value(), safe="")
        username = quote(self.RABBITMQ_USER, safe="")

        # [SSL/TLS] Use amqps:// scheme if SSL is enabled
        scheme = "amqps" if self.effective_rabbitmq_ssl else "amqp"

        return f"{scheme}://{username}:{password}@{self.RABBITMQ_HOST}:{self.RABBITMQ_PORT}{vhost}"

    # ------------------------------------------------------------------
    # 5B. NATS (High-Performance Telemetry Broker)
    # ------------------------------------------------------------------
    NATS_URL: str = "nats://nats:4222"
    NATS_TOKEN: SecretStr | None = None
    NATS_CONNECT_TIMEOUT: int = 10
    NATS_RECONNECT_WAIT: int = 2
    NATS_MAX_RECONNECT_ATTEMPTS: int = 60
    RABBITMQ_TELEMETRY_CONSUMER_ENABLED: bool = False

    # ======================================================================
    # 6. FREERADIUS SECURITY CONFIGURATION (MVP FEATURE)
    # ======================================================================
    # !! CRITICAL: FreeRADIUS is the primary MVP feature of the system
    # !! All configurations must work flawlessly without errors

    # [SECURITY] Shared secret for Backend <-> NAS communication
    # * Minimum 16 characters (enforced via validator)
    RADIUS_SECRET: SecretStr = SecretStr("")

    # [SECURITY] Password for EAP certificate private key
    RADIUS_CERT_PASS: SecretStr = SecretStr("")

    # * FreeRADIUS server location for API calls
    RADIUS_API_HOST: str = "http://radius:1812"

    # [OWASP A05] Change of Authorization (RFC 5176) - Dynamic session control
    RADIUS_COA_ENABLED: bool = True
    RADIUS_COA_PORT: int = 3799
    # [SECURITY] BlastRADIUS mitigation - require Message-Authenticator
    RADIUS_COA_REQUIRE_MESSAGE_AUTH: bool = True

    # [AUDIT] RADIUS Accounting (RFC 2866) - Session tracking
    RADIUS_ACCOUNTING_ENABLED: bool = True
    # [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Disable legacy Python ICMP probes by default while retaining an explicit rollback gate.
    # REASON  : Rust pinger owns ICMP state; parallel Python probes produced conflicting reachability.
    # IMPACT  : TaskIQ/APScheduler NAS ping jobs skip unless explicitly enabled.
    # REF     : CNIAP-0155
    LEGACY_NAS_PING_ENABLED: bool = False
    RADIUS_ACCOUNTING_PORT: int = 1813
    RADIUS_INTERIM_INTERVAL: int = 300  # 5 minutes - update interval

    # [SECURITY] EAP/TLS Configuration (WPA2/WPA3-Enterprise 802.1X)
    # * Supported methods: PEAP, TTLS, TLS, FAST
    RADIUS_EAP_TYPE: Literal["PEAP", "TTLS", "TLS", "FAST"] = "PEAP"
    RADIUS_CA_CERT: str = "/etc/raddb/certs/ca.pem"
    RADIUS_SERVER_CERT: str = "/etc/raddb/certs/server.pem"
    RADIUS_SERVER_KEY: str = "/etc/raddb/certs/server.key"
    RADIUS_DH_FILE: str = "/etc/raddb/certs/dh"
    RADIUS_CERT_VERIFY_MODE: Literal["none", "client-and-server"] = "client-and-server"

    # [AUDIT] Session management limits
    RADIUS_SESSION_TIMEOUT: int = 86400  # 24 hours max session
    RADIUS_IDLE_TIMEOUT: int = 3600  # 1 hour idle timeout
    RADIUS_MAX_CONCURRENT_SESSIONS: int = 2  # Per user limit

    # [SECURITY] FreeRADIUS 3.2 hardening (following best practices)
    # * Anti brute-force: delay reject responses
    RADIUS_REJECT_DELAY: float = 1.0  # seconds
    # * DoS protection: max processing time
    RADIUS_MAX_REQUEST_TIME: int = 30  # seconds
    # * Duplicate detection window
    RADIUS_CLEANUP_DELAY: int = 5  # seconds
    # * Response validity window
    RADIUS_RESPONSE_WINDOW: int = 300  # 5 minutes

    # [RISK] Shared secret policy
    RADIUS_SECRET_MIN_LENGTH: int = 16  # Enforce strong secrets
    RADIUS_SECRET_ROTATION_DAYS: int = 90  # Rotation recommendation

    # ======================================================================
    # 6B. CAPTIVE PORTAL & OAUTH CONFIGURATION
    # ======================================================================

    # [OAUTH] Google OAuth credentials
    # Get from: https://console.cloud.google.com/apis/credentials
    GOOGLE_CLIENT_ID: str | None = None
    GOOGLE_CLIENT_SECRET: SecretStr | None = None
    GOOGLE_REDIRECT_URI: str | None = (
        None  # https://portal.domain/api/public/portal/sso/google/complete
    )

    # [PORTAL] Captive Portal settings
    PORTAL_HMAC_SECRET: SecretStr = SecretStr("")
    PORTAL_SESSION_DURATION: int = 3600  # 1 hour default
    PORTAL_SUCCESS_REDIRECT: str = "https://www.google.com"
    PORTAL_MAX_DEVICES_PER_USER: int = 5
    PORTAL_AUTO_LOGIN_DAYS: int = 30  # How long MAC auto-login is valid

    # ------------------------------------------------------------------
    # 6C. SAML SSO CONFIGURATION (Enterprise)
    # ------------------------------------------------------------------
    SAML_ENABLED: bool = False
    SAML_STRICT_MODE: bool = True  # Reject unsigned responses
    SAML_DEBUG: bool = False

    # Service Provider (SP) Settings
    SAML_SP_ENTITY_ID: str = "cniap-backend"
    SAML_SP_ACS_URL: str = "https://acc.politala.ac.id/api/v1/auth/saml/callback"
    SAML_SP_SLS_URL: str = "https://acc.politala.ac.id/api/v1/auth/saml/logout"
    SAML_SP_CERT: str = ""  # SP X.509 certificate (PEM, no headers)
    SAML_SP_KEY: str = ""  # SP private key (PEM, no headers)

    # Identity Provider (IdP) Settings
    SAML_IDP_ENTITY_ID: str | None = None
    SAML_IDP_SSO_URL: str | None = None
    SAML_IDP_CERT: str | None = None

    # Attribute Mapping (IdP -> App)
    SAML_ATTR_EMAIL: str = "email"
    SAML_ATTR_FIRSTNAME: str = "firstname"
    SAML_ATTR_LASTNAME: str = "lastname"
    SAML_ATTR_USERNAME: str = "username"
    SAML_ATTR_GROUPS: str = "groups"

    # ------------------------------------------------------------------
    # 6D. NOTIFICATION SERVICES (Multi-Channel)
    # ------------------------------------------------------------------
    # [TELEGRAM] Bot notifications
    TELEGRAM_BOT_TOKEN: str | None = None
    TELEGRAM_DEFAULT_CHAT_ID: str | None = None

    # [WEBHOOK] External integrations (Slack, Discord, PagerDuty, etc.)
    WEBHOOK_QUOTA_URL: str | None = None  # Quota warning events
    WEBHOOK_ALERT_URL: str | None = None  # Monitoring alerts
    WEBHOOK_REPORT_URL: str | None = None  # Report completion

    # ======================================================================
    # 6E. REPORTING & SMTP ENDPOINTS
    # ======================================================================

    # [REPORTING] Automated PDF Report
    # Default: Weekly Monday at 08:00 AM (Cron Syntax)
    REPORTING_ENABLED: bool = True
    REPORTING_SCHEDULE: str = "0 8 * * 1"
    REPORTING_RECIPIENTS: list[str] = []  # Set via environment
    REPORTING_LOGO_PATH: str = "/app/static/logo.png"

    # [SMTP] Email Service
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: SecretStr | None = None
    SMTP_TLS: bool = True
    SMTP_FROM_EMAIL: str = "noreply@campus-nms.local"
    SMTP_FROM_NAME: str = "CNIAP Enterprise Notifications"

    # ======================================================================
    # 7. OWASP TOP 10 SECURITY CONTROLS
    # ======================================================================

    # [OWASP] A01:2021 - Broken Access Control
    # * Inter-service authentication
    API_KEY_HEADER: str = "X-API-Key"
    # [ZERO-TRUST] Internal Service Key (Must be set in .env)
    # Generated with: openssl rand -hex 32
    INTERNAL_API_KEY: SecretStr | None = None

    # [OWASP] A02:2021 - Cryptographic Failures
    # * Data encryption at-rest (AES-256-GCM)
    ENCRYPTION_KEY: SecretStr | None = None
    DATA_ENCRYPTION_ENABLED: bool = False

    # [OWASP] A03:2021 - Injection Prevention
    # * Database safety limits
    DB_QUERY_TIMEOUT: int = 30  # seconds
    DB_STATEMENT_TIMEOUT: int = 60000  # milliseconds
    MAX_QUERY_RESULTS: int = 10000
    DB_PARAMETERIZED_ONLY: bool = True  # Enforce prepared statements

    # [OWASP] A05:2021 - Security Misconfiguration
    # * Security headers (middleware already exists, add config)
    SECURITY_HEADERS_ENABLED: bool = False
    CSP_POLICY: str = (
        "default-src 'self'; "
        "img-src 'self' data: https://fastapi.tiangolo.com; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net; "
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "frame-ancestors 'none';"
    )
    HSTS_MAX_AGE: int = 31536000  # 1 year
    # * GZip Compression
    # [PERF] Disabled because Traefik handles compression (offloads CPU)
    GZIP_ENABLED: bool = False
    GZIP_MIN_SIZE: int = 1000  # bytes

    # * Session cookie security
    SESSION_COOKIE_SECURE: bool = True
    SESSION_COOKIE_HTTPONLY: bool = True
    SESSION_COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    SESSION_COOKIE_MAX_AGE: int = 86400  # 24 hours

    # [OWASP] A07:2021 - Identification and Authentication Failures
    # * JWT Security (enhance existing config)
    JWT_ISSUER: str = "campus-nms"
    JWT_AUDIENCE: list[str] = ["nms-frontend", "nms-mobile"]
    JWT_LEEWAY_SECONDS: int = 30
    JWT_REQUIRE_CLAIMS: list[str] = ["exp", "iat", "sub", "type", "jti"]

    # * Login attempt protection (anti brute-force)
    MAX_LOGIN_ATTEMPTS: int = 5
    ACCOUNT_LOCKOUT_DURATION: int = 900  # 15 minutes
    LOGIN_HISTORY_RETENTION_DAYS: int = 90

    # * Password policy (for validation)
    PASSWORD_MIN_LENGTH: int = 12
    PASSWORD_REQUIRE_UPPERCASE: bool = True
    PASSWORD_REQUIRE_LOWERCASE: bool = True
    PASSWORD_REQUIRE_DIGIT: bool = True
    PASSWORD_REQUIRE_SPECIAL: bool = True
    PASSWORD_REJECT_COMMON: bool = True  # Check common passwords list
    PASSWORD_BREACH_CHECK: bool = False  # Check HIBP API

    # [SECURITY] Periodic Password Rotation
    # NIST recommends against forced rotation, but enterprise policy may differ
    # Default: False (Optional per user request)
    PASSWORD_ROTATION_ENABLED: bool = False
    PASSWORD_ROTATION_DAYS: int = 90

    # [ZERO-TRUST] MFA/2FA Configuration (OPTIONAL - not required for login)
    # ? Users can login without MFA but will be flagged and recommended to enable
    # NOTE MFA does NOT apply to RADIUS (uses EAP-TLS/PEAP instead)
    MFA_ENABLED: bool = True  # Enable MFA feature globally
    MFA_REQUIRED: bool = False  # If True, all users MUST enable MFA
    MFA_ISSUER: str = "CNIAP Enterprise"
    MFA_TOKEN_VALIDITY: int = 300  # 5 minutes
    MFA_BACKUP_CODES_COUNT: int = 10
    # [AUDIT] Flag users without MFA in audit log
    MFA_WARNING_NON_ACTIVATED: bool = True

    # [OWASP] A08:2021 - Software and Data Integrity Failures
    ENABLE_REQUEST_SIGNING: bool = False
    WEBHOOK_SECRET: SecretStr | None = None

    # [OWASP] A09:2021 - Security Logging and Monitoring Failures
    # [AUDIT] Comprehensive audit logging
    AUDIT_LOG_ENABLED: bool = True
    AUDIT_LOG_RETENTION_DAYS: int = 365  # 1 year minimum
    # [PII] Sensitive parameters to filter from logs
    SENSITIVE_PARAM_FILTER: list[str] = Field(
        default_factory=lambda: [
            "password",
            "token",
            "secret",
            "key",
            "authorization",
            "mfa_secret",
            "backup_codes",
            "cert_pass",
            "db_pass",
        ],
    )
    LOG_LEVEL: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    LOG_STRUCTURED: bool = True  # JSON logs via structlog
    # * Alert webhook for critical security events
    SECURITY_EVENT_WEBHOOK: str | None = None

    # ======================================================================
    # 8. ZERO TRUST ARCHITECTURE
    # ======================================================================

    # [ZERO-TRUST] Mutual TLS for service-to-service communication
    ENABLE_MTLS: bool = False
    MTLS_CLIENT_CERT: str | None = None
    MTLS_CLIENT_KEY: str | None = None
    MTLS_CA_BUNDLE: str | None = None
    MTLS_VERIFY_MODE: Literal["none", "optional", "required"] = "required"

    # [ZERO-TRUST] IP-based Access Control (Geo-aware)
    # INFO System already has GeoIPProvider for tracking
    ENABLE_IP_WHITELIST: bool = False
    ALLOWED_IP_RANGES: list[str] = []  # CIDR: ["10.0.0.0/8"]
    BLOCKED_IP_RANGES: list[str] = []
    ENABLE_GEO_BLOCKING: bool = False
    BLOCKED_COUNTRIES: list[str] = []  # ISO codes: ["CN", "RU"]
    ALLOWED_COUNTRIES: list[str] = []  # If set, only these allowed

    # [ZERO-TRUST] Service Mesh Integration (future-ready)
    SERVICE_MESH_ENABLED: bool = False
    SERVICE_NAME: str = "campus-nms-backend"
    SERVICE_NAMESPACE: str = "default"

    # ======================================================================
    # 9. RATE LIMITING & DDOS PROTECTION
    # ======================================================================

    # [SECURITY] Rate limiting with Redis backend
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_STRATEGY: Literal["fixed-window", "sliding-window", "token-bucket"] = (
        "sliding-window"
    )

    # * Global limits
    RATE_LIMIT_PER_MINUTE: int = 60
    RATE_LIMIT_PER_HOUR: int = 1000
    RATE_LIMIT_BURST: int = 10

    # * Endpoint-specific limits (used via decorator)
    LOGIN_RATE_LIMIT_PER_MINUTE: int = 5  # Anti brute-force
    SIGNUP_RATE_LIMIT_PER_HOUR: int = 3
    API_READ_RATE_LIMIT_PER_MINUTE: int = 100
    API_WRITE_RATE_LIMIT_PER_MINUTE: int = 30
    ADMIN_RATE_LIMIT_PER_MINUTE: int = 200

    # * Rate limit exemptions
    RATE_LIMIT_EXEMPT_IPS: list[str] = Field(default_factory=lambda: ["127.0.0.1"])

    # ======================================================================
    # 10. ENHANCED DATABASE SECURITY
    # ======================================================================

    # [SECURITY] Connection encryption (TLS/SSL)
    DB_SSL_CERT: str | None = None
    DB_SSL_KEY: str | None = None
    DB_SSL_ROOT_CERT: str | None = None
    DB_SSL_CRL: str | None = None  # Certificate Revocation List

    # [PII] Column-level encryption for sensitive data
    DB_ENCRYPT_SENSITIVE_COLUMNS: bool = False
    DB_ENCRYPTION_KEY_ID: str | None = None  # KMS key ID

    # [PERF] Query safety & monitoring
    DB_ENABLE_QUERY_LOG: bool = False  # Expensive, audit only
    DB_SLOW_QUERY_THRESHOLD: float = 1.0  # seconds
    DB_EXPLAIN_ANALYZE_SLOW_QUERIES: bool = False
    # [PERF] DB SQL echo toggle -- decoupled from DEBUG
    # When DEBUG=true, SQLAlchemy previously echoed all SQL statements,
    # causing significant CPU overhead on hot paths.
    DB_SQL_ECHO: bool = False

    # ======================================================================
    # POLICY ENGINE OPTIMIZATION (CPU)
    # ======================================================================

    # [PERF] Cache active policy rules in memory to avoid repeated DB queries.
    # Keep disabled by default; enable per environment after staging validation.
    POLICY_RUNTIME_CACHE_ENABLED: bool = False

    # [PERF] How long (seconds) to cache active rules per scope
    POLICY_ACTIVE_RULES_CACHE_TTL_SECONDS: int = 5

    # [PERF] Batch policy hit_count/last_hit_at updates via Redis + background flusher.
    # Keep disabled by default; enable per environment after staging validation.
    POLICY_HIT_ASYNC_FLUSH_ENABLED: bool = False

    # [PERF] How often (seconds) to flush batched policy hits to PostgreSQL
    POLICY_HIT_FLUSH_INTERVAL_SECONDS: int = 10

    # [PERF] Connection pool monitoring
    DB_POOL_LOGGING: bool = False
    DB_POOL_PRE_PING: bool = True  # Test connections before use

    # ======================================================================
    # 11. GEO-LOCATION SERVICES (Security Context)
    # ======================================================================

    # INFO System sudah punya GeoIPProvider interface
    # * Tambahkan real provider configuration
    GEOIP_PROVIDER: Literal["stub", "maxmind", "ipapi", "ipstack"] = "stub"
    GEOIP_DATABASE_PATH: str | None = None  # MaxMind GeoLite2
    GEOIP_API_KEY: SecretStr | None = None  # Cloud providers
    GEOIP_CACHE_TTL: int = 86400  # Cache 24 hours
    GEOIP_TIMEOUT: float = 2.0  # API timeout

    # ======================================================================
    # 12. ZABBIX MONITORING INTEGRATION
    # ======================================================================

    # [MONITORING] Zabbix API Configuration
    ZABBIX_URL: str | None = None  # http://zabbix-web:8080/api_jsonrpc.php
    ZABBIX_USER: str = "Admin"
    ZABBIX_PASSWORD: SecretStr = SecretStr("")
    ZABBIX_TIMEOUT: int = 30  # API request timeout in seconds

    # [SYNC] Auto-sync NAS devices to Zabbix hosts
    ZABBIX_AUTO_SYNC_ENABLED: bool = True
    ZABBIX_SYNC_INTERVAL_SECONDS: int = 300  # 5 minutes

    # [TEMPLATES] Default templates to apply to synced hosts
    ZABBIX_DEFAULT_TEMPLATE_IDS: list[str] = []  # e.g., ["10001", "10002"]
    ZABBIX_DEFAULT_HOST_GROUP_ID: str | None = None  # Default group for new hosts

    # ======================================================================
    # 12B. NAS TELEMETRY FRESHNESS THRESHOLDS
    # ======================================================================

    # [NAS ICMP] Stale threshold in seconds.
    # Must be >= Rust pinger write interval (default 300s) to prevent flapping.
    NAS_ICMP_STALE_AFTER_SECONDS: int = 360

    # [NAS FLOW] Stale threshold for flow telemetry channel.
    NAS_FLOW_STALE_AFTER_SECONDS: int = 300

    # [NAS RADIUS] Stale threshold for radius activity channel.
    NAS_RADIUS_STALE_AFTER_SECONDS: int = 600

    # [NAS RECONCILE] Cron expression for periodic session count reconcile.
    NAS_SESSION_RECONCILE_INTERVAL_CRON: str = "*/5 * * * *"

    # [WEBHOOK] Incoming webhook settings
    ZABBIX_WEBHOOK_SECRET: SecretStr | None = None  # Optional HMAC verification

    # [PERF] Connection settings
    ZABBIX_MAX_RETRIES: int = 3
    ZABBIX_RETRY_DELAY: float = 1.0  # seconds between retries

    # ======================================================================
    # 12B. (REMOVED) Grafana runs on separate server — not part of CNIAP
    # ======================================================================

    # ======================================================================
    # 12C. AWX/ANSIBLE TOWER INTEGRATION (Network Automation)
    # ======================================================================

    # [AUTOMATION] AWX REST API Configuration
    # AWX provides enterprise Ansible execution and orchestration
    AWX_URL: str = "http://awx:8052"  # AWX API endpoint
    AWX_TOKEN: SecretStr | None = None  # Bearer token (generate from AWX UI)

    # [WEBHOOK] Callback authentication
    AWX_CALLBACK_SECRET: SecretStr | None = None  # HMAC signature verification

    # [TIMEOUT] Connection settings
    AWX_TIMEOUT: int = 30  # API request timeout in seconds
    AWX_MAX_RETRIES: int = 3  # Retry attempts for failed requests

    # [TEMPLATES] Predefined job template IDs (configure after AWX setup)
    AWX_TEMPLATE_BACKUP: int = 1  # Config backup template
    AWX_TEMPLATE_UPGRADE: int = 2  # Firmware upgrade template
    AWX_TEMPLATE_COMPLIANCE: int = 3  # Compliance audit template
    AWX_TEMPLATE_DISASTER_RECOVERY: int = 4  # DR playbook template

    # ======================================================================
    # 13. PRIVACY & PII RETENTION (GDPR/UU PDP Compliance)
    # ======================================================================

    # [PRIVACY] Data Retention Settings
    # Determines how long PII (IP, MAC, Username) is kept before anonymization
    PII_RETENTION_ENABLED: bool = True
    PII_RETENTION_DAYS: int = 90  # Default 90 days (recommended for compliance)

    # [PRIVACY] Action after retention period expires
    # True = Anonymize (hash IPs, remove MACs), False = Delete records
    PII_ANONYMIZE_AFTER_RETENTION: bool = True

    # [WARNING] Retention > 365 days may conflict with GDPR/UU PDP guidelines
    # unless there's a documented legitimate purpose
    PII_RETENTION_WARNING_THRESHOLD_DAYS: int = 365

    # ======================================================================
    # 14. SECURITY HARDENING (OWASP Top 10 / ASVS Level 2)
    # ======================================================================

    # [OWASP A07] Account Lockout (Brute Force Protection)
    ACCOUNT_LOCKOUT_ENABLED: bool = True
    ACCOUNT_LOCKOUT_THRESHOLD: int = 5  # Failed attempts before lockout
    ACCOUNT_LOCKOUT_DURATION_MINUTES: int = 30  # Lockout duration
    ACCOUNT_LOCKOUT_RESET_ON_SUCCESS: bool = True  # Reset counter on success

    # [OWASP A07] Additional Password Policy Settings (extends Section 10)
    PASSWORD_MAX_LENGTH: int = 128  # Prevent DoS via bcrypt
    PASSWORD_SPECIAL_CHARS: str = "!@#$%^&*()_+-=[]{}|;:,.<>?"

    # [ZERO-TRUST] Request ID Correlation
    REQUEST_ID_HEADER: str = "X-Request-ID"  # Header name for correlation
    REQUEST_ID_INCLUDE_IN_RESPONSE: bool = True  # Echo back to client

    # NOTE: GZIP settings defined above in HTTP Security section (lines 417-418)

    # [ZERO-TRUST] Secret Key Rotation Support
    SECRET_KEY_PREVIOUS: SecretStr | None = None  # Old key for rotation

    # ======================================================================
    # 15. RADIUS SECURITY ALERTING
    # ======================================================================

    # [SECURITY] RADIUS brute force detection and alerting
    RADIUS_ALERT_ENABLED: bool = True
    RADIUS_ALERT_THRESHOLD: int = 10  # Failed auths before alert
    RADIUS_ALERT_WINDOW_MINUTES: int = 5  # Time window for counting
    RADIUS_ALERT_COOLDOWN_MINUTES: int = 15  # Cooldown between alerts
    RADIUS_ALERT_WEBHOOK_URL: str | None = None  # Optional webhook endpoint

    # Scheduler config
    ENABLE_SCHEDULER: bool = True
    # ======================================================================
    # 15B. NAS OUTAGE DETECTION & AUDIT (Phase 1)
    # ======================================================================

    # [FEATURE FLAG] Master switch for NAS Outage Audit feature.
    # When enabled, the background task polls Redis canonical channels for
    # all monitored NAS devices, detects state transitions, and manages
    # outage incidents with cause estimation and SLA calculation.
    NAS_OUTAGE_AUDIT_ENABLED: bool = False

    # [INTERVAL] Polling interval for Redis canonical channel detection.
    # Controls how often the background task checks for state transitions.
    # Minimum: 30 seconds. Lower values increase DB/Redis load.
    NAS_OUTAGE_POLL_INTERVAL_SECONDS: int = 60

    # NOTE: is_dev and is_prod properties defined above at lines 127-134

    # ======================================================================
    # 16. AI/ML ENGINE INTEGRATION (Rust Engine)
    # ======================================================================

    # [INTEGRATION] Rust & Go Engine API Endpoint
    # Used for offloading heavy ML computation (Holt-Winters, Forecasting)
    # and low-level networking (Go)
    GO_ENGINE_URL: str = "http://go_engine:8091"
    GO_ENGINE_XDP_ENABLED: bool = True  # Toggle for automated XDP blocking
    RUST_ENGINE_URL: str = "http://rust_engine:8090"

    # [ML TRAINING] Deep Learning Pipeline Configuration
    # Schedule: Nightly 00:00-04:00 UTC (configurable)
    ML_TRAINING_ENABLED: bool = True  # Master switch for ML training
    ML_TRAINING_CRON: str = "0 0 * * *"  # Schedule: midnight UTC daily
    ML_TRAINING_MAX_HOURS: int = 4  # Max training duration (hours)
    ML_TRAINING_MIN_RAM_MB: int = 1024  # Min free RAM to start (MB)
    ML_TRAINING_MAX_CPU_PERCENT: float = 70.0  # Max CPU usage during training
    ML_MODEL_DIR: str = "/app/models"  # Model storage directory
    ML_MODEL_RETENTION_DAYS: int = 30  # Keep old model files for N days

    # [LSTM/GRU] Neural Network Hyperparameters
    ML_LSTM_HIDDEN_SIZE: int = 64  # LSTM hidden dimension (32-128)
    ML_LSTM_NUM_LAYERS: int = 2  # LSTM depth (1-3)
    ML_LSTM_DROPOUT: float = 0.2  # Dropout rate (0.1-0.5)
    ML_LSTM_LEARNING_RATE: float = 0.001  # Adam LR
    ML_LSTM_BATCH_SIZE: int = 32  # Training batch size
    ML_LSTM_EPOCHS: int = 50  # Max epochs per training (early stopping)
    ML_LSTM_SEQUENCE_LENGTH: int = 30  # Input sequence length (days)
    ML_LSTM_PATIENCE: int = 10  # Early stopping patience

    # [ISOLATION FOREST] Persistent Anomaly Detection
    ML_IF_N_ESTIMATORS: int = 200  # Trees (100-500)
    ML_IF_CONTAMINATION: float = 0.05  # Expected anomaly ratio
    ML_IF_RETRAIN_DAYS: int = 7  # Retrain every N days

    # ======================================================================
    # 16B. ANOMALY DETECTION THRESHOLDS (Req 8.4)
    # Mirrors the Rust engine ANOMALY_* env vars used by AnomalyThresholds::from_env().
    # These settings are exposed here so the Python AI_Pipeline can read and
    # display or forward the same configured values without hard-coding them.
    # ======================================================================

    # [SCAN] Port-scan detection calibration (Req 1, 2, 3)
    ANOMALY_SCAN_FLOW_THRESHOLD: int = 10000  # Flows/window before ScanPattern fires
    ANOMALY_SCAN_WINDOW_SECS: int = 300  # Scan-count accumulation window (seconds)
    ANOMALY_SCAN_COOLDOWN_SECS: int = 600  # Per-source cooldown after trigger (seconds)
    ANOMALY_SCAN_SAFE_PORTS: str = (
        "80,443,53,8000,8080,8443"  # Comma-separated safe ports
    )

    # [NOISE FLOORS] Rate-burst and seasonal minimum sizes (Req 4, 5)
    ANOMALY_RATE_BURST_MIN_BYTES: int = 10000000  # 10 MB minimum for RateBurstAnomaly
    ANOMALY_SEASONAL_MIN_BYTES: int = 5000000  # 5 MB minimum for SeasonalAnomaly

    # [STATISTICAL] Z-score and seasonal deviation thresholds (Req 8.2)
    ANOMALY_ZSCORE_THRESHOLD: float = 3.0  # Z-score threshold for adaptive EWMA
    ANOMALY_SEASONAL_DEVIATION_THRESHOLD: float = (
        3.0  # Holt-Winters deviation threshold
    )

    # [TRACKER] Memory pruning configuration (Req 6)
    ANOMALY_TRACKER_TTL_SECS: int = 3600  # TTL for stale tracker entries (seconds)
    ANOMALY_TRACKER_MAX_ENTRIES: int = 50000  # LRU cap per tracker map

    # [PRUNING] Amortized sweep cadence (Req 6.2)
    ANOMALY_PRUNE_INTERVAL_FLOWS: int = 10000  # Flows between pruning sweeps

    # [SEVERITY] Magnitude-scaled severity mapping parameters (Req 9)
    ANOMALY_SEVERITY_SCALE_BASE: float = 1.0  # Ratio mapping to severity level 1
    ANOMALY_SEVERITY_SCALE_STEP: float = 2.0  # Multiplier per severity step

    # [DEDUP] Deduplication window (Req 10)
    ANOMALY_DEDUP_WINDOW_SECS: int = 300  # Fingerprint dedup window (seconds)

    # ======================================================================
    # 17. PAYMENT GATEWAY INTEGRATION (Billing Module)
    # ======================================================================

    # [MIDTRANS] Indonesian Payment Gateway
    # Get keys from: https://dashboard.midtrans.com/
    MIDTRANS_SERVER_KEY: str | None = None  # Secret key (server-to-server)
    MIDTRANS_CLIENT_KEY: str | None = None  # Public key (frontend)
    MIDTRANS_MERCHANT_ID: str | None = None  # Merchant ID
    MIDTRANS_IS_PRODUCTION: bool = False  # True for live transactions

    # [XENDIT] Indonesia/SEA Payment Gateway
    # Get keys from: https://dashboard.xendit.co/
    XENDIT_API_KEY: str | None = None  # Secret API key
    XENDIT_WEBHOOK_TOKEN: str | None = None  # Callback verification token
    XENDIT_IS_PRODUCTION: bool = False  # True for live transactions

    # [PAYMENT] General payment settings
    PAYMENT_DEFAULT_CURRENCY: str = "IDR"
    PAYMENT_DEFAULT_EXPIRY_HOURS: int = 24  # Transaction expiry
    PAYMENT_CALLBACK_URL: str | None = None  # Webhook callback base URL

    # ======================================================================
    # 17B. PKI / CERTIFICATE SYNC SETTINGS (Zero-Trust edge sync)
    # ======================================================================
    PKI_PUBLISHER_TOKEN: SecretStr = SecretStr("")
    PKI_ROUTER_TOKENS: SecretStr = SecretStr("")
    PKI_PUBLISHER_ALLOWED_IPS: str = (
        "127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,20.10.10.0/23"
    )
    PKI_ROUTER_ALLOWED_IPS: str = (
        "127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,20.10.10.0/23"
    )
    PKI_KEY_PASSPHRASE: SecretStr = SecretStr("")
    PKI_DATA_DIR: str = "/app/data/pki"

    # ======================================================================
    # 18. LDAP/ACTIVE DIRECTORY INTEGRATION (Academic Sync)
    # ======================================================================

    # [LDAP] Server Configuration
    LDAP_SERVER_URL: str | None = None  # ldap://ad.example.com or ldaps://...
    LDAP_BIND_DN: str | None = None  # cn=service,dc=example,dc=com
    LDAP_BIND_PASSWORD: SecretStr | None = None
    LDAP_BASE_DN: str = "dc=example,dc=com"

    # [LDAP] SSL/TLS Settings
    LDAP_USE_SSL: bool = True
    LDAP_USE_STARTTLS: bool = False
    LDAP_CA_CERT_FILE: str | None = None
    LDAP_VALIDATE_CERT: bool = True

    # ======================================================================
    # 19. OPENTELEMETRY DISTRIBUTED TRACING
    # ======================================================================

    # [OBSERVABILITY] OpenTelemetry Configuration
    OTEL_ENABLED: bool = False  # Enable distributed tracing
    OTEL_EXPORTER_OTLP_ENDPOINT: str = "http://jaeger:4317"  # Jaeger/Tempo endpoint
    OTEL_EXPORTER_OTLP_INSECURE: bool = True  # Use insecure gRPC (dev only)

    # [METADATA] Service identification
    VERSION: str = "2.2.1"  # Application version
    DEPLOYMENT_REGION: str | None = None  # e.g., "asia-southeast1"

    # [SAMPLING] Trace sampling rate (0.0 to 1.0)
    OTEL_TRACES_SAMPLER: Literal[
        "always_on",
        "always_off",
        "traceidratio",
        "parentbased_always_on",
    ] = "traceidratio"
    OTEL_TRACES_SAMPLER_ARG: float = (
        0.1  # Sample 10% of traces (reduce in high-traffic prod)
    )

    # [PERFORMANCE] Batch span processor settings
    OTEL_BSP_MAX_QUEUE_SIZE: int = 2048  # Max spans in queue
    OTEL_BSP_MAX_EXPORT_BATCH_SIZE: int = 512  # Max spans per export
    OTEL_BSP_EXPORT_TIMEOUT: int = 30000  # Export timeout (ms)

    # [INTEGRATION] Prometheus metrics endpoint
    PROMETHEUS_MULTIPROC_DIR: str | None = None  # For Gunicorn multiprocess
    METRICS_ENABLED: bool = True  # Expose /metrics endpoint

    # [LDAP] Search Configuration
    LDAP_USER_SEARCH_BASE: str | None = None  # ou=Users,dc=example,dc=com
    LDAP_GROUP_SEARCH_BASE: str | None = None  # ou=Groups,dc=example,dc=com
    LDAP_USER_FILTER: str = "(objectClass=person)"
    LDAP_GROUP_FILTER: str = "(objectClass=group)"

    # [LDAP] Sync Settings
    LDAP_SYNC_ENABLED: bool = False
    LDAP_SYNC_INTERVAL_MINUTES: int = 60  # Sync every hour
    LDAP_SYNC_CREATE_RADIUS_USER: bool = True  # Auto-create RADIUS users

    # ------------------------------------------------------------------
    # VALIDATORS (Logic Guardrails)
    # ------------------------------------------------------------------

    # ======================================================================
    # VALIDATORS (Security Guardrails)
    # ======================================================================

    # [OWASP] CORS origins validator
    @field_validator(
        "BACKEND_CORS_ORIGINS",
        "REDIS_SENTINELS",
        "ALLOWED_LOCAL_NETWORKS",
        mode="before",
    )
    @classmethod
    def assemble_list_strings(
        cls: type[Settings],
        v: str | list[str],
    ) -> list[str] | str:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        if isinstance(v, list | str):
            return v
        raise ValueError(v)

    # [SECURITY] Password policy validator
    @field_validator("PASSWORD_MIN_LENGTH")
    @classmethod
    def validate_password_min_length(cls: type[Settings], v: int) -> int:
        if v < 8:
            msg = "PASSWORD_MIN_LENGTH must be at least 8 characters"
            raise ValueError(msg)
        return v

    # [ZERO-TRUST] IP ranges validator (CIDR notation)
    @field_validator("ALLOWED_IP_RANGES", "BLOCKED_IP_RANGES")
    @classmethod
    def validate_ip_ranges(cls: type[Settings], v: list[str]) -> list[str]:
        import ipaddress

        for cidr in v:
            try:
                ipaddress.ip_network(cidr)
            except ValueError as exc:
                msg = f"Invalid CIDR notation: {cidr}"
                raise ValueError(msg) from exc
        return v

    # !! CRITICAL: FreeRADIUS secret length enforcement (MVP security)
    @field_validator("RADIUS_SECRET")
    @classmethod
    def validate_radius_secret(cls: type[Settings], v: SecretStr) -> SecretStr:
        secret_val = v.get_secret_value()
        if len(secret_val) < 16:
            msg = (
                "RADIUS_SECRET too short! Minimum 16 characters required. "
                "Use 'openssl rand -hex 16' to generate strong secret."
            )
            raise ValueError(msg)
        return v

    # !! CRITICAL: Production security validator - ZERO errors/warnings allowed
    @model_validator(mode="after")
    def validate_production_security(self: Settings) -> Settings:
        """[ASVS] Production Safety Checks - Comprehensive validation."""
        if self.ENVIRONMENT == "production":
            # 1. [SECURITY] Debug mode validation
            if self.DEBUG:
                msg = "DEBUG mode MUST be False in production!"
                raise ValueError(msg)

            # 2. [SECURITY] Secret key strength (ASVS V2.2.1)
            secret_val = self.SECRET_KEY.get_secret_value()
            if len(secret_val) < 32:
                msg = (
                    "SECRET_KEY too short for production! Minimum 32 characters. "
                    "Use 'openssl rand -hex 32' to generate."
                )
                raise ValueError(msg)

            # 3. [ZERO-TRUST] Database SSL enforcement
            if self.POSTGRES_SSL_MODE == "disable":
                msg = "Database SSL cannot be disabled in production!"
                raise ValueError(msg)

            # 4. [OWASP] SSL/TLS redirect validation
            if not self.effective_ssl_redirect:
                msg = (
                    "SECURE_SSL_REDIRECT must be True in production "
                    "or globally enabled via SSL_ENABLED!"
                )
                raise ValueError(msg)

            # 5. [OWASP] Rate limiting validation
            if not self.RATE_LIMIT_ENABLED:
                msg = "Rate limiting MUST be enabled in production!"
                raise ValueError(msg)

            # 6. [AUDIT] Audit logging enforcement
            if not self.AUDIT_LOG_ENABLED:
                msg = "Audit logging MUST be enabled in production!"
                raise ValueError(msg)

            # 7. [ZERO-TRUST] Generic CORS Check
            if "*" in self.BACKEND_CORS_ORIGINS:
                msg = "Wildcard '*' origin in CORS is forbidden in production!"
                raise ValueError(msg)
            if not self.BACKEND_CORS_ORIGINS:
                msg = "BACKEND_CORS_ORIGINS must not be empty in production!"
                raise ValueError(msg)

            # 8. [SECURITY] RabbitMQ credential enforcement
            if self.RABBITMQ_USER == "guest":
                msg = (
                    "Default RabbitMQ 'guest' user MUST NOT be used in production! "
                    "Set RABBITMQ_USER to a dedicated service account."
                )
                raise ValueError(msg)
            if not self.RABBITMQ_PASS.get_secret_value():
                msg = (
                    "RABBITMQ_PASS cannot be empty in production! "
                    "Set a strong password for the RabbitMQ broker."
                )
                raise ValueError(msg)

        return self

    # ------------------------------------------------------------------
    # MODEL CONFIG
    # ------------------------------------------------------------------
    # [2026-06-03] Codex
    # CHANGE  : Add custom source support for `<FIELD>_FILE` secret indirection.
    # REASON  : Pydantic `secrets_dir` reads files by field name, but the Docker
    #           secret-file pattern in this repo uses explicit env pointers.
    # IMPACT  : Backend settings boot path; file-backed secrets now override literal envs.
    # REF     : CNIAP-RECOVERY-PLAN, ZERO-TRUST-HARDENING
    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        return (
            init_settings,
            FileAwareEnvSettingsSource(settings_cls),
            dotenv_settings,
            file_secret_settings,
        )

    model_config = SettingsConfigDict(
        env_file=str(ENV_PATH),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


# Inisialisasi Settings (Fail Fast)
# Note: Settings values are loaded from environment file, not passed as arguments
settings = Settings()  # type: ignore[call-arg]
