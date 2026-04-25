import base64
import io
import secrets
import uuid
from typing import TYPE_CHECKING, Any

import qrcode
from jinja2 import BaseLoader, Environment
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from sqlmodel import delete
from structlog import get_logger

from app.domains.hotspot.models.hotspot_models import (
    HotspotVoucher,
    VoucherStatus,
    VoucherTemplate,
    utcnow,
)
from app.domains.radius.models import RadAcct, RadCheck, RadReply, RadUserGroup
from app.domains.radius.services.radius_coa_service import radius_coa_service

if TYPE_CHECKING:
    from datetime import datetime

    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.voucher")

VOUCHER_TEMPLATE = """
<!DOCTYPE html>
<html>
<head>
    <style>
        @page { size: A4; margin: 10mm; }
        body { font-family: Helvetica, sans-serif; margin: 0; padding: 0; }
        .page {
            display: grid;
            grid-template-columns: 1fr 1fr;
            grid-template-rows: repeat(5, 1fr);
            gap: 10mm;
            height: 277mm; /* A4 height 297mm - 20mm margin */
            page-break-after: always;
        }
        .page:last-child { page-break-after: auto; }

        .card {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 15px;
            position: relative;
            /* Flex layout for card content */
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .info { flex: 1; }
        .qr-code { width: 35mm; height: 35mm; }

        h2 { margin: 0 0 5px 0; font-size: 18px; color: #0f172a; }
        .plan { font-size: 14px; color: #475569; margin-bottom: 5px; }
        .valid { font-size: 12px; color: #64748b; margin-bottom: 10px; }
        .code { font-family: 'Courier New', monospace; font-size: 20px; font-weight: bold; color: #0f172a; letter-spacing: 2px; }
    </style>
</head>
<body>
    {% for batch in batches %}
    <div class="page">
        {% for v in batch %}
        <div class="card">
            <div class="info">
                <h2>Wi-Fi Voucher</h2>
                <div class="plan">Plan: {{ v.template_name }}</div>
                <div class="valid">Valid: {{ v.duration }} Mins</div>
                <div class="code">{{ v.code }}</div>
            </div>
            <img class="qr-code" src="data:image/png;base64,{{ v.qr_base64 }}" />
        </div>
        {% endfor %}
    </div>
    {% endfor %}
</body>
</html>
"""


class VoucherService:
    def __init__(self) -> None:
        self.env = Environment(loader=BaseLoader(), autoescape=True)

    # ------------------------------------------------------------------
    # INTERNAL HELPERS
    # ------------------------------------------------------------------
    async def _delete_radius_credentials(
        self,
        session: AsyncSession,
        code: str,
    ) -> None:
        """Remove RADIUS credentials tied to a voucher code."""
        await session.execute(delete(RadCheck).where(RadCheck.username == code))
        await session.execute(delete(RadReply).where(RadReply.username == code))

    async def _generate_qr_base64_async(self, data: str) -> str:
        """Generate QR code in a separate thread to avoid blocking event loop."""
        import asyncio

        return await asyncio.to_thread(self._generate_qr_base64, data)

    def _generate_qr_base64(self, data: str) -> str:
        qr = qrcode.QRCode(box_size=2, border=0)
        qr.add_data(data)
        qr.make(fit=True)
        img = qr.make_image(fill_color="black", back_color="white")

        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        return base64.b64encode(buffer.getvalue()).decode("utf-8")

    def _chunk(self, lst: list, n: int) -> list:
        """Yield successive n-sized chunks from lst."""
        for i in range(0, len(lst), n):
            yield lst[i : i + n]

    async def generate_vouchers(
        self,
        session: AsyncSession,
        template_id: int,
        count: int,
        created_by: str = "system",
        batch_id: str | None = None,
    ) -> str:
        """
        Generate bulk vouchers based on template.
        Returns: batch_id
        """
        logger.info(
            "voucher.generate",
            template_id=template_id,
            count=count,
            batch_id=batch_id,
        )

        # [IDEMPOTENCY] Check if batch already exists
        if batch_id:
            stmt = (
                select(HotspotVoucher)
                .where(HotspotVoucher.batch_id == batch_id)
                .limit(1)
            )
            existing = (await session.execute(stmt)).scalar_one_or_none()
            if existing:
                logger.info("voucher.generate.idempotency_hit", batch_id=batch_id)
                return batch_id

        # 1. Fetch template with its linked profile for QoS inheritance
        stmt_template = (
            select(VoucherTemplate)
            .where(VoucherTemplate.id == template_id)
            .options(
                selectinload(VoucherTemplate.radius_profile),
            )
        )
        template = (await session.execute(stmt_template)).scalar_one_or_none()

        if not template:
            msg = f"Template {template_id} not found"
            raise ValueError(msg)

        batch_id = batch_id or str(uuid.uuid4())

        # 1. Generate Unique Codes
        codes = set()
        attempts = 0
        while len(codes) < count and attempts < count * 5:
            # Format: XXXX-XXXX (8 chars)
            # uppercase letters + digits, no ambiguous chars (I, L, 1, O, 0)
            chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
            part1 = "".join(secrets.choice(chars) for _ in range(4))
            part2 = "".join(secrets.choice(chars) for _ in range(4))
            code = f"{part1}-{part2}"
            codes.add(code)
            attempts += 1

        if len(codes) < count:
            msg = "Failed to generate unique codes. Try again."
            raise RuntimeError(msg)

        # 2. Create Voucher Records
        vouchers = []
        for code in codes:
            v = HotspotVoucher(
                code=code,
                template_id=template.id,
                batch_id=batch_id,
                status=VoucherStatus.ACTIVE,
            )
            vouchers.append(v)

        session.add_all(vouchers)
        await session.flush()

        # 3. Create RADIUS Records (Bulk)
        radchecks = []
        radreplies = []
        radusergroups = []

        # Optimization: Pre-fetch profile name if linked
        profile_name = None
        if template.radius_profile:
            profile_name = template.radius_profile.name

        for code in codes:
            # Cleartext-Password
            radchecks.append(
                RadCheck(
                    username=code,
                    attribute="Cleartext-Password",
                    op=":=",
                    value=code,
                    comment=f"Voucher Batch {batch_id}",
                ),
            )

            # Simultaneous-Use
            radchecks.append(
                RadCheck(
                    username=code,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value=str(template.simultaneous_use),
                ),
            )

            # Session-Timeout
            if template.session_timeout_minutes > 0:
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="Session-Timeout",
                        op="=",
                        value=str(template.session_timeout_minutes * 60),
                    ),
                )
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="Acct-Interim-Interval",
                        op="=",
                        value="600",
                    ),
                )

            # Bandwidth (WISPr uses bits/sec)
            if template.max_down_kbps > 0:
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="WISPr-Bandwidth-Max-Down",
                        op="=",
                        value=str(template.max_down_kbps * 1024),
                    ),
                )
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="WISPr-Bandwidth-Max-Up",
                        op="=",
                        value=str(template.max_up_kbps * 1024),
                    ),
                )

            # Data Limit (Bytes)
            if template.max_data_mb > 0:
                limit_bytes = template.max_data_mb * 1024 * 1024
                radchecks.append(
                    RadCheck(
                        username=code,
                        attribute="Mikrotik-Total-Limit",
                        op=":=",
                        value=str(limit_bytes),
                    ),
                )

            # 4. Assign Profile (RadUserGroup)
            if profile_name:
                radusergroups.append(
                    RadUserGroup(
                        username=code,
                        groupname=profile_name,
                        priority=1,
                        created_by=created_by,
                        comment=f"Auto-assigned via Voucher Template #{template.id}",
                    ),
                )

        session.add_all(radchecks)
        session.add_all(radreplies)
        session.add_all(radusergroups)

        await session.commit()
        logger.info("voucher.generate.success", batch_id=batch_id, count=count)
        return batch_id

    # ------------------------------------------------------------------
    # READ OPERATIONS
    # ------------------------------------------------------------------
    async def list_vouchers(
        self,
        session: AsyncSession,
        *,
        status: VoucherStatus | None = None,
        batch_id: str | None = None,
        template_id: int | None = None,
        unused_only: bool = False,
        search: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        filters = []
        if status:
            filters.append(HotspotVoucher.status == status)
        if batch_id:
            filters.append(HotspotVoucher.batch_id == batch_id)
        if template_id:
            filters.append(HotspotVoucher.template_id == template_id)
        if unused_only:
            filters.append(HotspotVoucher.status == VoucherStatus.ACTIVE)
            filters.append(HotspotVoucher.first_used_at.is_(None))
        if search:
            filters.append(HotspotVoucher.code.ilike(f"%{search}%"))

        base_stmt = (
            select(
                HotspotVoucher,
                VoucherTemplate.name.label("template_name"),
                VoucherTemplate.session_timeout_minutes,
                VoucherTemplate.max_down_kbps,
            )
            .join(VoucherTemplate, HotspotVoucher.template_id == VoucherTemplate.id)
            .order_by(HotspotVoucher.created_at.desc())
        )

        if filters:
            for f in filters:
                base_stmt = base_stmt.where(f)

        stmt = base_stmt.limit(limit).offset(offset)
        result = await session.execute(stmt)
        rows = result.all()

        count_stmt = select(func.count()).select_from(HotspotVoucher)
        if filters:
            for f in filters:
                count_stmt = count_stmt.where(f)
        total = (await session.execute(count_stmt)).scalar_one_or_none() or 0

        items = []
        for voucher, template_name, duration_minutes, max_down_kbps in rows:
            items.append(
                {
                    "id": voucher.id,
                    "code": voucher.code,
                    "status": voucher.status,
                    "batch_id": voucher.batch_id,
                    "template_id": voucher.template_id,
                    "template_name": template_name,
                    "plan_id": voucher.template_id,
                    "duration_minutes": duration_minutes,
                    "bandwidth_limit_mbps": round((max_down_kbps or 0) / 1024, 2),
                    "is_used": voucher.status == VoucherStatus.USED,
                    "used_at": voucher.first_used_at,
                    "used_by": voucher.used_by_mac,
                    "created_at": voucher.created_at,
                    "expires_at": voucher.expires_at,
                    "first_used_at": voucher.first_used_at,
                    "used_by_mac": voucher.used_by_mac,
                },
            )

        return {"items": items, "total": total}

    async def get_voucher(
        self,
        session: AsyncSession,
        voucher_id: int,
    ) -> dict[str, Any] | None:
        stmt = (
            select(
                HotspotVoucher,
                VoucherTemplate.name.label("template_name"),
                VoucherTemplate.session_timeout_minutes,
                VoucherTemplate.max_down_kbps,
            )
            .join(VoucherTemplate, HotspotVoucher.template_id == VoucherTemplate.id)
            .where(HotspotVoucher.id == voucher_id)
        )
        result = await session.execute(stmt)
        row = result.first()
        if not row:
            return None

        voucher, template_name, duration_minutes, max_down_kbps = row
        return {
            "id": voucher.id,
            "code": voucher.code,
            "status": voucher.status,
            "batch_id": voucher.batch_id,
            "template_id": voucher.template_id,
            "template_name": template_name,
            "plan_id": voucher.template_id,
            "duration_minutes": duration_minutes,
            "bandwidth_limit_mbps": round((max_down_kbps or 0) / 1024, 2),
            "is_used": voucher.status == VoucherStatus.USED,
            "used_at": voucher.first_used_at,
            "used_by": voucher.used_by_mac,
            "created_at": voucher.created_at,
            "expires_at": voucher.expires_at,
            "first_used_at": voucher.first_used_at,
            "used_by_mac": voucher.used_by_mac,
        }

    # ------------------------------------------------------------------
    # UPDATE / DELETE OPERATIONS
    # ------------------------------------------------------------------
    async def update_voucher(
        self,
        session: AsyncSession,
        voucher_id: int,
        *,
        status: VoucherStatus | None = None,
        expires_at: datetime | None = None,
        used_by_mac: str | None = None,
    ) -> HotspotVoucher:
        voucher = await session.get(HotspotVoucher, voucher_id)
        if not voucher:
            msg = "Voucher not found"
            raise ValueError(msg)

        if status:
            voucher.status = status
            if status == VoucherStatus.VOID:
                await self._delete_radius_credentials(session, voucher.code)

            if status == VoucherStatus.USED and voucher.first_used_at is None:
                voucher.first_used_at = utcnow()

        if expires_at is not None:
            voucher.expires_at = expires_at

        if used_by_mac is not None:
            voucher.used_by_mac = used_by_mac

        session.add(voucher)
        await session.commit()
        await session.refresh(voucher)
        return voucher

    async def void_voucher(
        self,
        session: AsyncSession,
        voucher_id: int,
    ) -> HotspotVoucher:
        voucher = await session.get(HotspotVoucher, voucher_id)
        if not voucher:
            msg = "Voucher not found"
            raise ValueError(msg)

        voucher.status = VoucherStatus.VOID
        await self._delete_radius_credentials(session, voucher.code)

        session.add(voucher)
        await session.commit()
        await session.refresh(voucher)
        return voucher

    async def force_disconnect_batch(
        self,
        session: AsyncSession,
        batch_id: str,
    ) -> dict[str, Any]:
        """
        Forcefully disconnect all active sessions from a specific batch.
        """
        logger.info("voucher.force_disconnect_batch.start", batch_id=batch_id)

        # 1. Find all active accounting sessions for users in this batch
        (
            select(RadAcct)
            .where(RadAcct.acctstoptime.is_(None))
            .join(HotspotVoucher, RadAcct.username == HotspotVoucher.code)
            .where(HotspotVoucher.batch_id == batch_id)
        )

        # 2. Get unique usernames in this batch
        stmt_users = select(HotspotVoucher.code).where(
            HotspotVoucher.batch_id == batch_id,
        )
        usernames = (await session.execute(stmt_users)).scalars().all()

        count = 0
        errors = 0

        for username in usernames:
            try:
                # Disconnect all sessions for this user
                disconnected = await radius_coa_service.disconnect_user(
                    session,
                    username,
                )
                count += disconnected
            except Exception:
                logger.exception("voucher.force_disconnect.error", username=username)
                errors += 1

        logger.info(
            "voucher.force_disconnect_batch.complete",
            batch_id=batch_id,
            disconnected=count,
            errors=errors,
        )

        return {
            "batch_id": batch_id,
            "disconnected_count": count,
            "error_count": errors,
        }

    async def get_batch_pdf(self, session: AsyncSession, batch_id: str) -> bytes:
        """
        Generate PDF for a batch of vouchers using WeasyPrint.
        """
        # Lazy import
        try:
            from weasyprint import HTML
        except ImportError:
            logger.exception("WeasyPrint not installed.")
            msg = "PDF generation library not found. Please install the 'reporting' optional dependency group."
            raise RuntimeError(
                msg,
            ) from None

        stmt = (
            select(HotspotVoucher, VoucherTemplate)
            .join(VoucherTemplate)
            .where(HotspotVoucher.batch_id == batch_id)
        )
        results = await session.execute(stmt)
        rows = results.all()

        if not rows:
            return b""

        # Prepare view data
        voucher_data = []
        for voucher, tpl in rows:
            qr_url = (
                f"http://wifi.politala.ac.id/login?u={voucher.code}&p={voucher.code}"
            )
            # [PERF] Use async version to avoid blocking event loop
            qr_base64 = await self._generate_qr_base64_async(qr_url)
            voucher_data.append(
                {
                    "code": voucher.code,
                    "template_name": tpl.name,
                    "duration": tpl.session_timeout_minutes,
                    "qr_base64": qr_base64,
                },
            )

        # Chunk into pages of 10 (2 cols * 5 rows)
        batches = list(self._chunk(voucher_data, 10))

        # Render HTML
        template = self.env.from_string(VOUCHER_TEMPLATE)
        html_content = template.render(batches=batches)

        # Generate PDF
        pdf_file = io.BytesIO()
        try:
            HTML(string=html_content).write_pdf(pdf_file)
        except Exception:
            logger.exception("PDF generation error")
            msg = "Failed to generate PDF vouchers"
            raise RuntimeError(msg) from None

        return pdf_file.getvalue()

    async def redeem_voucher(
        self,
        session: AsyncSession,
        code: str,
        mac_address: str,
    ) -> HotspotVoucher:
        """
        Redeem a voucher code.
        """
        stmt = select(HotspotVoucher).where(HotspotVoucher.code == code)
        voucher = (await session.execute(stmt)).scalar_one_or_none()

        if not voucher:
            msg = "Voucher not found"
            raise ValueError(msg)

        if voucher.status == VoucherStatus.VOID:
            msg = "Voucher is voided"
            raise ValueError(msg)

        if voucher.status == VoucherStatus.USED:
            msg = "Voucher already used"
            raise ValueError(msg)

        if voucher.expires_at and voucher.expires_at < utcnow():
            msg = "Voucher expired"
            raise ValueError(msg)

        # Mark as used
        voucher.status = VoucherStatus.USED
        voucher.first_used_at = utcnow()
        voucher.used_by_mac = mac_address

        # Calculate expiration based on template duration if not absolute expiry
        # Note: Logic depends on whether expiry is absolute or relative to first use.
        # Assuming Radius handles the disconnect via Session-Timeout.

        session.add(voucher)
        await session.commit()
        await session.refresh(voucher)

        return voucher

    async def get_batches(
        self,
        session: AsyncSession,
        limit: int = 20,
        offset: int = 0,
    ) -> list[dict]:
        """
        List generated voucher batches.
        """
        from sqlalchemy import func

        stmt = (
            select(
                HotspotVoucher.batch_id,
                VoucherTemplate.name.label("template_name"),
                func.count(HotspotVoucher.id).label("count"),
                func.min(HotspotVoucher.created_at).label("created_at"),
            )
            .join(VoucherTemplate, HotspotVoucher.template_id == VoucherTemplate.id)
            .group_by(HotspotVoucher.batch_id, VoucherTemplate.name)
            .order_by(func.min(HotspotVoucher.created_at).desc())
            .limit(limit)
            .offset(offset)
        )

        results = await session.execute(stmt)
        return [
            {
                "batch_id": row.batch_id,
                "template_name": row.template_name,
                "count": row.count,
                "created_at": row.created_at,
            }
            for row in results.all()
        ]


voucher_service = VoucherService()
