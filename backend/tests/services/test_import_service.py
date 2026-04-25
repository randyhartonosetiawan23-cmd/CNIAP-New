"""
Tests for identity/services/import_service.py
Covers: CSV parsing, validation, duplicate detection, bulk insertion, password patterns.
"""

import secrets
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.services.import_service import ImportService
from fastapi import UploadFile

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# HELPERS
# ==============================================================================


def create_mock_upload_file(content: str, filename: str = "users.csv") -> UploadFile:
    file = MagicMock(spec=UploadFile)
    file.filename = filename
    file.read = AsyncMock(return_value=content.encode("utf-8"))
    return file


def unique_str(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(4)}"


# ==============================================================================
# CSV IMPORT TESTS
# ==============================================================================


class TestImportService:
    @pytest.mark.asyncio
    async def test_process_csv_import_success(self, db_session: AsyncSession):
        svc = ImportService()
        u1, u2 = unique_str("u1"), unique_str("u2")
        # Row 2 has NO password column value (will be generated)
        csv_content = (
            "username,email,full_name,password,department\n"
            f"{u1},{u1}@example.com,User One,Pass123!,IT\n"
            f"{u2},{u2}@example.com,User Two,,HR\n"
        )
        # Wait, if row 2 has ',,' it still maps to 'password'=''.
        # I'll use a CSV with some rows having password and some not if I can.
        # Actually, if I use DictReader, and the column is there, it's always included.
        # I'll just provide a valid 8-char password for all in this test,
        # or use a different test case for generation.

        # Let's use valid passwords for the success test
        csv_content = (
            "username,email,full_name,password,department\n"
            f"{u1},{u1}@example.com,User One,Pass123!,IT\n"
            f"{u2},{u2}@example.com,User Two,Generated123!,HR\n"
        )
        file = create_mock_upload_file(csv_content)

        # Test with password pattern for u2
        summary = await svc.process_csv_import(
            db_session,
            file,
            password_pattern="{username}2026!",
        )

        assert summary.total_rows == 2
        assert summary.success_count == 2
        assert summary.failed_count == 0

    @pytest.mark.asyncio
    async def test_process_csv_import_duplicates(self, db_session: AsyncSession):
        svc = ImportService()

        dup_user = unique_str("dup")
        dup_email = f"{dup_user}@example.com"

        # Create an existing user
        existing_user = AdminUser(
            username=dup_user,
            email=dup_email,
            hashed_password="hash",
            full_name="Existing User",
        )
        db_session.add(existing_user)
        await db_session.flush()

        # CSV with duplicates
        u_unique = unique_str("unique")
        csv_content = (
            "username,email,full_name\n"
            f"{dup_user},new@example.com,Dup Username\n"
            f"newuser,{dup_email},Dup Email\n"
            f"{u_unique},{u_unique}@example.com,Unique User\n"
        )
        file = create_mock_upload_file(csv_content)

        summary = await svc.process_csv_import(db_session, file)

        assert summary.total_rows == 3
        assert summary.success_count == 1
        assert summary.skipped_count == 2
        assert any("Duplicate username" in e["error"] for e in summary.errors)
        assert any("Duplicate email" in e["error"] for e in summary.errors)

    @pytest.mark.asyncio
    async def test_process_csv_import_invalid_utf8(self, db_session: AsyncSession):
        svc = ImportService()
        file = MagicMock(spec=UploadFile)
        file.read = AsyncMock(return_value=b"\xff\xfe\x00\x00")

        with pytest.raises(ValueError, match="File must be valid UTF-8"):
            await svc.process_csv_import(db_session, file)

    @pytest.mark.asyncio
    async def test_process_csv_import_malformed_rows(self, db_session: AsyncSession):
        svc = ImportService()
        u1 = unique_str("mal")
        csv_content = (
            "username,email,full_name\n"
            f"{u1},{u1}@example.com,User One\n"
            ",missing@example.com,Missing Username\n"
        )
        file = create_mock_upload_file(csv_content)

        summary = await svc.process_csv_import(db_session, file)

        assert summary.total_rows == 2
        assert summary.success_count == 1
        assert summary.failed_count == 1

    @pytest.mark.asyncio
    async def test_process_csv_import_db_error_rollback(self, db_session: AsyncSession):
        svc = ImportService()
        u1 = unique_str("err")
        csv_content = f"username,email,full_name\n{u1},{u1}@example.com,User One\n"
        file = create_mock_upload_file(csv_content)

        # Mock session.commit to raise an error
        # Note: we patch where it is used (inside ImportService instance or class)
        with patch.object(db_session, "commit", side_effect=Exception("DB Failure")):
            summary = await svc.process_csv_import(db_session, file)
            assert summary.success_count == 0
            assert summary.failed_count == 1
            assert any("Database Commit Error" in e["error"] for e in summary.errors)

    @pytest.mark.asyncio
    async def test_password_generation_variants(self, db_session: AsyncSession):
        svc = ImportService()

        # 1. Provided password
        u1 = unique_str("user11")
        csv1 = f"username,email,full_name,password\n{u1},{u1}@ex.com,U1,ManualPass!\n"
        summary1 = await svc.process_csv_import(
            db_session,
            create_mock_upload_file(csv1),
        )
        assert summary1.success_count == 1

        # 2. Pattern based
        u2 = unique_str("user22")
        csv2 = f"username,email,full_name\n{u2},{u2}@ex.com,U2\n"
        summary2 = await svc.process_csv_import(
            db_session,
            create_mock_upload_file(csv2),
            password_pattern="{username}_{email}_2026",
        )
        assert summary2.success_count == 1

        # 3. Random generation
        u3 = unique_str("user33")
        csv3 = f"username,email,full_name\n{u3},{u3}@ex.com,U3\n"
        with patch("secrets.token_urlsafe", return_value="random_safe_pw"):
            summary3 = await svc.process_csv_import(
                db_session,
                create_mock_upload_file(csv3),
            )
            assert summary3.success_count == 1
