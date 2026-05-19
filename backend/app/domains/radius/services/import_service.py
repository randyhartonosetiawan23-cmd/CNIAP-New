# [2026-05-18] engineer@sistem.id
# CHANGE  : Overhauled ImportService to support both CSV and XLSX bulk user provisioning with a unified processing pipeline and sample template generators.
# REASON  : User requested complete XLSX support for bulk user provisioning to match the NAS inventory import feature parity.
# IMPACT  : RADIUS bulk user provisioning, import service.
# REF     : none

"""Bulk User Import Service - CSV and XLSX User Import.

[OWASP A01] Import requires authentication and authorization.
[OWASP A09] All imports logged for audit.
[PERF] Batch processing with progress tracking.
"""

import csv
import io
from typing import TYPE_CHECKING, Any

from openpyxl import Workbook, load_workbook
from pydantic import BaseModel, SecretStr, ValidationError
from structlog import get_logger

from app.domains.radius.schemas.radius_user import RadiusUserCreate
from app.domains.radius.services.radius_service import radius_service

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.import")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class ImportRowError(BaseModel):
    """Error detail for a failed import row."""

    row: int
    username: str
    error: str


class ImportResult(BaseModel):
    """Result of bulk import operation."""

    total_rows: int
    created: int
    skipped: int
    failed: int
    errors: list[ImportRowError]


# ==============================================================================
# IMPORT SERVICE
# ==============================================================================


class ImportService:
    """Bulk import service for RADIUS users.

    [SECURITY] All imports are authenticated and logged.
    [PERF] Uses batch processing with error tracking per row.
    """

    def _parse_groups(self, groups_str: str) -> list[str]:
        """Parse comma-separated groups string.

        Handles both quoted and unquoted formats:
        - "mahasiswa,premium" -> ["mahasiswa", "premium"]
        - mahasiswa -> ["mahasiswa"]
        """
        if not groups_str or not groups_str.strip():
            return []

        # Split by comma and clean up
        groups = [g.strip() for g in groups_str.split(",")]
        return [g for g in groups if g]  # Filter empty strings

    async def _process_user_rows(
        self,
        session: "AsyncSession",
        rows: list[dict[str, Any]],
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> ImportResult:
        """Common processor for both CSV and XLSX user imports."""
        total_rows = 0
        created = 0
        skipped = 0
        failed = 0
        errors: list[ImportRowError] = []

        for idx, row in enumerate(rows):
            total_rows += 1
            row_num = idx + 2  # Offset to match Excel/CSV row numbers

            username = str(row.get("username", "")).strip()

            try:
                # Skip empty rows
                if not username or username.lower() == "none":
                    errors.append(
                        ImportRowError(
                            row=row_num,
                            username="(empty)",
                            error="Username is empty",
                        ),
                    )
                    failed += 1
                    continue

                # Check for duplicate
                if await radius_service.user_exists(session, username):
                    if skip_duplicates:
                        logger.debug(
                            "import.users.skip_duplicate",
                            row=row_num,
                            username=username,
                        )
                        skipped += 1
                        continue
                    errors.append(
                        ImportRowError(
                            row=row_num,
                            username=username,
                            error="User already exists",
                        ),
                    )
                    failed += 1
                    continue

                # Build user create request
                password = str(row.get("password", "")).strip()
                groups_str = str(row.get("groups", "")).strip()
                comment = str(row.get("comment", "")).strip()
                full_name = str(row.get("full_name", "")).strip()
                department = str(row.get("department", "")).strip()
                is_active_str = str(row.get("is_active", "")).strip().lower()
                is_active = is_active_str not in ("false", "0", "no", "disabled", "inactive") if is_active_str else True

                # bandwidth/upload overrides
                bandwidth_limit = str(row.get("bandwidth_limit_kbps", "")).strip()
                bandwidth_limit_kbps = int(bandwidth_limit) if bandwidth_limit.isdigit() else None

                upload_limit = str(row.get("upload_limit_kbps", "")).strip()
                upload_limit_kbps = int(upload_limit) if upload_limit.isdigit() else None

                data_quota = str(row.get("data_quota_mb", "")).strip()
                data_quota_mb = int(data_quota) if data_quota.isdigit() else None

                time_quota = str(row.get("time_quota_hours", "")).strip()
                time_quota_hours = int(time_quota) if time_quota.isdigit() else None

                # Validate and create user
                user_in = RadiusUserCreate(
                    username=username,
                    password=SecretStr(password),
                    full_name=full_name if full_name else None,
                    department=department if department else None,
                    is_active=is_active,
                    groups=self._parse_groups(groups_str),
                    comment=comment if comment else None,
                    bandwidth_limit_kbps=bandwidth_limit_kbps,
                    upload_limit_kbps=upload_limit_kbps,
                    data_quota_mb=data_quota_mb,
                    time_quota_hours=time_quota_hours,
                )

                await radius_service.create_user(
                    session,
                    user_in=user_in,
                    created_by=created_by,
                )

                created += 1
                logger.debug(
                    "import.users.created",
                    row=row_num,
                    username=username,
                )

            except ValidationError as e:
                # Pydantic validation error
                error_msg = "; ".join(
                    [f"{err['loc'][-1]}: {err['msg']}" for err in e.errors()],
                )
                errors.append(
                    ImportRowError(
                        row=row_num,
                        username=username,
                        error=error_msg,
                    ),
                )
                failed += 1
                logger.warning(
                    "import.users.validation_error",
                    row=row_num,
                    username=username,
                    error=error_msg,
                )

            except ValueError as e:
                # Business logic error (e.g., duplicate if not skipping)
                errors.append(
                    ImportRowError(
                        row=row_num,
                        username=username,
                        error=str(e),
                    ),
                )
                failed += 1
                logger.warning(
                    "import.users.value_error",
                    row=row_num,
                    username=username,
                    error=str(e),
                )

            except Exception as e:
                # Unexpected error
                errors.append(
                    ImportRowError(
                        row=row_num,
                        username=username,
                        error=f"Unexpected error: {type(e).__name__}",
                    ),
                )
                failed += 1
                logger.exception(
                    "import.users.unexpected_error",
                    row=row_num,
                    username=username,
                )

        result = ImportResult(
            total_rows=total_rows,
            created=created,
            skipped=skipped,
            failed=failed,
            errors=errors[:100],  # Limit errors to first 100
        )

        logger.info(
            "import.users.complete",
            total=total_rows,
            created=created,
            skipped=skipped,
            failed=failed,
            error_count=len(errors),
        )

        return result

    async def import_users_from_csv(
        self,
        session: "AsyncSession",
        csv_content: str,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> ImportResult:
        """Import RADIUS users from CSV content."""
        logger.info(
            "import.users.start.csv",
            created_by=created_by,
            skip_duplicates=skip_duplicates,
        )

        # Parse CSV
        reader = csv.DictReader(io.StringIO(csv_content))

        # Validate headers
        required_headers = {"username", "password"}
        if not reader.fieldnames:
            msg = "CSV file is empty or has no headers"
            raise ValueError(msg)

        headers = set(reader.fieldnames)
        missing = required_headers - headers
        if missing:
            msg = f"Missing required columns: {', '.join(missing)}"
            raise ValueError(msg)

        rows = []
        for row in reader:
            normalized = {
                k.lower().strip().replace(" ", "_"): v for k, v in row.items() if k
            }
            rows.append(normalized)

        return await self._process_user_rows(
            session, rows, skip_duplicates=skip_duplicates, created_by=created_by
        )

    async def import_users_from_xlsx(
        self,
        session: "AsyncSession",
        file_content: bytes,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> ImportResult:
        """Import RADIUS users from Microsoft Excel XLSX manifest."""
        logger.info(
            "import.users.start.xlsx",
            created_by=created_by,
            skip_duplicates=skip_duplicates,
        )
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

            # Validate headers
            required_headers = {"username", "password"}
            missing = required_headers - set(header_map.keys())
            if missing:
                raise ValueError(f"Missing required columns: {', '.join(missing)}")

            rows = []
            for row_vals in rows_iter[1:]:
                if not any(row_vals):
                    continue  # Skip ghost rows
                row_dict = {
                    h: row_vals[i] for h, i in header_map.items() if i < len(row_vals)
                }
                rows.append(row_dict)

            return await self._process_user_rows(
                session, rows, skip_duplicates=skip_duplicates, created_by=created_by
            )
        except Exception as e:
            if isinstance(e, ValueError):
                raise
            raise ValueError(f"XLSX Structure Fault: {e!s}") from None

    def generate_sample_csv(self) -> str:
        """Generate sample CSV template for user import.

        Returns CSV string with headers and example rows.
        """
        output = io.StringIO()
        writer = csv.writer(output)

        # Header
        writer.writerow([
            "username", "password", "full_name", "department", "groups", "comment",
            "is_active", "bandwidth_limit_kbps", "upload_limit_kbps",
            "data_quota_mb", "time_quota_hours",
        ])

        # Example rows
        writer.writerow([
            "john.doe", "Password123", "John Doe", "Teknologi Informasi", "mahasiswa", "Angkatan 2024",
            "true", "10240", "5120", "50000", "720",
        ])
        writer.writerow([
            "jane.doe", "SecurePass456", "Jane Doe", "Akuntansi", "mahasiswa,premium", "Beasiswa",
            "true", "", "", "", "",
        ])
        writer.writerow([
            "guest01", "Guest1234", "Guest Account", "Humas", "guest", "Tamu seminar",
            "false", "", "", "", "",
        ])

        return output.getvalue()

    def generate_sample_xlsx(self) -> bytes:
        """Generate sample XLSX template for user import.

        Returns XLSX bytes.
        """
        wb = Workbook()
        ws = wb.active
        ws.title = "User Provisioning Template"

        headers = [
            "username", "password", "full_name", "department", "groups", "comment",
            "is_active", "bandwidth_limit_kbps", "upload_limit_kbps",
            "data_quota_mb", "time_quota_hours",
        ]
        ws.append(headers)

        # Formatting
        from openpyxl.styles import Font
        header_font = Font(bold=True)
        for cell in ws[1]:
            cell.font = header_font

        # Example rows
        ws.append([
            "john.doe", "Password123", "John Doe", "Teknologi Informasi", "mahasiswa", "Angkatan 2024",
            "true", "10240", "5120", "50000", "720",
        ])
        ws.append([
            "jane.doe", "SecurePass456", "Jane Doe", "Akuntansi", "mahasiswa,premium", "Beasiswa",
            "true", "", "", "", "",
        ])
        ws.append([
            "guest01", "Guest1234", "Guest Account", "Humas", "guest", "Tamu seminar",
            "false", "", "", "", "",
        ])

        output = io.BytesIO()
        wb.save(output)
        return output.getvalue()


# Singleton
import_service = ImportService()
