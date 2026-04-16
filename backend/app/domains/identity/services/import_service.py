import csv
import io
from typing import TYPE_CHECKING

from sqlalchemy.future import select
from structlog import get_logger

from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.schemas.user_import_schema import ImportSummary, UserImportRow
from app.security.manager import get_password_hash

if TYPE_CHECKING:
    from fastapi import UploadFile
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.import")


class ImportService:
    """
    Service for handling bulk operations (CSV Import).
    """

    async def process_csv_import(
        self,
        session: AsyncSession,
        file: UploadFile,
        password_pattern: str | None = None,
    ) -> ImportSummary:
        content = await file.read()
        try:
            # Decode bytes to string
            decoded_content = content.decode("utf-8")
        except UnicodeDecodeError:
            msg = "File must be valid UTF-8 CSV."
            raise ValueError(msg) from None

        # Parse CSV
        csv_reader = csv.DictReader(io.StringIO(decoded_content))

        rows_to_insert = []
        errors = []
        success_count = 0
        skipped_count = 0
        row_index = 0

        # Pre-fetch existing users to minimize DB hits (Optimize for 1000+ rows)
        # In a real heavy scenario, might do this in chunks or checking one by one if RAM limited.
        # For < 5000 users, fetching all emails/usernames is fine.
        existing_usernames_res = await session.execute(select(AdminUser.username))
        existing_emails_res = await session.execute(select(AdminUser.email))

        existing_usernames = set(existing_usernames_res.scalars().all())
        existing_emails = set(existing_emails_res.scalars().all())

        for row in csv_reader:
            row_index += 1
            try:
                # 1. Validate Schema
                validated_row = UserImportRow(**row)

                # 2. Check Duplicates (Memory check)
                if validated_row.username in existing_usernames:
                    skipped_count += 1
                    errors.append(
                        {
                            "row": str(row_index),
                            "error": f"Duplicate username: {validated_row.username}",
                        },
                    )
                    continue

                if validated_row.email in existing_emails:
                    skipped_count += 1
                    errors.append(
                        {
                            "row": str(row_index),
                            "error": f"Duplicate email: {validated_row.email}",
                        },
                    )
                    continue

                # 3. Hash Password or Generate Default
                if validated_row.password:
                    raw_password = validated_row.password
                elif password_pattern:
                    # Replace placeholders: {username}, {email}
                    # Example pattern: "{username}123!"
                    raw_password = password_pattern.replace(
                        "{username}",
                        validated_row.username,
                    ).replace("{email}", validated_row.email)
                else:
                    # [SECURITY] Generate secure random password if no pattern provided
                    import secrets

                    raw_password = secrets.token_urlsafe(16)  # 128-bit random password

                hashed = get_password_hash(raw_password)

                # 4. Prepare Object
                new_user = AdminUser(
                    username=validated_row.username,
                    email=validated_row.email,
                    hashed_password=hashed,
                    full_name=validated_row.full_name,
                    department=validated_row.department,
                    is_superuser=False,  # Safety defaults
                    created_by="system_import",
                )

                rows_to_insert.append(new_user)

                # Update local sets to prevent dupes WITHIN the same CSV
                existing_usernames.add(validated_row.username)
                existing_emails.add(validated_row.email)

            except Exception as e:
                errors.append({"row": str(row_index), "error": str(e)})

        # 5. Bulk Insert
        if rows_to_insert:
            try:
                session.add_all(rows_to_insert)
                await session.commit()
                success_count = len(rows_to_insert)
                logger.info("import.csv.bulk_insert", count=success_count)
            except Exception as e:
                await session.rollback()
                # If bulk insert fails, we define ALL as failed
                logger.exception("import.csv.db_error", error=str(e))
                return ImportSummary(
                    total_rows=row_index,
                    success_count=0,
                    failed_count=len(rows_to_insert),
                    skipped_count=skipped_count,
                    errors=[{"row": "ALL", "error": "Database Commit Error"}],
                )

        return ImportSummary(
            total_rows=row_index,
            success_count=success_count,
            failed_count=len(errors),
            skipped_count=skipped_count,
            errors=errors[:100],  # Limit error return size
        )


import_service = ImportService()
