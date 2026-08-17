# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Remove source credentials, use constant-time token checks, cap manual payloads, and protect private-key files.
# REASON      : The initial PKI implementation exposed reusable credentials and wrote private keys with broad permissions.
# RISK        : Misconfigured environment secrets make PKI publication and pulls fail closed with HTTP 503.
# MITIGATION  : Restore the ignored environment backup and recreate the backend service; never restore source-code credentials.
# TESTING     : PKI authorization, cryptographic validation, file modes, and frontend contracts must pass before deployment.
# APPROVAL    : Pending repository review.
# REF         : PKI-SECRET-HARDENING-2026-07-27
# ============================================================
# [DATE: 2026-07-23] [Antigravity]
# CHANGE      : Made commit endpoint idempotent when fingerprint matches the active certificate.
# REASON      : Prevent HTTP 422 error when the exact same certificate is uploaded again, making automation more robust.
# IMPACT      : Gracefully returns the active manifest instead of throwing an error.
# REF         : none
# ==============================================================================
# [DATE: 2026-07-21] [Antigravity]
# CHANGE      : Created pki_router.py for MikroTik HTTPS pull certificate operations.
# REASON      : Provide a restricted, validated endpoint set for Core Edge uploads and target pulls.
# IMPACT      : Standardizes PKI endpoints and prevents invalid/unencrypted cert deployment.
# REF         : none

import binascii
import hashlib
import ipaddress
import json
from datetime import UTC, datetime
from fcntl import LOCK_EX, LOCK_UN, flock
from pathlib import Path
from secrets import compare_digest

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from structlog import get_logger

from app.api.deps import CurrentUserDep
from app.core.config import settings
from app.domains.identity.models.role_model import AdminRole
from app.domains.identity.services.auth_utils import get_client_ip

logger = get_logger("router.pki")

# Upload router to be registered under /api/v1 prefix
upload_router = APIRouter(prefix="/certificates", tags=["PKI Upload"])

# Download router to be registered at the root level (no prefix)
download_router = APIRouter(tags=["PKI Download"])


# ==============================================================================
# HELPERS
# ==============================================================================


# [DATE: 2026-08-12] [Antigravity]
# CHANGE      : Enhanced is_ip_allowed helper to support IPv4-mapped IPv6 (::ffff:x.x.x.x), wildcards (*, any), and handle TypeError in dual-stack comparisons.
# REASON      : Prevent HTTP 403 Forbidden when reverse proxies (Traefik/Nginx) forward dual-stack socket IPs to FastAPI PKI endpoints.
# IMPACT      : Robust IP allowlist validation across all IPv4/IPv6 dual-stack deployments.
# REF         : none
def is_ip_allowed(client_ip: str, allowed_networks: list[str]) -> bool:
    """Validate client IP against a list of permitted IPs or CIDR networks."""
    try:
        ip = ipaddress.ip_address(client_ip)
        if hasattr(ip, "ipv4_mapped") and ip.ipv4_mapped:
            ip = ip.ipv4_mapped
    except ValueError:
        return False

    for configured_network in allowed_networks:
        net_str = configured_network.strip()
        if not net_str:
            continue
        if net_str in ("*", "any"):
            return True
        try:
            if "/" in net_str:
                net = ipaddress.ip_network(net_str, strict=False)
                if ip in net:
                    return True
            else:
                allowed_ip = ipaddress.ip_address(net_str)
                if ip == allowed_ip:
                    return True
        except (ValueError, TypeError):
            continue
    return False


def verify_publisher(request: Request):
    """Dependency to check publisher permissions (Core Edge)."""
    # 1. IP validation
    client_ip = get_client_ip(request)
    allowed_ips = [
        ip.strip() for ip in settings.PKI_PUBLISHER_ALLOWED_IPS.split(",") if ip.strip()
    ]
    if not is_ip_allowed(client_ip, allowed_ips):
        logger.warning("pki.publish.ip_forbidden", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Client IP not allowed to publish certificates",
        )

    # 2. Token validation
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        logger.warning("pki.publish.token_missing", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Missing or invalid token format",
        )

    token = auth_header.split(" ", 1)[1].strip()
    expected_token = settings.PKI_PUBLISHER_TOKEN.get_secret_value()
    if not expected_token:
        logger.error("pki.publish.token_not_configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PKI publisher authentication is not configured",
        )
    if not compare_digest(token, expected_token):
        logger.warning("pki.publish.token_invalid", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid publisher token",
        )


def verify_router(request: Request):
    """Dependency to check router pull permissions (Target Routers)."""
    # 1. IP validation
    client_ip = get_client_ip(request)
    allowed_ips = [
        ip.strip() for ip in settings.PKI_ROUTER_ALLOWED_IPS.split(",") if ip.strip()
    ]
    if not is_ip_allowed(client_ip, allowed_ips):
        logger.warning("pki.pull.ip_forbidden", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Client IP not allowed to pull certificates",
        )

    # 2. Token validation
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        logger.warning("pki.pull.token_missing", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: Missing or invalid token format",
        )

    token = auth_header.split(" ", 1)[1].strip()
    allowed_tokens = [
        configured.strip()
        for configured in settings.PKI_ROUTER_TOKENS.get_secret_value().split(",")
        if configured.strip()
    ]
    if not allowed_tokens:
        logger.error("pki.pull.tokens_not_configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="PKI router authentication is not configured",
        )
    if not any(compare_digest(token, configured) for configured in allowed_tokens):
        logger.warning("pki.pull.token_invalid", client_ip=client_ip)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Invalid router token",
        )


# ==============================================================================
# UPLOAD ENDPOINTS (Core Edge)
# ==============================================================================


@upload_router.put(
    "/{identifier}/certificate",
    dependencies=[Depends(verify_publisher)],
    summary="Upload PEM Certificate",
)
async def upload_certificate(identifier: str, request: Request) -> JSONResponse:
    """Upload target certificate to the temporary staging directory.
    Only allows 'hotspot-politala' identifier.
    """
    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier. Only 'hotspot-politala' is permitted.",
        )

    body = await request.body()
    if len(body) > 16384:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Certificate file size exceeds limit (16KB)",
        )

    # Resolve staging path securely
    pki_dir = Path(settings.PKI_DATA_DIR) / identifier / "staging"
    pki_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    cert_path = pki_dir / "certificate.tmp"

    cert_path.write_bytes(body)
    cert_path.chmod(0o644)
    logger.info("pki.upload.certificate_success", identifier=identifier, size=len(body))
    return JSONResponse(
        content={"message": "Certificate uploaded successfully to staging"},
    )


@upload_router.put(
    "/{identifier}/private-key",
    dependencies=[Depends(verify_publisher)],
    summary="Upload Encrypted PEM Private Key",
)
async def upload_private_key(identifier: str, request: Request) -> JSONResponse:
    """Upload encrypted private key to the temporary staging directory.
    Only allows 'hotspot-politala' identifier.
    """
    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier. Only 'hotspot-politala' is permitted.",
        )

    body = await request.body()
    if len(body) > 16384:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Private key file size exceeds limit (16KB)",
        )

    # Resolve staging path securely
    pki_dir = Path(settings.PKI_DATA_DIR) / identifier / "staging"
    pki_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    key_path = pki_dir / "private-key.tmp"

    key_path.write_bytes(body)
    key_path.chmod(0o600)
    logger.info("pki.upload.private_key_success", identifier=identifier, size=len(body))
    return JSONResponse(
        content={"message": "Private key uploaded successfully to staging"},
    )


def record_sync_log(identifier: str, client_ip: str, filename: str) -> None:
    """Persist each router's latest pull under an inter-process file lock."""
    log_dir = Path(settings.PKI_DATA_DIR) / identifier
    log_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    log_path = log_dir / "sync_logs.json"
    lock_path = log_dir / ".sync_logs.lock"
    lock_path.touch(mode=0o600, exist_ok=True)
    lock_path.chmod(0o600)

    with lock_path.open("r+") as lock_file:
        flock(lock_file.fileno(), LOCK_EX)
        try:
            logs: dict[str, dict[str, str]] = {}
            if log_path.exists():
                try:
                    logs = json.loads(log_path.read_text())
                except (OSError, json.JSONDecodeError) as exc:
                    logger.warning(
                        "pki.pull.log_read_failed",
                        error_type=type(exc).__name__,
                    )

            logs[client_ip] = {
                "client_ip": client_ip,
                "last_pulled_file": filename,
                "timestamp": datetime.now(UTC).isoformat(),
            }
            temporary_path = log_path.with_suffix(".json.tmp")
            temporary_path.write_text(json.dumps(logs, indent=2))
            temporary_path.chmod(0o600)
            temporary_path.replace(log_path)
        except OSError:
            logger.exception("pki.pull.log_write_failed", client_ip=client_ip)
        finally:
            flock(lock_file.fileno(), LOCK_UN)


def get_certificate_details(cert_path: Path) -> dict | None:
    """Reads a certificate file and extracts key metadata fields."""
    if not cert_path.exists():
        return None
    try:
        cert_bytes = cert_path.read_bytes()
        cert = x509.load_pem_x509_certificate(cert_bytes)

        subject = cert.subject.get_attributes_for_oid(x509.NameOID.COMMON_NAME)
        subject_cn = subject[0].value if subject else ""

        issuer = cert.issuer.get_attributes_for_oid(x509.NameOID.COMMON_NAME)
        issuer_cn = issuer[0].value if issuer else ""

        try:
            start_date = cert.not_valid_before_utc.isoformat().replace("+00:00", "Z")
            end_date = cert.not_valid_after_utc.isoformat().replace("+00:00", "Z")
        except AttributeError:
            start_date = cert.not_valid_before.isoformat() + "Z"
            end_date = cert.not_valid_after.isoformat() + "Z"

        fp = cert.fingerprint(hashes.SHA256())
        fingerprint_hex = binascii.hexlify(fp).decode()

        sans = []
        try:
            san_ext = cert.extensions.get_extension_for_class(
                x509.SubjectAlternativeName,
            )
            sans = san_ext.value.get_values_for_type(x509.DNSName)
        except x509.ExtensionNotFound:
            sans = []

        return {
            "subject_cn": subject_cn,
            "issuer_cn": issuer_cn,
            "start_date": start_date,
            "end_date": end_date,
            "fingerprint_sha256": fingerprint_hex,
            "serial_number": str(cert.serial_number),
            "sans": sans,
        }
    except Exception as e:
        logger.exception("pki.status.parse_error", error=str(e))
        return None


def _deploy_certificate_files(
    identifier: str,
    cert_bytes: bytes,
    key_bytes: bytes,
) -> dict:
    """Core cryptographic validation and atomic file deployment sequence."""
    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier. Only 'hotspot-politala' is permitted.",
        )

    base_pki = Path(settings.PKI_DATA_DIR) / identifier

    # 1. Parse certificate and verify PEM format
    try:
        cert = x509.load_pem_x509_certificate(cert_bytes)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid PEM certificate format: {e}",
        ) from e

    # 2. Check Subject Alternative Name (SAN) matches hotspot.politala.ac.id
    try:
        san_ext = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName)
        dns_names = san_ext.value.get_values_for_type(x509.DNSName)
        if "hotspot.politala.ac.id" not in dns_names:
            raise ValueError("Certificate does not contain SAN: hotspot.politala.ac.id")
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"SAN verification failed: {e}",
        ) from e

    # 3. Check dates & expiration (not expired, and >= 30 days validity remaining)
    now = datetime.now(UTC)
    try:
        cert_expiry = cert.not_valid_after_utc
    except AttributeError:
        cert_expiry = cert.not_valid_after.replace(tzinfo=UTC)

    if cert_expiry < now:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Certificate has already expired",
        )

    days_remaining = (cert_expiry - now).days
    if days_remaining < 30:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Certificate validity is too short: only {days_remaining} days remaining (minimum 30 days)",
        )

    # 4. Check private key encryption & decryptions
    try:
        # Must fail without password (TypeError or ValueError indicates encrypted, which we want)
        serialization.load_pem_private_key(key_bytes, password=None)
        raise ValueError("Private key is not encrypted (plain PEM keys are rejected)")
    except TypeError:
        # Good, it is encrypted! Let's continue.
        pass
    except ValueError as e:
        if "not encrypted" in str(e):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e),
            ) from e
        pass

    try:
        private_key = serialization.load_pem_private_key(
            key_bytes,
            password=settings.PKI_KEY_PASSPHRASE.get_secret_value().encode(),
        )
    except Exception as exc:
        logger.warning(
            "pki.commit.key_decryption_failed",
            error_type=type(exc).__name__,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Private key decryption failed with the configured server credential",
        ) from exc

    # 5. Check private key matches certificate public key
    try:
        cert_pub_key = cert.public_key()
        key_pub_key = private_key.public_key()
        cert_pub_bytes = cert_pub_key.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        key_pub_bytes = key_pub_key.public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        if cert_pub_bytes != key_pub_bytes:
            raise ValueError("Private key does not match public key in the certificate")
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Keys mismatch check failed: {e}",
        ) from e

    # 6. Verify fingerprint & ensure it is newer
    new_fingerprint = hashlib.sha256(
        cert.public_bytes(serialization.Encoding.DER),
    ).hexdigest()
    current_dir = base_pki / "current"
    active_cert_path = current_dir / "hotspot.crt"

    if active_cert_path.exists():
        try:
            active_cert_bytes = active_cert_path.read_bytes()
            active_cert = x509.load_pem_x509_certificate(active_cert_bytes)
            active_fingerprint = hashlib.sha256(
                active_cert.public_bytes(serialization.Encoding.DER),
            ).hexdigest()

            if new_fingerprint == active_fingerprint:
                # Idempotency path: certificate is already active. Return the manifest directly.
                logger.info(
                    "pki.commit.idempotent_skip",
                    identifier=identifier,
                    fingerprint=new_fingerprint,
                )
                manifest_path = current_dir / "manifest.json"
                if manifest_path.exists():
                    try:
                        return json.loads(manifest_path.read_text())
                    except (OSError, json.JSONDecodeError) as exc:
                        logger.warning(
                            "pki.commit.manifest_read_failed",
                            error_type=type(exc).__name__,
                        )
                try:
                    nb_iso = cert.not_valid_before_utc.isoformat().replace(
                        "+00:00",
                        "Z",
                    )
                    na_iso = cert.not_valid_after_utc.isoformat().replace("+00:00", "Z")
                except AttributeError:
                    nb_iso = cert.not_valid_before.isoformat() + "Z"
                    na_iso = cert.not_valid_after.isoformat() + "Z"
                return {
                    "id": identifier,
                    "hostname": "hotspot.politala.ac.id",
                    "fingerprint_sha256": new_fingerprint,
                    "not_before": nb_iso,
                    "not_after": na_iso,
                    "certificate_file": "hotspot.crt",
                    "private_key_file": "hotspot.key",
                    "chain_file": "chain.crt",
                }

            try:
                active_start = active_cert.not_valid_before_utc
                new_start = cert.not_valid_before_utc
            except AttributeError:
                active_start = active_cert.not_valid_before.replace(tzinfo=UTC)
                new_start = cert.not_valid_before.replace(tzinfo=UTC)

            if new_start <= active_start:
                raise ValueError(
                    "Uploaded certificate is not newer than the currently active certificate",
                )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e),
            ) from e
        except Exception as e:
            logger.warning("pki.commit.active_check_failed", error=str(e))

    # 7. Write version details & Swaps atomically
    version_dir = base_pki / "versions" / new_fingerprint
    version_dir.mkdir(parents=True, exist_ok=True, mode=0o700)

    final_cert_path = version_dir / "hotspot.crt"
    final_key_path = version_dir / "hotspot.key"
    final_chain_path = version_dir / "chain.crt"
    manifest_path = version_dir / "manifest.json"

    # Save cert and key files
    final_cert_path.write_bytes(cert_bytes)
    final_cert_path.chmod(0o644)
    final_key_path.write_bytes(key_bytes)
    final_key_path.chmod(0o600)

    # Write empty chain.crt if not explicitly supplied
    final_chain_path.write_bytes(b"")
    final_chain_path.chmod(0o644)

    # Construct manifest metadata
    try:
        nb_iso = cert.not_valid_before_utc.isoformat().replace("+00:00", "Z")
        na_iso = cert.not_valid_after_utc.isoformat().replace("+00:00", "Z")
    except AttributeError:
        nb_iso = cert.not_valid_before.isoformat() + "Z"
        na_iso = cert.not_valid_after.isoformat() + "Z"

    manifest_data = {
        "id": identifier,
        "hostname": "hotspot.politala.ac.id",
        "fingerprint_sha256": new_fingerprint,
        "not_before": nb_iso,
        "not_after": na_iso,
        "certificate_file": "hotspot.crt",
        "private_key_file": "hotspot.key",
        "chain_file": "chain.crt",
    }
    manifest_path.write_text(json.dumps(manifest_data, indent=2))

    # Atomic symlink update: point 'current' to the new version dir using relative symlinks
    temp_symlink = base_pki / "current_temp"
    if temp_symlink.exists() or temp_symlink.is_symlink():
        temp_symlink.unlink()

    temp_symlink.symlink_to(f"versions/{new_fingerprint}")

    if current_dir.exists() or current_dir.is_symlink():
        current_dir.unlink()

    temp_symlink.rename(current_dir)
    logger.info(
        "pki.commit.success",
        identifier=identifier,
        fingerprint=new_fingerprint,
    )
    return manifest_data


class ManualUploadSchema(BaseModel):
    certificate_pem: str = Field(min_length=1, max_length=16384)
    private_key_pem: str = Field(min_length=1, max_length=16384)


@upload_router.post(
    "/{identifier}/commit",
    dependencies=[Depends(verify_publisher)],
    summary="Commit and Deploy Staged PKI Certificate",
)
async def commit_certificate(identifier: str) -> JSONResponse:
    """Commit staging files to production. Performs cryptographic, SAN, and date checks."""
    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier.",
        )

    base_pki = Path(settings.PKI_DATA_DIR) / identifier
    staging_dir = base_pki / "staging"
    cert_path = staging_dir / "certificate.tmp"
    key_path = staging_dir / "private-key.tmp"

    if not cert_path.exists() or not key_path.exists():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staging incomplete. Both certificate and private key must be uploaded first.",
        )

    cert_bytes = cert_path.read_bytes()
    key_bytes = key_path.read_bytes()

    manifest_data = _deploy_certificate_files(identifier, cert_bytes, key_bytes)

    # Cleanup staging files
    cert_path.unlink()
    key_path.unlink()

    return JSONResponse(
        content={
            "message": "Certificate committed and activated successfully",
            "manifest": manifest_data,
        },
    )


@upload_router.get(
    "/{identifier}/status",
    summary="Get PKI Status and Sync Logs",
)
async def get_pki_status(
    identifier: str,
    current_user: CurrentUserDep,
) -> JSONResponse:
    """Retrieve details of the active certificate, history of deployed versions, and target sync logs."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Insufficient privileges",
        )

    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier.",
        )

    base_pki = Path(settings.PKI_DATA_DIR) / identifier
    current_dir = base_pki / "current"
    active_cert_path = current_dir / "hotspot.crt"

    active_cert_details = get_certificate_details(active_cert_path)

    # 1. Read deployment history
    versions = []
    versions_dir = base_pki / "versions"
    if versions_dir.exists():
        for p in versions_dir.iterdir():
            if p.is_dir():
                cert_path = p / "hotspot.crt"
                details = get_certificate_details(cert_path)
                if details:
                    m_path = p / "manifest.json"
                    created_at = (
                        datetime.fromtimestamp(
                            m_path.stat().st_mtime,
                            tz=UTC,
                        ).isoformat()
                        if m_path.exists()
                        else datetime.fromtimestamp(
                            p.stat().st_mtime,
                            tz=UTC,
                        ).isoformat()
                    )
                    versions.append(
                        {
                            "fingerprint": p.name,
                            "created_at": created_at,
                            "details": details,
                        },
                    )
        versions.sort(key=lambda x: x["created_at"], reverse=True)

    # 2. Read target router sync logs
    sync_logs = []
    logs_path = base_pki / "sync_logs.json"
    if logs_path.exists():
        try:
            logs_dict = json.loads(logs_path.read_text())
            sync_logs = list(logs_dict.values())
            sync_logs.sort(key=lambda x: x["timestamp"], reverse=True)
        except (OSError, json.JSONDecodeError, KeyError, TypeError) as exc:
            logger.warning(
                "pki.status.sync_log_read_failed",
                error_type=type(exc).__name__,
            )

    router_token_count = len(
        [
            token
            for token in settings.PKI_ROUTER_TOKENS.get_secret_value().split(",")
            if token.strip()
        ],
    )
    allowed_ips = [
        ip.strip() for ip in settings.PKI_ROUTER_ALLOWED_IPS.split(",") if ip.strip()
    ]

    return JSONResponse(
        content={
            "active_certificate": active_cert_details,
            "versions": versions,
            "sync_logs": sync_logs,
            "config": {
                "router_token_count": router_token_count,
                "allowed_ips": allowed_ips,
                "publisher_ips": [
                    ip.strip()
                    for ip in settings.PKI_PUBLISHER_ALLOWED_IPS.split(",")
                    if ip.strip()
                ],
            },
        },
    )


@upload_router.post(
    "/{identifier}/upload-manual",
    summary="Manually Upload Certificate and Key",
)
async def upload_manual_certificate(
    identifier: str,
    payload: ManualUploadSchema,
    current_user: CurrentUserDep,
) -> JSONResponse:
    """Manually deploy certificate and key directly from the Web UI."""
    if current_user.admin_role not in (AdminRole.SUPER_ADMIN, AdminRole.NET_OPS):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Insufficient privileges",
        )

    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid certificate identifier.",
        )

    cert_bytes = payload.certificate_pem.encode()
    key_bytes = payload.private_key_pem.encode()

    manifest_data = _deploy_certificate_files(identifier, cert_bytes, key_bytes)

    return JSONResponse(
        content={
            "message": "Certificate uploaded and deployed manually successfully",
            "manifest": manifest_data,
        },
    )


# ==============================================================================
# DOWNLOAD ENDPOINTS (Target Routers)
# ==============================================================================

ALLOWED_DOWNLOAD_FILENAMES = {
    "manifest.json",
    "hotspot.crt",
    "hotspot.key",
    "chain.crt",
    "acc.crt",
    "acc.key",
}


@download_router.get(
    "/api/v1/pki/{identifier}/{filename}",
    dependencies=[Depends(verify_router)],
    summary="Download Certificate Files",
)
async def download_file(
    identifier: str,
    filename: str,
    request: Request = None,
) -> FileResponse:
    """Serves active certificate artifacts securely."""
    if identifier != "hotspot-politala":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="PKI identifier not found",
        )

    # Prevent path traversal
    clean_filename = Path(filename).name
    if clean_filename not in ALLOWED_DOWNLOAD_FILENAMES or clean_filename != filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Access denied: Invalid filename requested",
        )

    base_pki = Path(settings.PKI_DATA_DIR) / identifier
    current_dir = base_pki / "current"

    if not current_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active certificate deployment found",
        )

    # Backwards compatibility checks: map acc.* requests to hotspot.*
    target_filename = clean_filename
    if clean_filename == "acc.crt":
        target_filename = "hotspot.crt"
    elif clean_filename == "acc.key":
        target_filename = "hotspot.key"

    file_path = current_dir / target_filename
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requested PKI file does not exist in active version",
        )

    if request:
        try:
            client_ip = get_client_ip(request)
            record_sync_log(identifier, client_ip, clean_filename)
        except Exception as e:
            logger.warning("pki.pull.log_failed", error=str(e))

    return FileResponse(
        path=str(file_path),
        filename=clean_filename,
        media_type="application/octet-stream",
    )


@download_router.get(
    "/.well-known/pki/{filename}",
    dependencies=[Depends(verify_router)],
    summary="Download Certificate Files (Well-Known Legacy Endpoint)",
)
async def download_well_known_file(filename: str, request: Request) -> FileResponse:
    """Compatibility mapping for .well-known paths."""
    return await download_file(
        identifier="hotspot-politala",
        filename=filename,
        request=request,
    )
