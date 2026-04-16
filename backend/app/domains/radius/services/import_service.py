"""
Bulk User Import Service - CSV User Import.

[OWASP A01] Import requires authentication and authorization.
[OWASP A09] All imports logged for audit.
[PERF] Batch processing with progress tracking.
"""


import csv
import io
from typing import TYPE_CHECKING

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
    """
    Bulk import service for RADIUS users.

    [SECURITY] All imports are authenticated and logged.
    [PERF] Uses batch processing with error tracking per row.
    """

    def _parse_groups(self, groups_str: str) -> list[str]:
        """
        Parse comma-separated groups string.

        Handles both quoted and unquoted formats:
        - "mahasiswa,premium" -> ["mahasiswa", "premium"]
        - mahasiswa -> ["mahasiswa"]
        """
        if not groups_str or not groups_str.strip():
            return []

        # Split by comma and clean up
        groups = [g.strip() for g in groups_str.split(",")]
        return [g for g in groups if g]  # Filter empty strings

    async def import_users_from_csv(
        self,
        session: AsyncSession,
        csv_content: str,
        *,
        skip_duplicates: bool = True,
        created_by: str,
    ) -> ImportResult:
        """
        Import RADIUS users from CSV content.

        CSV Format:
        username,password,groups,comment
        john.doe,Pass1234,mahasiswa,Angkatan 2024

        Args:
            session: Database session
            csv_content: CSV file content as string
            skip_duplicates: If True, skip existing users; if False, raise error
            created_by: Username of admin performing import

        Returns:
            ImportResult with counts and error details
        """
        logger.info(
            "import.users.start",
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

        # Process rows
        total_rows = 0
        created = 0
        skipped = 0
        failed = 0
        errors: list[ImportRowError] = []

        for row_num, row in enumerate(reader, start=2):  # Start at 2 (header is 1)
            total_rows += 1
            username = row.get("username", "").strip()

            try:
                # Skip empty rows
                if not username:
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
                password = row.get("password", "").strip()
                groups_str = row.get("groups", "").strip()
                comment = row.get("comment", "").strip()

                # Validate and create user
                user_in = RadiusUserCreate(
                    username=username,
                    password=SecretStr(password),
                    groups=self._parse_groups(groups_str),
                    comment=comment if comment else None,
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
                    [f"{err['loc'][0]}: {err['msg']}" for err in e.errors()],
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

    def generate_sample_csv(self) -> str:
        """
        Generate sample CSV template for user import.

        Returns CSV string with headers and example rows.
        """
        output = io.StringIO()
        writer = csv.writer(output)

        # Header
        writer.writerow(["username", "password", "groups", "comment"])

        # Example rows
        writer.writerow(["john.doe", "Password123", "mahasiswa", "Angkatan 2024"])
        writer.writerow(["jane.doe", "SecurePass456", "mahasiswa,premium", "Beasiswa"])
        writer.writerow(["guest01", "Guest1234", "guest", "Tamu seminar"])

        return output.getvalue()


# Singleton
import_service = ImportService()
