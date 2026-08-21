# [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Regression coverage for NAS import hardening and export formula guard.
# REASON  : Unbounded manifests allowed resource exhaustion, and exported
#           cells with formula-leading characters could execute on open.
# IMPACT  : nas_import_service limits + XLSX cell sanitization.
# REF     : NAS-IMPORT-HARDENING-2026-08-21, NAS-EXPORT-FORMULA-GUARD-2026-08-21

import io
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.services.nas_import_service import nas_import_service
from openpyxl import load_workbook
from sqlalchemy import select

from app.domains.radius.models import Nas


def _oversize_csv() -> str:
    row = "192.0.2.1,device,other\n"
    rows_needed = (nas_import_service.MAX_IMPORT_BYTES // len(row)) + 1
    return "nasname,shortname,type\n" + row * rows_needed


def _over_row_csv() -> str:
    header = "nasname,shortname,type\n"
    lines = [
        f"192.0.2.{i % 250 + 1}.{i // 250 % 250},dev{i},other"
        for i in range(nas_import_service.MAX_IMPORT_ROWS + 1)
    ]
    return header + "\n".join(lines) + "\n"


class TestImportLimits:
    def test_csv_rejects_oversize_manifest(self):
        with pytest.raises(ValueError, match="exceeds"):
            __import__("asyncio").get_event_loop().run_until_complete(
                nas_import_service.import_nas_from_csv(
                    None,
                    _oversize_csv(),
                    created_by="t",
                ),
            )

    def test_csv_rejects_row_cap(self):
        with pytest.raises(ValueError, match="row limit"):
            __import__("asyncio").get_event_loop().run_until_complete(
                nas_import_service.import_nas_from_csv(
                    None,
                    _over_row_csv(),
                    created_by="t",
                ),
            )

    def test_xlsx_rejects_oversize_before_parsing(self):
        blob = b"x" * (nas_import_service.MAX_IMPORT_BYTES + 1)
        with pytest.raises(ValueError, match="exceeds"):
            __import__("asyncio").get_event_loop().run_until_complete(
                nas_import_service.import_nas_from_xlsx(
                    None,
                    blob,
                    created_by="t",
                ),
            )


class TestExportFormulaGuard:
    @staticmethod
    def _fake_nas() -> SimpleNamespace:
        return SimpleNamespace(
            nasname="=1+1",
            shortname="+cmd|calc",
            type_=SimpleNamespace(value="mikrotik"),
            description="-normal-dash-text",
            is_enabled=True,
            is_monitored=False,
            community=None,
            snmp_version=SimpleNamespace(value="v2c"),
            site=None,
            site_id=None,
            tags=["@tag"],
            comment="@risk",
        )

    @pytest.mark.asyncio
    async def test_dangerous_cells_are_neutralized(self):
        blob = await nas_import_service.export_nas_to_xlsx([self._fake_nas()])
        ws = load_workbook(io.BytesIO(blob), data_only=False).active
        row2 = [cell.value for cell in ws[2]]
        # Leading apostrophe neutralizes execution; original text preserved.
        assert row2[0] == "'=1+1"
        assert row2[1] == "'+cmd|calc"
        assert row2[3] == "'-normal-dash-text"
        assert row2[9] == "'@tag"
        assert row2[10] == "'@risk"

    @pytest.mark.asyncio
    async def test_plain_cells_are_untouched(self):
        nas = self._fake_nas()
        nas.nasname = "192.0.2.9"
        nas.shortname = "plain"
        blob = await nas_import_service.export_nas_to_xlsx([nas])
        ws = load_workbook(io.BytesIO(blob), data_only=False).active
        assert ws.cell(row=2, column=1).value == "192.0.2.9"
        assert ws.cell(row=2, column=2).value == "plain"


# [2026-08-21] P5c: validate-all-then-mutate semantics.
# REF: NAS-IMPORT-ATOMICITY-2026-08-21
class TestImportAtomicity:
    @pytest.fixture(autouse=True)
    def _mock_external_engines(self):
        """Execution phase calls nas_service.create → Zabbix/Redis side effects.

        Mirror the autouse fixture in test_nas_service.py so the atomicity
        assertions exercise DB semantics, not external integrations.
        """
        with (
            patch(
                "app.domains.observability.services.zabbix_service.zabbix_service.delete_host_if_exists",
                new_callable=AsyncMock,
            ),
            patch(
                "app.domains.observability.services.zabbix_service.zabbix_service.ensure_host_registered",
                new_callable=AsyncMock,
            ),
            patch(
                "app.domains.radius.services.nas_service.nas_service._sync_to_external_engines",
                new_callable=AsyncMock,
            ),
        ):
            yield

    @staticmethod
    def _mixed_manifest() -> str:
        base = __import__("secrets").randbelow(200) + 20
        return (
            "nasname,shortname,type,site_code\n"
            f"192.0.{base}.1,ok-a,mikrotik,\n"
            f"192.0.{base}.2,ok-b,cisco,\n"
            f"192.0.{base}.3,bad,mikrotik,NOPE\n"
        )

    @staticmethod
    async def _count_names(db_session, token: str) -> int:
        res = await db_session.execute(
            select(Nas.nasname).where(Nas.shortname.like(f"{token}%")),
        )
        return len(res.all())

    @pytest.mark.asyncio
    async def test_atomic_true_aborts_entire_batch(self, db_session):
        import secrets

        token = f"p5at{secrets.token_hex(4)}"
        manifest = (
            self._mixed_manifest()
            .replace("ok-a", f"{token}-a")
            .replace(
                "ok-b",
                f"{token}-b",
            )
            .replace("bad", f"{token}-bad")
        )

        result = await nas_import_service.import_nas_from_csv(
            db_session,
            manifest,
            created_by="t",
            atomic=True,
        )

        assert result.created == 0
        assert result.failed == 1
        assert result.errors[0].error.startswith("Site code")
        assert await self._count_names(db_session, token) == 0

    @pytest.mark.asyncio
    async def test_atomic_false_keeps_best_effort(self, db_session):
        import secrets

        token = f"p5be{secrets.token_hex(4)}"
        manifest = (
            self._mixed_manifest()
            .replace("ok-a", f"{token}-a")
            .replace(
                "ok-b",
                f"{token}-b",
            )
            .replace("bad", f"{token}-bad")
        )

        result = await nas_import_service.import_nas_from_csv(
            db_session,
            manifest,
            created_by="t",
            atomic=False,
        )

        assert result.created == 2
        assert result.failed == 1
        assert await self._count_names(db_session, token) == 2
