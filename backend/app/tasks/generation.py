"""
Bulk Data Generation Tasks.

Features:
- High-volume Voucher Generation using Feistel Cipher.
- Background processing for large batches.
"""

from __future__ import annotations

import time

# Fix import for session maker, assuming it's exposed or we use async_sessionmaker directly
from sqlalchemy.ext.asyncio import async_sessionmaker
from structlog import get_logger

from app.core.config import settings
from app.core.taskiq_broker import broker
from app.db.session import engine
from app.domains.billing.models.billing import Voucher
from app.utils.feistel import FeistelCipher

# Re-create session maker if not exported correctly from app.db.session
async_session_maker = async_sessionmaker(engine, expire_on_commit=False)

logger = get_logger("task.generation")


@broker.task
async def generate_bulk_vouchers(
    batch_id: str,
    quantity: int,
    plan_id: int,
    prefix: str = "V",
    created_by: str = "system",
) -> int:
    """
    Generate vouchers in bulk (High Volume) in the background.

    Uses Feistel Cipher to guarantee uniqueness without DB per-row lookup.

    Args:
        batch_id: Identifier for the generation batch.
        quantity: Number of vouchers to generate.
        plan_id: ID of the billing plan.
        prefix: Prefix for voucher codes.
        created_by: User who initiated the generation.

    Returns:
        int: Total number of vouchers inserted.
    """
    logger.info("generation.voucher.start", batch_id=batch_id, quantity=quantity)

    cipher = FeistelCipher(key=settings.SECRET_KEY.get_secret_value())

    # Batch insert optimization
    BATCH_SIZE = 1000
    vouchers_to_insert = []
    total_inserted = 0

    async with async_session_maker() as session:
        # Use timestamp or other unique seed
        # To ensure different batches don't produce overlapping sequences
        # (Ideally store 'last_sequence_id' in DB, but for PoC using random seed offset)
        seed_offset = int(time.time() * 1000) % 10000000

        for i in range(quantity):
            seq = seed_offset + i
            code = cipher.generate_code(seq, prefix=prefix)

            # Create Voucher Object
            voucher = Voucher(
                code=code,
                plan_id=plan_id,
                batch_id=batch_id,
                created_by=created_by,
                is_used=False,
            )
            vouchers_to_insert.append(voucher)

            # Flush every BATCH_SIZE
            if len(vouchers_to_insert) >= BATCH_SIZE:
                session.add_all(vouchers_to_insert)
                await session.commit()
                total_inserted += len(vouchers_to_insert)
                vouchers_to_insert = []
                logger.debug("generation.voucher.progress", inserted=total_inserted)

        # Insert remaining
        if vouchers_to_insert:
            session.add_all(vouchers_to_insert)
            await session.commit()
            total_inserted += len(vouchers_to_insert)

    logger.info("generation.voucher.finish", total=total_inserted, batch_id=batch_id)
    return total_inserted
