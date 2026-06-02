import asyncio
import sys
from pathlib import Path

from app.core.database import engine
from sqlalchemy import text
from structlog import get_logger

# --- BOILERPLATE: SETUP PATH ---
# Agar bisa import 'app' saat script dijalankan langsung dari CLI
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.append(str(BASE_DIR))

logger = get_logger("scripts.setup_timescale")


async def init_hypertable():
    """
    Mengonversi tabel telemetri reguler menjadi TimescaleDB Hypertables
    dan mengaktifkan kompresi native.
    """
    logger.info("timescaledb.init_start", message="Mengkonfigurasi TimescaleDB...")

    async with engine.begin() as conn:
        # 1. Aktifkan Ekstensi
        logger.info("timescaledb.extension", status="checking")
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;"))
        # [2026-06-02] Codex
        # CHANGE  : Add pg_stat_statements during Timescale bootstrap for DEV query profiling.
        # REASON  : Remaining telemetry bottlenecks require statement-level evidence before more tuning.
        # IMPACT  : Backend maintenance script, Postgres observability, query diagnosis.
        # REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_stat_statements;"))

        # Definisi Tabel & Segmentasi Kompresi
        # Format: (Nama Tabel, Kolom Segmentasi Kompresi)
        targets = [
            ("telemetry_interfaces", "device_id,interface_name"),
            ("telemetry_resources", "device_id"),
            ("telemetry_wireless", "device_id,ssid,band"),
        ]

        for tbl, segment_by in targets:
            logger.info("timescaledb.processing", table=tbl)

            # --- A. Konversi ke Hypertable ---
            # chunk_time_interval='1 day' ideal untuk data telemetri detik/menit
            try:
                # SAFE: 'tbl' is bound as a parameter.
                # create_hypertable expects values (regclass, name), so binding works.
                stmt = text(
                    """
                    SELECT create_hypertable(
                        :tbl::regclass,
                        'time'::name,
                        chunk_time_interval => INTERVAL '1 day',
                        if_not_exists => TRUE
                    );
                    """
                )
                await conn.execute(stmt, {"tbl": tbl})
            except Exception as e:
                # Tangkap error jika tabel belum dibuat oleh Alembic
                logger.error("timescaledb.hypertable.error", table=tbl, error=str(e))
                raise e

            # Validate table and segment_by strictly to prevent SQL Injection
            if not all(c.isalnum() or c == "_" for c in tbl):
                raise ValueError(f"Invalid table name: {tbl}")
            if not all(c.isalnum() or c in "_," for c in segment_by):
                raise ValueError(f"Invalid segment_by: {segment_by}")

            # --- B. Aktifkan Kompresi (Idempotent) ---
            # ALTER TABLE akan error jika compression sudah on, jadi kita wrap try-except
            try:
                # SAFE: 'tbl' & 'segment_by' hardcoded. DDL ALTER TABLE cannot use params.
                # Construct string outside text() to improve readability and linter checks.
                # Since tbl comes from a hardcoded list, this is safe.
                # Use double quotes for identifiers for PostgreSQL safety
                sql = f"""
                    ALTER TABLE "{tbl}" SET (
                        timescaledb.compress,
                        timescaledb.compress_segmentby = '{segment_by}'
                    );
                """
                await conn.execute(
                    text(sql)
                )  # nosemgrep: python.sqlalchemy.security.audit.avoid-sqlalchemy-text.avoid-sqlalchemy-text
                logger.info("timescaledb.compression.enabled", table=tbl)
            except Exception as e:
                # Error code 42P16/XX000 biasanya muncul jika sudah compress.
                # Kita cek string error-nya untuk memastikan.
                error_msg = str(e).lower()
                if (
                    "already" in error_msg
                    or "compression is already enabled" in error_msg
                ):
                    logger.info("timescaledb.compression.exists", table=tbl)
                else:
                    logger.warning(
                        "timescaledb.compression.warning", table=tbl, error=str(e)
                    )
                    # Lanjut, jangan crash, mungkin policy belum ada

            # --- C. Tambahkan Policy Kompresi ---
            # Compress data yang lebih tua dari 7 hari
            try:
                # SAFE: 'tbl' is bound as a parameter.
                stmt = text(
                    """
                    SELECT add_compression_policy(
                        :tbl,
                        INTERVAL '7 days',
                        if_not_exists => TRUE
                    );
                    """
                )
                await conn.execute(stmt, {"tbl": tbl})
            except Exception as e:
                logger.error("timescaledb.policy.error", table=tbl, error=str(e))

    logger.info("timescaledb.init_complete", status="success")
    await engine.dispose()


if __name__ == "__main__":
    try:
        asyncio.run(init_hypertable())
    except KeyboardInterrupt:
        pass
    except Exception as e:
        logger.critical("timescaledb.init_failed", error=str(e))
        sys.exit(1)
