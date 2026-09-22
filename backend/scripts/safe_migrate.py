"""
[2026-05-05] AI-ASSISTANT
CHANGE  : Complete rewrite for clean-init stability and lint compliance.
REASON  : Previous version OOM-killed (exit 137) when running alembic upgrade
          head on fresh DBs. DB init scripts (01-radius-schema.sql) pre-create
          RADIUS tables, so the script always hit the hybrid path and then tried
          to run all historical migrations in-process causing OOM.
IMPACT  : Database initialization, server migration, FreeRADIUS integration.
REF     : none
"""
# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Harden enum bootstrap and Alembic subprocess execution.
# REASON      : Dynamic DDL triggers Ruff S608, while PATH-sensitive and
#               unchecked subprocess calls weaken deterministic startup safety.
# RISK        : Migration bootstrap can fail or leave schema initialization incomplete.
# MITIGATION  : Use SQLAlchemy PostgreSQL ENUM DDL with checkfirst, explicit
#               interpreter invocation, bounded subprocesses, and return-code inspection.
# TESTING     : Migration helper regression tests; no shared DB migration executed.
# APPROVAL    : Pending repository review.
# REF         : SAFE-MIGRATE-LINT-AND-DDL-2026-09-04
# ============================================================

# [SECURITY - DATA INTEGRITY] Safe Database Migration Script.
#
# Handles three database states on startup:
#   1. FRESH (no tables)  → create ENUMs + SQLModel.create_all + stamp head
#   2. HYBRID (tables exist, no alembic_version)
#              → create ENUMs + create_all (idempotent) + stamp head
#   3. TRACKED (alembic_version exists) → alembic upgrade head (incremental)
#
# IMPORTANT: DB init scripts (init-db/*.sql) run BEFORE this script and
# pre-create RADIUS tables (radacct, radpostauth, nas...). Handled gracefully.

from __future__ import annotations

import asyncio
import logging
import os
import subprocess
import sys
from typing import Any

# [PATCH] Python 3.14 Compatibility — must be before any app imports
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
try:
    import app.patch_314
except ImportError:
    pass

import app.models  # noqa: F401  # Register all models with SQLModel.metadata
from app.core.models.base import Base
from app.db.session import engine, session_scope
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import ENUM as PostgreSQLEnum
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlmodel import SQLModel

# ─────────────────────────── Logging ────────────────────────────────────────

logging.basicConfig(level=logging.INFO, format="[safe_migrate] %(message)s")
logger = logging.getLogger("safe_migrate")

# ─────────────────────────── Constants ──────────────────────────────────────

# [REASON] Baseline Alembic revision representing the initial clean state.
BASELINE_REVISION = "9788a6160bec"

# [REASON] PostgreSQL ENUM types required by SQLModel models.
# Must be created in a committed transaction BEFORE create_all — SQLModel does
# not auto-emit CREATE TYPE for PG ENUMs, causing 'invalid input value for enum'.
REQUIRED_ENUMS: list[tuple[str, tuple[str, ...]]] = [
    (
        "rollbackstatus",
        ("pending", "in_progress", "success", "failed", "cancelled"),
    ),
    ("alertseverity", ("critical", "high", "medium", "warning", "info")),
    ("alertstatus", ("active", "acknowledged", "resolved")),
    ("alertsource", ("zabbix", "internal", "radius", "snmp")),
    ("periodtype", ("hour", "day", "week", "month", "year")),
    (
        "anomalyseverity",
        ("unknown", "info", "low", "medium", "high", "critical"),
    ),
]

# ─────────────────────────── Helpers ────────────────────────────────────────


async def wait_for_db(retries: int = 30, delay: int = 2) -> bool:
    """Wait for the database to become available before attempting migrations."""
    for attempt in range(1, retries + 1):
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            logger.info("✅ Database is ready.")
            return True
        except (OperationalError, ProgrammingError, OSError) as exc:
            logger.warning(
                "⚠️  DB not ready (attempt %d/%d): %s. Retrying in %ds…",
                attempt,
                retries,
                exc,
                delay,
            )
            await asyncio.sleep(delay)

    logger.error("❌ Database connection failed after %d attempts.", retries)
    return False


async def ensure_extensions() -> None:
    """[CRITICAL] Create required PostgreSQL extensions idempotently."""
    try:
        async with engine.begin() as conn:
            await conn.execute(
                text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"),
            )
            # [2026-06-02] Codex
            # CHANGE  : Enable pg_stat_statements during bootstrap for live query profiling in DEV.
            # REASON  : Best-practice stabilization needs query-level evidence for the remaining write-path bottlenecks.
            # IMPACT  : Postgres observability for device_status, radacct, traffic_dns_logs, and SNMP catalog reads.
            # REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
            await conn.execute(
                text("CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"),
            )
        logger.info("✅ Extensions verified (timescaledb, pg_stat_statements).")
    except Exception as exc:
        logger.warning(
            "⚠️  Could not create extensions (may need superuser): %s",
            exc,
        )


async def ensure_enums() -> None:
    """[CRITICAL] Create custom PostgreSQL ENUM types idempotently.

    REASON: SQLModel's create_all does not emit CREATE TYPE for PostgreSQL ENUMs.
    They must exist in a committed transaction BEFORE create_all, or table
    creation fails with 'invalid input value for enum <name>'.
    """
    logger.info("🛠️  Ensuring custom ENUM types…")
    async with engine.connect() as conn:
        for enum_name, enum_values in REQUIRED_ENUMS:
            await conn.run_sync(_create_enum_type, enum_name, enum_values)
        await conn.commit()
    logger.info("✅ ENUM types verified.")


def _create_enum_type(
    sync_connection: Any,
    enum_name: str,
    enum_values: tuple[str, ...],
) -> None:
    """Create one PostgreSQL ENUM through SQLAlchemy's trusted DDL API."""
    enum_type = PostgreSQLEnum(*enum_values, name=enum_name)
    enum_type.create(sync_connection, checkfirst=True)


async def sync_metadata() -> None:
    """Merge Base metadata into SQLModel.metadata for complete create_all."""
    for table in Base.metadata.sorted_tables:
        if table.name not in SQLModel.metadata.tables:
            SQLModel.metadata._add_table(
                table.name,
                table.schema,
                table,
            )


async def create_all_tables() -> None:
    """[CRITICAL] Create all SQLModel/Base tables idempotently.

    REASON: SQLModel.metadata.create_all issues CREATE TABLE IF NOT EXISTS.
    Safe to run even if RADIUS init-SQL tables already exist (radacct etc.).
    """
    await sync_metadata()
    count = len(SQLModel.metadata.tables)
    logger.info("🏗️  Running create_all for %d registered tables…", count)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
    logger.info("✅ Schema creation complete.")


def stamp_alembic(revision: str = "head") -> None:
    """Stamp the Alembic version table without running migrations."""
    logger.info("📝 Stamping Alembic as '%s'…", revision)
    if revision != "head":
        raise ValueError("Only the 'head' revision may be stamped during startup")
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "stamp", "head"],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    if result.stdout:
        logger.info("📋 alembic stamp stdout: %s", result.stdout.strip())
    if result.stderr:
        logger.info("📋 alembic stamp stderr: %s", result.stderr.strip())
    if result.returncode != 0:
        logger.error("❌ alembic stamp failed (code %d)", result.returncode)
        raise RuntimeError(f"alembic stamp {revision} failed")
    logger.info("✅ Stamped as '%s'.", revision)


def run_alembic_upgrade() -> None:
    """Run 'alembic upgrade head' for incremental migrations only.

    REASON: Only used when alembic_version already exists (TRACKED state).
    NOT used for fresh/hybrid DB because running all historical migrations
    in-process can OOM-kill the container (exit 137).
    """
    logger.info("🚀 Running 'alembic upgrade head'…")
    try:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        if result.stdout:
            logger.info("📋 alembic stdout: %s", result.stdout.strip())
        if result.stderr:
            logger.info("📋 alembic stderr: %s", result.stderr.strip())

        if result.returncode == 0:
            logger.info("✅ Alembic upgrade completed.")
        else:
            raise RuntimeError(
                f"alembic upgrade returned code {result.returncode}; startup is blocked",
            )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(
            "alembic upgrade timed out after 60s; startup is blocked",
        ) from exc
    except Exception as exc:
        raise RuntimeError("alembic upgrade failed; startup is blocked") from exc


async def _table_exists(conn: Any, table_name: str) -> bool:
    """Return True if *table_name* exists in the public schema."""
    res = await conn.execute(
        text(
            "SELECT count(*) FROM pg_class c"
            " JOIN pg_namespace n ON n.oid = c.relnamespace"
            " WHERE c.relname = :t AND n.nspname = 'public'",
        ),
        {"t": table_name},
    )
    return bool(res.scalar())


async def _is_hypertable(conn: Any, table_name: str) -> bool:
    """Return True if *table_name* is already a TimescaleDB hypertable."""
    res = await conn.execute(
        text(
            "SELECT count(*) FROM timescaledb_information.hypertables"
            " WHERE hypertable_name = :t",
        ),
        {"t": table_name},
    )
    return bool(res.scalar())


async def _has_inherited_children(conn: Any, table_name: str) -> bool:
    """Return True when *table_name* owns legacy inheritance partitions."""
    res = await conn.execute(
        text(
            "SELECT EXISTS ("
            " SELECT 1 FROM pg_inherits i"
            " JOIN pg_class c ON c.oid = i.inhparent"
            " JOIN pg_namespace n ON n.oid = c.relnamespace"
            " WHERE c.relname = :t AND n.nspname = 'public'"
            ")",
        ),
        {"t": table_name},
    )
    return bool(res.scalar())


# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Make Alembic startup reconciliation log-safe and fail-closed.
# REASON      : Structured application logs were misread as migration heads, causing metadata deletion.
# RISK        : A bad revision state can block startup, but must never silently alter migration history.
# MITIGATION  : Parse explicit head lines only, require one active head, and block unsafe upgrades.
# TESTING     : test_safe_migrate.py covers log filtering and manual reconciliation failure.
# APPROVAL    : Randy Hartono Setiawan
# REF         : SAFE-MIGRATE-ALEMBIC-HEAD-PARSER-2026-09-18
# ============================================================
def _parse_alembic_heads(stdout: str) -> list[str]:
    """Extract revision lines while ignoring application logs on stdout."""
    heads: list[str] = []
    for line in stdout.splitlines():
        parts = line.split()
        if len(parts) == 2 and parts[1] == "(head)":
            heads.append(parts[0])
    return heads


async def _repair_alembic_version() -> None:
    """Fail closed when Alembic metadata needs manual reconciliation."""
    async with engine.connect() as conn:
        rows = await conn.execute(
            text("SELECT version_num FROM alembic_version ORDER BY version_num"),
        )
        versions = [r[0] for r in rows.fetchall()]
    if len(versions) <= 1:
        return
    logger.warning(
        "⚠️  alembic_version has %d rows — checking for stale entries…",
        len(versions),
    )
    try:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", "heads"],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        heads = _parse_alembic_heads(result.stdout)
        logger.info("📋 Alembic heads: %s", heads)
    except Exception as exc:
        raise RuntimeError("unable to inspect Alembic heads") from exc

    if len(heads) != 1 or heads[0] not in versions:
        raise RuntimeError(
            "manual reconciliation required for alembic_version: "
            f"versions={versions}, heads={heads}",
        )

    stale = [v for v in versions if v != heads[0]]
    if stale:
        raise RuntimeError(
            "manual reconciliation required for stale alembic_version entries: "
            f"{stale}",
        )


async def ensure_hypertables() -> None:
    """[CRITICAL] Convert RADIUS accounting tables to TimescaleDB hypertables.

    REASON: TimescaleDB continuous aggregates (used in later migrations) require
    the source table to be a hypertable. Both radacct and radpostauth existence
    is verified before conversion to avoid ProgrammingError on a fresh DB.
    """
    logger.info("🔧 Checking TimescaleDB hypertables for RADIUS accounting…")

    try:
        async with engine.begin() as conn:
            # ── radacct ──────────────────────────────────────────────────────────
            if not await _table_exists(conn, "radacct"):
                logger.warning(
                    "⚠️  'radacct' not yet created — skipping hypertable conversion.",
                )
            elif not await _is_hypertable(conn, "radacct"):
                logger.info("🚀 Converting 'radacct' to hypertable…")
                # TimescaleDB requires partition column in PK + all UNIQUE indexes.
                await conn.execute(
                    text(
                        "ALTER TABLE radacct"
                        " DROP CONSTRAINT IF EXISTS radacct_pkey CASCADE;",
                    ),
                )
                await conn.execute(
                    text(
                        "ALTER TABLE radacct"
                        " ADD PRIMARY KEY (radacctid, acctstarttime);",
                    ),
                )
                await conn.execute(
                    text("DROP INDEX IF EXISTS ix_radacct_unique_session;"),
                )
                await conn.execute(
                    text(
                        "CREATE UNIQUE INDEX IF NOT EXISTS ix_radacct_unique_session"
                        " ON radacct (acctuniqueid, acctstarttime);",
                    ),
                )
                await conn.execute(
                    text(
                        "SELECT create_hypertable("
                        "  'radacct', 'acctstarttime', if_not_exists => TRUE, migrate_data => TRUE"
                        ");",
                    ),
                )
                logger.info("✅ 'radacct' is now a hypertable.")
            else:
                logger.info("✅ 'radacct' is already a hypertable.")

            # ── radpostauth ───────────────────────────────────────────────────────
            if not await _table_exists(conn, "radpostauth"):
                logger.warning(
                    "⚠️  'radpostauth' not yet created — skipping hypertable conversion.",
                )
            # ============================================================
            # CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
            # ============================================================
            # [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
            # CHANGE      : Skip hypertable conversion for legacy inheritance-partitioned radpostauth.
            # REASON      : PostgreSQL rejects create_hypertable() for an existing inheritance tree.
            # RISK        : The legacy table remains outside TimescaleDB optimization coverage.
            # MITIGATION  : Preserve the existing partition tree and avoid destructive DDL during boot.
            # TESTING     : Read-only catalog verification and backend startup smoke test.
            # APPROVAL    : Pending repository review.
            # REF         : NAS-STARTUP-HYPERTABLE-GUARD-2026-09-03
            # ============================================================
            elif await _has_inherited_children(conn, "radpostauth"):
                logger.info(
                    "✅ 'radpostauth' uses legacy inheritance partitions; skipping hypertable conversion.",
                )
            elif not await _is_hypertable(conn, "radpostauth"):
                logger.info("🚀 Converting 'radpostauth' to hypertable…")
                await conn.execute(
                    text(
                        "ALTER TABLE radpostauth"
                        " DROP CONSTRAINT IF EXISTS radpostauth_pkey CASCADE;",
                    ),
                )
                await conn.execute(
                    text("ALTER TABLE radpostauth ADD PRIMARY KEY (id, authdate);"),
                )
                await conn.execute(
                    text(
                        "SELECT create_hypertable("
                        "  'radpostauth', 'authdate', if_not_exists => TRUE, migrate_data => TRUE"
                        ");",
                    ),
                )
                logger.info("✅ 'radpostauth' is now a hypertable.")
            else:
                logger.info("✅ 'radpostauth' is already a hypertable.")

    # ─────────────────────────── Main ───────────────────────────────────────────

    except Exception as exc:
        logger.warning("Hypertable setup partially skipped: %s", exc)


async def main() -> None:
    """[MAIN] Idempotent migration flow — safe for clean init & server migration.

    State machine:
        TRACKED  → alembic upgrade head (incremental only, memory-safe)
        HYBRID   → ensure_enums + create_all (idempotent) + stamp head
        FRESH    → ensure_enums + create_all + stamp head
    """
    # ── 1. Wait for DB ────────────────────────────────────────────────────────
    if not await wait_for_db():
        sys.exit(1)

    # ── 2. Extensions (timescaledb) ───────────────────────────────────────────
    await ensure_extensions()

    # ── 3. Detect DB state ───────────────────────────────────────────────────
    async with engine.connect() as conn:
        alembic_row = await conn.execute(
            text("SELECT to_regclass('public.alembic_version')"),
        )
        alembic_tracked = bool(alembic_row.scalar())
        if alembic_tracked:
            version_count = await conn.execute(
                text("SELECT count(*) FROM public.alembic_version"),
            )
            alembic_tracked = bool(version_count.scalar())

        count_row = await conn.execute(
            text(
                "SELECT count(*) FROM information_schema.tables"
                " WHERE table_schema = 'public'",
            ),
        )
        table_count: int = count_row.scalar() or 0

    logger.info(
        "📊 DB state — alembic_tracked=%s, table_count=%d",
        alembic_tracked,
        table_count,
    )

    # A: create PG ENUM types in a committed transaction BEFORE create_all/upgrade
    # REASON: Must exist before table creation or incremental migrations that
    # add columns with these types.
    await ensure_enums()

    # ── 4. Branch by state ────────────────────────────────────────────────────
    if alembic_tracked:
        # TRACKED: only incremental upgrade — fast, memory-safe
        logger.info("✅ DB is Alembic-tracked. Running incremental upgrade…")
        await _repair_alembic_version()
        run_alembic_upgrade()

    else:
        # FRESH or HYBRID
        if table_count == 0:
            logger.info("✨ FRESH database — full schema init.")
        else:
            logger.info(
                "💾 HYBRID state: %d tables exist (likely RADIUS init SQL),"
                " no Alembic tracking. Creating remaining tables…",
                table_count,
            )

        # B: create_all — idempotent (IF NOT EXISTS), skips existing RADIUS tables
        await create_all_tables()

        # C: stamp head (avoids OOM from running full historical migration chain)
        stamp_alembic("head")
        logger.info("✅ Schema initialized and Alembic stamped as head.")

    # ── 5. Hypertables ────────────────────────────────────────────────────────
    await ensure_hypertables()

    # ── 6. TimescaleDB Optimizations
    try:
        from app.db.timescale import ensure_optimization

        logger.info("🔧 Enforcing TimescaleDB optimizations…")
        async with session_scope() as session:
            await ensure_optimization(session)
    except Exception as exc:
        logger.warning("⚠️  TimescaleDB optimization skipped: %s", exc)

    logger.info("✅ Database migration & optimization complete!")


if __name__ == "__main__":
    asyncio.run(main())
