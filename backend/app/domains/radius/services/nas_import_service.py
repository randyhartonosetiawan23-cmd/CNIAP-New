"""
NAS Bulk Import Service - CSV Device Import.

[OWASP A01] Import requires authentication and authorization.
[OWASP A09] All imports logged for audit.
"""


import csv
import io
import secrets
from typing import TYPE_CHECKING

from pydantic import BaseModel, SecretStr, ValidationError
from structlog import get_logger

from app.domains.radius.models import NasType
from app.domains.radius.schemas.nas import NasCreate
from app.domains.radius.services.nas_service import nas_service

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
    """
    Bulk import service for NAS devices.

    [SECURITY] All imports are authenticated and logged.
    """

    def _parse_type(self, type_str: str) -> NasType:
        """Parse NAS type from string."""
        type_map = {
            "mikrotik": NasType.MIKROTIK,
            "cisco": NasType.CISCO,
            "ubiquiti": NasType.UBIQUITI,
            "other": NasType.OTHER,
        }
        return type_map.get(type_str.lower().strip(), NasType.OTHER)

    def _generate_secret(self) -> str:
        """Generate random RADIUS shared secret."""
        # 16 bytes = 32 hex chars, then add some alpha
        return secrets.token_hex(12) + "Aa1"

    async def import_nas_from_csv(
        self,
        session: AsyncSession,
        csv_content: str,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> NasImportResult:
        """
        Import NAS devices from CSV content.

        CSV Format:
        nasname,shortname,type,description,secret
        203.0.113.1,CORE-GW,mikrotik,Core Gateway,
        203.0.113.2,AP-LAB-01,mikrotik,AP Lab TIK,MySecret123

        Args:
            session: Database session
            csv_content: CSV file content as string
            skip_duplicates: If True, skip existing NAS; if False, raise error
            created_by: Username of admin performing import

        Returns:
            NasImportResult with counts and error details
        """
        logger.info(
            "nas_import.start",
            created_by=created_by,
            skip_duplicates=skip_duplicates,
        )

        # Parse CSV
        reader = csv.DictReader(io.StringIO(csv_content))

        # Validate headers
        required_headers = {"nasname"}
        if not reader.fieldnames:
            msg = "CSV file is empty or has no headers"
            raise ValueError(msg)

        headers = set(reader.fieldnames)
        missing = required_headers - headers
        if missing:
            msg = f"Missing required columns: {', '.join(missing)}"
            raise ValueError(msg)

        # Process rows
        total_rows = 0
        created = 0
        skipped = 0
        failed = 0
        errors: list[NasImportRowError] = []

        for row_num, row in enumerate(reader, start=2):
            total_rows += 1
            nasname = row.get("nasname", "").strip()

            try:
                # Skip empty rows
                if not nasname:
                    errors.append(
                        NasImportRowError(
                            row=row_num,
                            nasname="(empty)",
                            error="NAS name is empty",
                        ),
                    )
                    failed += 1
                    continue

                # Check for duplicate
                existing = await nas_service.get_by_nasname(session, nasname=nasname)
                if existing:
                    if skip_duplicates:
                        logger.debug(
                            "nas_import.skip_duplicate",
                            row=row_num,
                            nasname=nasname,
                        )
                        skipped += 1
                        continue
                    errors.append(
                        NasImportRowError(
                            row=row_num,
                            nasname=nasname,
                            error="NAS already exists",
                        ),
                    )
                    failed += 1
                    continue

                # Build NAS create request
                shortname = row.get("shortname", "").strip() or None
                type_str = row.get("type", "mikrotik").strip()
                description = row.get("description", "").strip() or None
                secret_str = row.get("secret", "").strip()

                # Generate secret if not provided
                secret = (
                    SecretStr(secret_str)
                    if secret_str
                    else SecretStr(self._generate_secret())
                )

                nas_in = NasCreate(
                    nasname=nasname,
                    shortname=shortname,
                    type=self._parse_type(type_str),
                    description=description,
                    secret=secret,
                )

                await nas_service.create(
                    session,
                    obj_in=nas_in,
                    created_by=created_by,
                )

                created += 1
                logger.debug(
                    "nas_import.created",
                    row=row_num,
                    nasname=nasname,
                )

            except ValidationError as e:
                error_msg = "; ".join(
                    [f"{err['loc'][0]}: {err['msg']}" for err in e.errors()],
                )
                errors.append(
                    NasImportRowError(
                        row=row_num,
                        nasname=nasname,
                        error=error_msg,
                    ),
                )
                failed += 1
                logger.warning(
                    "nas_import.validation_error",
                    row=row_num,
                    nasname=nasname,
                    error=error_msg,
                )

            except ValueError as e:
                errors.append(
                    NasImportRowError(
                        row=row_num,
                        nasname=nasname,
                        error=str(e),
                    ),
                )
                failed += 1

            except Exception as e:
                errors.append(
                    NasImportRowError(
                        row=row_num,
                        nasname=nasname,
                        error=f"Unexpected error: {type(e).__name__}",
                    ),
                )
                failed += 1
                logger.exception(
                    "nas_import.unexpected_error",
                    row=row_num,
                    nasname=nasname,
                )

        result = NasImportResult(
            total_rows=total_rows,
            created=created,
            skipped=skipped,
            failed=failed,
            errors=errors[:100],
        )

        logger.info(
            "nas_import.complete",
            total=total_rows,
            created=created,
            skipped=skipped,
            failed=failed,
        )

        return result

    def generate_sample_csv(self) -> str:
        """Generate sample CSV template for NAS import."""
        output = io.StringIO()
        writer = csv.writer(output)

        # Header
        writer.writerow(["nasname", "shortname", "type", "description", "secret"])

        # Example rows (RFC 5737 Test IPs)
        writer.writerow(["203.0.113.1", "CORE-GW", "mikrotik", "Core Gateway", ""])
        writer.writerow(["203.0.113.2", "AP-LAB-01", "mikrotik", "AP Lab TIK", ""])
        writer.writerow(
            ["203.0.113.3", "AP-CLASS-01", "ubiquiti", "AP Kelas 101", "MySecret123"],
        )

        return output.getvalue()


# Singleton
nas_import_service = NasImportService()
