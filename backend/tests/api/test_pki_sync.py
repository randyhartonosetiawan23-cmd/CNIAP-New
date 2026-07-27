# [DATE: 2026-07-21] [Antigravity]
# CHANGE      : Created test_pki_sync.py to verify certificate upload/download validations.
# REASON      : Enforce continuous testing of the new Zero-Trust PKI Sync endpoints.
# IMPACT      : Ensures no regressions occur in certificate/key matching, dates, and SAN validation.
# REF         : none

import datetime
import json
import stat
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from app.core.config import settings
from app.domains.identity.models.role_model import AdminRole
from app.domains.security.pki_router import get_pki_status, record_sync_log
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from httpx import AsyncClient
from pydantic import SecretStr


@pytest.fixture(autouse=True)
def configure_test_pki_credentials():
    with (
        patch.object(
            settings,
            "PKI_PUBLISHER_TOKEN",
            SecretStr("test-publisher-token"),
        ),
        patch.object(
            settings,
            "PKI_ROUTER_TOKENS",
            SecretStr("test-router-token-1,test-router-token-2"),
        ),
        patch.object(settings, "PKI_KEY_PASSPHRASE", SecretStr("test-key-passphrase")),
    ):
        yield


def generate_test_cert_and_key(
    san: str = "hotspot.politala.ac.id",
    valid_days: int = 90,
    encrypted: bool = True,
    passphrase: str | None = None,
    key_match: bool = True,
):
    if passphrase is None:
        passphrase = settings.PKI_KEY_PASSPHRASE.get_secret_value()

    # Generate private key
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    # Generate certificate
    subject = issuer = x509.Name(
        [
            x509.NameAttribute(NameOID.COUNTRY_NAME, "ID"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Politala"),
            x509.NameAttribute(NameOID.COMMON_NAME, san),
        ],
    )

    # Note: Cryptography library CertificateBuilder expects naive datetime in UTC,
    # or datetime in UTC with zone info depending on python/cryptography version.
    # To be safe, we strip timezone or use datetime.utcnow().
    now = datetime.datetime.now(datetime.UTC)
    if valid_days < 0:
        not_before = now + datetime.timedelta(days=valid_days - 10)
        not_after = now + datetime.timedelta(days=valid_days)
    else:
        not_before = now - datetime.timedelta(days=1)
        not_after = now + datetime.timedelta(days=valid_days)

    # Remove timezone for old cryptography versions if needed (load_pem handles it)
    not_before_naive = not_before.replace(tzinfo=None)
    not_after_naive = not_after.replace(tzinfo=None)

    cert_builder = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(private_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(not_before_naive)
        .not_valid_after(not_after_naive)
    )

    if san:
        cert_builder = cert_builder.add_extension(
            x509.SubjectAlternativeName([x509.DNSName(san)]),
            critical=False,
        )

    cert = cert_builder.sign(private_key, hashes.SHA256())

    # Serialize key
    if encrypted:
        enc_algo = serialization.BestAvailableEncryption(passphrase.encode())
    else:
        enc_algo = serialization.NoEncryption()

    key_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=enc_algo,
    ).decode()

    if not key_match:
        # Generate another key that doesn't match
        other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        key_pem = other_key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.PKCS8,
            encryption_algorithm=enc_algo,
        ).decode()

    cert_pem = cert.public_bytes(serialization.Encoding.PEM).decode()
    return cert_pem, key_pem


@pytest.mark.asyncio
async def test_pki_upload_unauthorized_token(async_client: AsyncClient):
    """Test uploading certificate with invalid token fails with 403."""
    headers = {"Authorization": "Bearer invalid-token"}
    resp = await async_client.put(
        "/api/v1/certificates/hotspot-politala/certificate",
        content="mock cert content",
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_pki_upload_invalid_ip(async_client: AsyncClient):
    """Test uploading certificate from unauthorized IP fails with 403."""
    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }

    # Mock get_client_ip to return an IP not in the allowlist
    with patch(
        "app.domains.security.pki_router.get_client_ip",
        return_value="198.51.100.42",
    ):
        resp = await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content="mock cert content",
            headers=headers,
        )
        assert resp.status_code == 403


@pytest.mark.asyncio
async def test_pki_upload_invalid_identifier(async_client: AsyncClient):
    """Test uploading certificate with invalid identifier fails with 400."""
    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }
    resp = await async_client.put(
        "/api/v1/certificates/unauthorized-identifier/certificate",
        content="mock cert content",
        headers=headers,
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_pki_successful_workflow(async_client: AsyncClient, tmp_path):
    """Test full upload, validation, commit, and download workflow with valid certs."""
    cert_pem, key_pem = generate_test_cert_and_key()

    headers_publisher = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }
    router_token = settings.PKI_ROUTER_TOKENS.get_secret_value().split(",", 1)[0]
    headers_router = {"Authorization": f"Bearer {router_token}"}

    # Force use of tmp_path for test isolation
    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        # 1. Upload certificate
        resp = await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content=cert_pem,
            headers=headers_publisher,
        )
        assert resp.status_code == 200

        # 2. Upload private key
        resp = await async_client.put(
            "/api/v1/certificates/hotspot-politala/private-key",
            content=key_pem,
            headers=headers_publisher,
        )
        assert resp.status_code == 200

        # 3. Commit
        resp = await async_client.post(
            "/api/v1/certificates/hotspot-politala/commit",
            headers=headers_publisher,
        )
        assert resp.status_code == 200
        manifest = resp.json()["manifest"]
        assert manifest["id"] == "hotspot-politala"
        assert manifest["hostname"] == "hotspot.politala.ac.id"

        # 4. Download manifest
        resp_dl = await async_client.get(
            "/api/v1/pki/hotspot-politala/manifest.json",
            headers=headers_router,
        )
        assert resp_dl.status_code == 200
        assert resp_dl.json()["fingerprint_sha256"] == manifest["fingerprint_sha256"]

        # 5. Download certificate using legacy well-known endpoint
        resp_cert = await async_client.get(
            "/.well-known/pki/acc.crt",
            headers=headers_router,
        )
        assert resp_cert.status_code == 200
        assert resp_cert.text == cert_pem


@pytest.mark.asyncio
async def test_pki_validation_expired_cert(async_client: AsyncClient, tmp_path):
    """Test commit validation fails for an expired certificate."""
    cert_pem, key_pem = generate_test_cert_and_key(valid_days=-10)  # expired

    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }

    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content=cert_pem,
            headers=headers,
        )
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/private-key",
            content=key_pem,
            headers=headers,
        )
        resp = await async_client.post(
            "/api/v1/certificates/hotspot-politala/commit",
            headers=headers,
        )
        assert resp.status_code == 422
        assert "expired" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pki_validation_invalid_san(async_client: AsyncClient, tmp_path):
    """Test commit validation fails if SAN is not hotspot.politala.ac.id."""
    cert_pem, key_pem = generate_test_cert_and_key(san="invalid.politala.ac.id")

    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }

    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content=cert_pem,
            headers=headers,
        )
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/private-key",
            content=key_pem,
            headers=headers,
        )
        resp = await async_client.post(
            "/api/v1/certificates/hotspot-politala/commit",
            headers=headers,
        )
        assert resp.status_code == 422
        assert "san verification failed" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pki_validation_key_mismatch(async_client: AsyncClient, tmp_path):
    """Test commit validation fails if private key does not match certificate."""
    cert_pem, key_pem = generate_test_cert_and_key(key_match=False)

    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }

    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content=cert_pem,
            headers=headers,
        )
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/private-key",
            content=key_pem,
            headers=headers,
        )
        resp = await async_client.post(
            "/api/v1/certificates/hotspot-politala/commit",
            headers=headers,
        )
        assert resp.status_code == 422
        assert "keys mismatch check failed" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pki_validation_unencrypted_key(async_client: AsyncClient, tmp_path):
    """Test commit validation fails if private key is not encrypted."""
    cert_pem, key_pem = generate_test_cert_and_key(encrypted=False)

    headers = {
        "Authorization": f"Bearer {settings.PKI_PUBLISHER_TOKEN.get_secret_value()}",
    }

    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/certificate",
            content=cert_pem,
            headers=headers,
        )
        await async_client.put(
            "/api/v1/certificates/hotspot-politala/private-key",
            content=key_pem,
            headers=headers,
        )
        resp = await async_client.post(
            "/api/v1/certificates/hotspot-politala/commit",
            headers=headers,
        )
        assert resp.status_code == 422
        assert "not encrypted" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pki_status_does_not_expose_router_tokens(tmp_path) -> None:
    current_user = SimpleNamespace(admin_role=AdminRole.SUPER_ADMIN)
    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        response = await get_pki_status("hotspot-politala", current_user)

    payload = json.loads(response.body)
    assert "allowed_tokens" not in payload["config"]
    assert payload["config"]["router_token_count"] >= 1
    serialized = response.body.decode()
    for token in settings.PKI_ROUTER_TOKENS.get_secret_value().split(","):
        assert token not in serialized


@pytest.mark.asyncio
async def test_pki_deployed_private_key_is_owner_only(tmp_path) -> None:
    cert_pem, key_pem = generate_test_cert_and_key()
    from app.domains.security.pki_router import _deploy_certificate_files

    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        _deploy_certificate_files(
            "hotspot-politala",
            cert_pem.encode(),
            key_pem.encode(),
        )

    key_path = tmp_path / "hotspot-politala" / "current" / "hotspot.key"
    assert stat.S_IMODE(key_path.stat().st_mode) == 0o600


def test_pki_sync_log_handles_concurrent_router_pulls(tmp_path) -> None:
    router_ips = [f"192.0.2.{index}" for index in range(1, 9)]
    with patch.object(settings, "PKI_DATA_DIR", str(tmp_path)):
        with ThreadPoolExecutor(max_workers=4) as executor:
            list(
                executor.map(
                    lambda router_ip: record_sync_log(
                        "hotspot-politala",
                        router_ip,
                        "hotspot.crt",
                    ),
                    router_ips,
                ),
            )

    log_path = tmp_path / "hotspot-politala" / "sync_logs.json"
    payload = json.loads(log_path.read_text())
    assert set(payload) == set(router_ips)
    assert stat.S_IMODE(log_path.stat().st_mode) == 0o600
