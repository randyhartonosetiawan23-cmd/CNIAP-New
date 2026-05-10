# [2026-05-03] Antigravity
# CHANGE  : Hardened NasImportService with 'Smart Mapping' (Site/Room/Rack) and batch integrity checks
# REASON  : User requested robust, smart, and best-practice implementation
# IMPACT  : NAS Bulk Import/Export operations
# REF     : NAS-SMART-PROVISIONING

import csv
import io
import secrets
from typing import TYPE_CHECKING, Any

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from pydantic import BaseModel, SecretStr, ValidationError
from sqlalchemy import select
from structlog import get_logger

from app.domains.radius.models import Nas, NasType, SnmpVersion
from app.domains.radius.schemas.nas import NasCreate
from app.domains.radius.services.nas_service import nas_service
from app.domains.topology.models.topology import Rack, Room, Site

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.nas_import")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class NasImportRowError(BaseModel):
    """Error detail for a failed NAS import row."""

    row: int
    nasname: str
    error: str


class NasImportResult(BaseModel):
    """Result of bulk NAS import operation."""

    total_rows: int
    created: int
    skipped: int
    failed: int
    errors: list[NasImportRowError]


# ==============================================================================
# SERVICE
# ==============================================================================


class NasImportService:
    """Enterprise-grade bulk import/export service for NAS infrastructure.

    [SMART] Supports automatic mapping of Site Codes, Room Names, and Rack Identifiers.
    [ROBUST] Implements batch integrity checks and rigorous validation.
    """

    def _parse_type(self, type_str: Any) -> NasType:
        """Smart parsing of NAS vendor types with fallbacks."""
        if not type_str:
            return NasType.MIKROTIK

        type_str = str(type_str).lower().strip()
        # Direct mapping
        for t in NasType:
            if t.value == type_str:
                return t

        # Fuzzy matching
        if "cisco" in type_str:
            return NasType.CISCO
        if "mikrotik" in type_str or "routeros" in type_str:
            return NasType.MIKROTIK
        if "ubiquiti" in type_str or "unifi" in type_str:
            return NasType.UBIQUITI
        if "huawei" in type_str:
            return NasType.HUAWEI

        return NasType.OTHER

    def _parse_snmp_version(self, version: Any) -> SnmpVersion:
        """Parse SNMP version with common format support."""
        v = str(version).lower().strip()
        if v in ["v1", "1"]:
            return SnmpVersion.V1
        if v in ["v2c", "2c", "2"]:
            return SnmpVersion.V2C
        if v in ["v3", "3"]:
            return SnmpVersion.V3
        return SnmpVersion.V2C

    def _generate_secret(self) -> str:
        """Generate high-entropy RADIUS shared secret meeting NasCreate policy.
        Policy: Min 8 chars, alpha + digit.
        """
        # Ensure we meet alpha + digit policy
        alpha = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
        digits = "0123456789"

        prefix = secrets.choice(alpha) + secrets.choice(digits)
        rest = secrets.token_urlsafe(12)  # ~16 chars
        return prefix + rest

    async def _get_topology_cache(
        self, session: AsyncSession,
    ) -> tuple[dict[str, int], dict[str, int], dict[str, int]]:
        """Pre-fetch topology data for fast lookup during bulk import."""
        # Site cache (Code -> ID)
        sites_res = await session.execute(select(Site.id, Site.code))
        site_map = {row.code.upper(): row.id for row in sites_res.all()}

        # Room cache (SiteID:Name -> ID)
        rooms_res = await session.execute(select(Room.id, Room.site_id, Room.name))
        room_map = {
            f"{row.site_id}:{row.name.upper()}": row.id for row in rooms_res.all()
        }

        # Rack cache (RoomID:Name -> ID)
        racks_res = await session.execute(select(Rack.id, Rack.room_id, Rack.name))
        rack_map = {
            f"{row.room_id}:{row.name.upper()}": row.id for row in racks_res.all()
        }

        return site_map, room_map, rack_map

    async def _process_nas_rows(
        self,
        session: AsyncSession,
        rows: list[dict[str, Any]],
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> NasImportResult:
        """Robust processing engine for NAS infrastructure manifests."""
        total_rows = 0
        created = 0
        skipped = 0
        failed = 0
        errors: list[NasImportRowError] = []

        # Track duplicates within the batch
        batch_nasnames: set[str] = set()

        # [PERFORMANCE] Warm up caches
        site_map, room_map, rack_map = await self._get_topology_cache(session)

        # [PERFORMANCE] Pre-fetch existing nasnames to avoid N+1 queries during bulk validation
        existing_res = await session.execute(select(Nas.nasname))
        existing_nasnames = {row.nasname for row in existing_res.all()}

        for idx, row in enumerate(rows):
            total_rows += 1
            row_num = idx + 2  # Standard Excel/CSV offset

            # 1. Identity Normalization
            nasname = str(row.get("nasname", "")).strip()
            if not nasname:
                errors.append(
                    NasImportRowError(
                        row=row_num, nasname="N/A", error="nasname is required",
                    ),
                )
                failed += 1
                continue

            # 2. Batch Integrity Check
            if nasname in batch_nasnames:
                errors.append(
                    NasImportRowError(
                        row=row_num,
                        nasname=nasname,
                        error="Duplicate nasname in this manifest",
                    ),
                )
                failed += 1
                continue
            batch_nasnames.add(nasname)

            try:
                # 3. Database Duplicate Check
                if nasname in existing_nasnames:
                    if skip_duplicates:
                        skipped += 1
                        continue
                    errors.append(
                        NasImportRowError(
                            row=row_num,
                            nasname=nasname,
                            error="Infrastructure already registered in core",
                        ),
                    )
                    failed += 1
                    continue

                # 4. Smart Topology Mapping
                site_id = None
                room_id = None
                rack_id = None

                site_code = str(row.get("site_code", "")).strip().upper()
                if site_code:
                    site_id = site_map.get(site_code)
                    if not site_id:
                        errors.append(
                            NasImportRowError(
                                row=row_num,
                                nasname=nasname,
                                error=f"Site code '{site_code}' not found",
                            ),
                        )
                        failed += 1
                        continue

                    room_name = str(row.get("room", "")).strip().upper()
                    if room_name:
                        room_id = room_map.get(f"{site_id}:{room_name}")
                        if not room_id:
                            errors.append(
                                NasImportRowError(
                                    row=row_num,
                                    nasname=nasname,
                                    error=f"Room '{room_name}' not found in site '{site_code}'",
                                ),
                            )
                            failed += 1
                            continue

                        rack_name = str(row.get("rack", "")).strip().upper()
                        if rack_name:
                            rack_id = rack_map.get(f"{room_id}:{rack_name}")
                            if not rack_id:
                                errors.append(
                                    NasImportRowError(
                                        row=row_num,
                                        nasname=nasname,
                                        error=f"Rack '{rack_name}' not found in room '{room_name}'",
                                    ),
                                )
                                failed += 1
                                continue

                # 5. Secret Handling
                raw_secret = str(row.get("secret", "")).strip()
                # Only use provided secret if it's not empty and not "None"
                secret = (
                    SecretStr(raw_secret)
                    if raw_secret and raw_secret.lower() != "none"
                    else SecretStr(self._generate_secret())
                )

                # 6. Tags & Metadata
                tags_raw = str(row.get("tags", "")).strip()
                tags = [t.strip() for t in tags_raw.split(",")] if tags_raw else []

                # 7. Construct Request
                nas_in = NasCreate(
                    nasname=nasname,
                    shortname=str(row.get("shortname", "")).strip() or None,
                    type=self._parse_type(row.get("type")),
                    secret=secret,
                    description=str(row.get("description", "")).strip() or None,
                    comment=str(row.get("comment", "")).strip() or None,
                    community=str(row.get("community", "")).strip() or None,
                    snmp_version=self._parse_snmp_version(
                        row.get("snmp_version", "v2c"),
                    ),
                    snmp_port=int(row.get("snmp_port", 161))
                    if str(row.get("snmp_port", "")).isdigit()
                    else 161,
                    is_enabled=str(row.get("enabled", "yes")).lower()
                    in ["yes", "true", "1"],
                    is_monitored=str(row.get("monitored", "yes")).lower()
                    in ["yes", "true", "1"],
                    tags=tags,
                    site_id=site_id,
                    room_id=room_id,
                    rack_id=rack_id,
                )

                # 8. Execution
                await nas_service.create(session, obj_in=nas_in, created_by=created_by)
                created += 1

            except ValidationError as e:
                error_summary = "; ".join(
                    [f"{err['loc'][-1]}: {err['msg']}" for err in e.errors()],
                )
                errors.append(
                    NasImportRowError(row=row_num, nasname=nasname, error=error_summary),
                )
                failed += 1
            except Exception:
                logger.exception("nas_import.row_failed", row=row_num, nasname=nasname)
                errors.append(
                    NasImportRowError(
                        row=row_num,
                        nasname=nasname,
                        error="System integrity fault during provisioning",
                    ),
                )
                failed += 1

        return NasImportResult(
            total_rows=total_rows,
            created=created,
            skipped=skipped,
            failed=failed,
            errors=errors[:100],  # Cap errors for UI performance
        )

    async def import_nas_from_csv(
        self,
        session: AsyncSession,
        csv_content: str,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> NasImportResult:
        """Import infrastructure from RFC 4180 CSV manifest."""
        reader = csv.DictReader(io.StringIO(csv_content))
        if not reader.fieldnames:
            raise ValueError("CSV manifest is missing structural headers")

        rows = []
        for row in reader:
            # Smart normalization: handle various header cases
            normalized = {
                k.lower().strip().replace(" ", "_"): v for k, v in row.items() if k
            }
            rows.append(normalized)

        return await self._process_nas_rows(
            session, rows, skip_duplicates=skip_duplicates, created_by=created_by,
        )

    async def import_nas_from_xlsx(
        self,
        session: AsyncSession,
        file_content: bytes,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> NasImportResult:
        """Import infrastructure from Microsoft Excel XLSX manifest."""
        try:
            wb = load_workbook(io.BytesIO(file_content), data_only=True)
            sheet = wb.active
            if not sheet:
                raise ValueError("Manifest has no active sheets")

            rows_iter = list(sheet.iter_rows(values_only=True))
            if not rows_iter:
                raise ValueError("Manifest contains no data")

            header_row = rows_iter[0]
            header_map = {
                str(h).lower().strip().replace(" ", "_"): i
                for i, h in enumerate(header_row)
                if h
            }

            rows = []
            for row_vals in rows_iter[1:]:
                if not any(row_vals):
                    continue  # Skip ghost rows
                row_dict = {
                    h: row_vals[i] for h, i in header_map.items() if i < len(row_vals)
                }
                rows.append(row_dict)

            return await self._process_nas_rows(
                session, rows, skip_duplicates=skip_duplicates, created_by=created_by,
            )
        except Exception as e:
            if isinstance(e, ValueError):
                raise
            raise ValueError(f"XLSX Structure Fault: {e!s}") from None

    async def export_nas_to_xlsx(self, devices: list[Nas]) -> bytes:
        """Professional export of Infrastructure Registry to XLSX.
        Hardened to handle empty data and lazy-loading relationship edge cases.
        """
        wb = Workbook()
        ws = wb.active
        ws.title = "Infrastructure Registry"

        headers = [
            "nasname",
            "shortname",
            "type",
            "description",
            "is_enabled",
            "is_monitored",
            "community",
            "snmp_version",
            "site",
            "tags",
            "comment",
        ]
        ws.append(headers)

        # Aesthetics
        header_fill = PatternFill(
            start_color="18181B", end_color="18181B", fill_type="solid",
        )
        header_font = Font(color="FFFFFF", bold=True)

        for col, _h in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center")

        if not devices:
            logger.warning(
                "nas_export.empty",
                detail="Export requested for empty infrastructure registry",
            )
        else:
            for nas in devices:
                try:
                    # 1. Site Logic - Safe access to selectinload or site_id
                    site_display = ""
                    try:
                        # Attempt to access site relationship (should be loaded via selectinload)
                        site_obj = getattr(nas, "site", None)
                        if site_obj and hasattr(site_obj, "code"):
                            site_display = site_obj.code
                        elif nas.site_id:
                            site_display = f"ID:{nas.site_id}"
                    except Exception:
                        site_display = f"ID:{nas.site_id}" if nas.site_id else ""

                    # 2. Enum & Secret Normalization
                    # Using .value if it's an Enum, otherwise str()
                    nas_type = (
                        nas.type_.value
                        if hasattr(nas.type_, "value")
                        else str(nas.type_)
                    )
                    snmp_v = (
                        nas.snmp_version.value
                        if hasattr(nas.snmp_version, "value")
                        else str(nas.snmp_version)
                    )

                    ws.append(
                        [
                            nas.nasname,
                            nas.shortname or "",
                            nas_type,
                            nas.description or "",
                            "ENABLED" if nas.is_enabled else "DISABLED",
                            "YES" if nas.is_monitored else "NO",
                            "********" if nas.community else "",
                            snmp_v,
                            site_display,
                            ", ".join(nas.tags) if nas.tags else "",
                            nas.comment or "",
                        ],
                    )
                except Exception as e:
                    logger.exception("nas_export.row_error", nasname=nas.nasname)
                    # Still append a row with error info to prevent sheet corruption
                    ws.append([nas.nasname, "EXPORT_ERROR", str(e)])

        # Smart column resizing - Handled with list safety
        try:
            for column in ws.columns:
                lengths = [len(str(cell.value or "")) for cell in column]
                if lengths:
                    max_len = max(lengths)
                    ws.column_dimensions[column[0].column_letter].width = min(
                        max_len + 4, 50,
                    )
        except Exception:
            logger.exception("nas_export.resize_error")

        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    def generate_sample_xlsx(self) -> bytes:
        """Professional XLSX template for NOC provisioning."""
        wb = Workbook()
        ws = wb.active
        ws.title = "Provisioning Template"

        headers = [
            "nasname",
            "shortname",
            "type",
            "description",
            "secret",
            "site_code",
            "room",
            "rack",
            "tags",
        ]
        ws.append(headers)

        # Example Row
        ws.append(
            [
                "203.0.113.10",
                "AP-LAB-01",
                "mikrotik",
                "Laboratory Wi-Fi AP",
                "SharedSecret123",
                "BLDG-A",
                "LAB-101",
                "RACK-01",
                "wireless,lab",
            ],
        )

        # Formatting
        header_font = Font(bold=True)
        for cell in ws[1]:
            cell.font = header_font

        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()

    def generate_sample_csv(self) -> bytes:
        """Professional CSV template for NOC provisioning."""
        output = io.StringIO()
        headers = [
            "nasname",
            "shortname",
            "type",
            "description",
            "secret",
            "site_code",
            "room",
            "rack",
            "tags",
        ]
        writer = csv.DictWriter(output, fieldnames=headers)
        writer.writeheader()
        writer.writerow(
            {
                "nasname": "203.0.113.10",
                "shortname": "AP-LAB-01",
                "type": "mikrotik",
                "description": "Laboratory Wi-Fi AP",
                "secret": "SharedSecret123",
                "site_code": "BLDG-A",
                "room": "LAB-101",
                "rack": "RACK-01",
                "tags": "wireless,lab",
            },
        )
        return output.getvalue().encode("utf-8")


# Singleton
nas_import_service = NasImportService()
