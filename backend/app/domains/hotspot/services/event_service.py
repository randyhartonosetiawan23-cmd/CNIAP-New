import csv
import io
from typing import TYPE_CHECKING

from sqlalchemy import select
from structlog import get_logger

from app.domains.hotspot.models.hotspot_models import (
    EventGuest,
    HotspotVoucher,
    WifiEvent,
)
from app.domains.hotspot.services.voucher_service import voucher_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.event")


class EventService:
    async def import_guests_from_csv(
        self,
        session: AsyncSession,
        event_id: int,
        csv_content: str,
    ) -> dict[str, int]:
        """
        Import guests from CSV string.
        Format: Name, Email, Phone (Optional)
        """
        event = await session.get(WifiEvent, event_id)
        if not event:
            msg = "Event not found"
            raise ValueError(msg)

        reader = csv.reader(io.StringIO(csv_content))
        # Skip header if likely
        # rows = list(reader)
        # if rows and "email" in rows[0][1].lower():
        #     rows = rows[1:]

        count = 0
        skipped = 0

        for row in reader:
            if len(row) < 2:
                continue

            name = row[0].strip()
            email = row[1].strip()
            phone = row[2].strip() if len(row) > 2 else None

            # Check duplicate
            stmt = select(EventGuest).where(
                EventGuest.event_id == event_id,
                EventGuest.email == email,
            )
            existing = (await session.execute(stmt)).scalars().first()

            if existing:
                skipped += 1
                continue

            guest = EventGuest(event_id=event_id, name=name, email=email, phone=phone)
            session.add(guest)
            count += 1

        await session.commit()
        return {"imported": count, "skipped": skipped}

    async def generate_vouchers_for_guests(
        self,
        session: AsyncSession,
        event_id: int,
        template_id: int,
    ) -> int:
        """
        Generate vouchers for all guests in event who don't have one.
        """
        stmt = select(EventGuest).where(
            EventGuest.event_id == event_id,
            EventGuest.voucher is None,  # type: ignore
        )
        guests = (await session.execute(stmt)).scalars().all()

        if not guests:
            return 0

        # Generate batch
        # We need to assign specific codes to guests.
        # VoucherService.generate_vouchers creates records but doesn't link to guests.
        # We can reuse the logic OR modify generate_vouchers.
        # Let's create a specialized method here since we need link.

        # Or generate X vouchers via service, then assign.
        batch_id = await voucher_service.generate_vouchers(
            session,
            template_id,
            len(guests),
        )

        # Fetch newly created vouchers
        stmt_v = select(HotspotVoucher).where(HotspotVoucher.batch_id == batch_id)
        vouchers = (await session.execute(stmt_v)).scalars().all()

        # Associate
        for guest, voucher in zip(guests, vouchers, strict=False):
            # Update One-to-One
            voucher.guest_id = guest.id
            session.add(voucher)

        await session.commit()
        return len(guests)


event_service = EventService()
