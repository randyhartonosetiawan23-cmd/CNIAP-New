import base64
import io
import secrets
import uuid

import qrcode
from jinja2 import BaseLoader, Environment
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

from app.domains.hotspot.models.hotspot_models import (
    HotspotVoucher,
    VoucherStatus,
    VoucherTemplate,
)
from app.domains.radius.models import RadCheck, RadReply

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
    def __init__(self):
        self.env = Environment(loader=BaseLoader(), autoescape=True)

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

    def _chunk(self, lst: list, n: int):
        """Yield successive n-sized chunks from lst."""
        for i in range(0, len(lst), n):
            yield lst[i : i + n]

    async def generate_vouchers(
        self,
        session: AsyncSession,
        template_id: int,
        count: int,
        created_by: str = "system",
    ) -> str:
        """
        Generate bulk vouchers based on template.
        Returns: batch_id
        """
        logger.info("voucher.generate", template_id=template_id, count=count)

        template = await session.get(VoucherTemplate, template_id)
        if not template:
            raise ValueError(f"Template {template_id} not found")

        batch_id = str(uuid.uuid4())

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
            raise RuntimeError("Failed to generate unique codes. Try again.")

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

        for code in codes:
            # Cleartext-Password
            radchecks.append(
                RadCheck(
                    username=code,
                    attribute="Cleartext-Password",
                    op=":=",
                    value=code,
                    comment=f"Voucher Batch {batch_id}",
                )
            )

            # Simultaneous-Use
            radchecks.append(
                RadCheck(
                    username=code,
                    attribute="Simultaneous-Use",
                    op=":=",
                    value=str(template.simultaneous_use),
                )
            )

            # Session-Timeout
            if template.session_timeout_minutes > 0:
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="Session-Timeout",
                        op="=",
                        value=str(template.session_timeout_minutes * 60),
                    )
                )
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="Acct-Interim-Interval",
                        op="=",
                        value="600",
                    )
                )

            # Bandwidth (WISPr uses bits/sec)
            if template.max_down_kbps > 0:
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="WISPr-Bandwidth-Max-Down",
                        op="=",
                        value=str(template.max_down_kbps * 1024),
                    )
                )
                radreplies.append(
                    RadReply(
                        username=code,
                        attribute="WISPr-Bandwidth-Max-Up",
                        op="=",
                        value=str(template.max_up_kbps * 1024),
                    )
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
                    )
                )

        session.add_all(radchecks)
        session.add_all(radreplies)

        await session.commit()
        logger.info("voucher.generate.success", batch_id=batch_id, count=count)
        return batch_id

    async def get_batch_pdf(self, session: AsyncSession, batch_id: str) -> bytes:
        """
        Generate PDF for a batch of vouchers using WeasyPrint.
        """
        # Lazy import
        try:
            from weasyprint import HTML
        except ImportError:
            logger.exception("WeasyPrint not installed.")
            raise RuntimeError(
                "PDF generation library not found. Please install the 'reporting' optional dependency group."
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
                }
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
            raise RuntimeError("Failed to generate PDF vouchers") from None

        return pdf_file.getvalue()

    async def get_batches(
        self, session: AsyncSession, limit: int = 20, offset: int = 0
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
