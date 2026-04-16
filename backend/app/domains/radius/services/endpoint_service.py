
from typing import TYPE_CHECKING, Any

from sqlalchemy import select
from structlog import get_logger

from app.domains.radius.models import NetworkEndpoint
from app.domains.radius.schemas.endpoint import EndpointCreate, EndpointUpdate
from app.services.base import CRUDBase

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.endpoint")


class EndpointService(CRUDBase[NetworkEndpoint, EndpointCreate, EndpointUpdate]):
    """
    Service layer untuk NetworkEndpoint (IoT / MAB bypass / perangkat non-user).

    Tambahan di atas CRUDBase:
    - get_by_mac: lookup cepat berdasarkan MAC address (auto-normalize).
    - list_by_nas: daftar endpoint yang biasanya nongkrong di NAS tertentu.
    - list_by_site: daftar endpoint di Site/Gedung tertentu.

    Catatan:
    - Normalisasi MAC di sini harus konsisten dengan schema Pydantic (EndpointBase).
    - Unik MAC sebaiknya dijaga di level DB (unique constraint), dan service ini
      hanya bantu validasi / lookup yang nyaman.
    """

    # ------------------------------------------------------------------
    # Helper internal untuk normalisasi MAC (mirror dari schema)
    # ------------------------------------------------------------------
    @staticmethod
    def _normalize_mac(mac: str) -> str:
        """
        Normalisasi MAC:
        - Hilangkan '-', ':', '.'
        - Uppercase
        - Validasi 12 hex char
        - Simpan sebagai 'AA:BB:CC:DD:EE:FF'

        Dipakai untuk ensure lookup konsisten meskipun input user
        masih dalam format 'aa-bb-cc-dd-ee-ff' dsb.
        """
        clean = mac.replace("-", "").replace(":", "").replace(".", "").strip().upper()
        if len(clean) != 12:
            msg = "Format MAC Address tidak valid (harus 12 karakter hex)."
            raise ValueError(msg)

        try:
            int(clean, 16)
        except ValueError as exc:
            msg = "MAC Address harus berupa karakter heksadesimal."
            raise ValueError(msg) from exc

        return ":".join(clean[i : i + 2] for i in range(0, 12, 2))

    # ------------------------------------------------------------------
    # Lookup helpers
    # ------------------------------------------------------------------
    async def get_by_mac(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> NetworkEndpoint | None:
        """
        Ambil satu endpoint berdasarkan MAC address.

        - Input boleh dalam format bebas (aa-bb-cc-dd-ee-ff, aabb.ccdd.eeff, dsb.)
        - Akan dinormalisasi dulu ke AA:BB:CC:DD:EE:FF sebelum query DB.
        """
        normalized = self._normalize_mac(mac_address)

        stmt = select(NetworkEndpoint).where(
            NetworkEndpoint.mac_address == normalized,
        )
        res = await session.execute(stmt)
        endpoint = res.scalars().first()

        logger.info(
            "endpoint.get_by_mac",
            mac_input=mac_address,
            mac_normalized=normalized,
            found=endpoint is not None,
        )
        return endpoint

    async def list_by_nas(
        self,
        session: AsyncSession,
        nas_id: int,
    ) -> list[NetworkEndpoint]:
        """
        Ambil semua endpoint yang terhubung ke NAS tertentu.

        Catatan:
        - Field `nas_id` biasanya opsional (endpoint bisa roaming / pindah),
          jadi list ini *bukan* kebenaran mutlak, lebih ke "home NAS" / preferensi.
        """
        stmt = select(NetworkEndpoint).where(NetworkEndpoint.nas_id == nas_id)
        res = await session.execute(stmt)
        endpoints = list(res.scalars().all())

        logger.info(
            "endpoint.list_by_nas",
            nas_id=nas_id,
            count=len(endpoints),
        )
        return endpoints

    async def list_by_site(
        self,
        session: AsyncSession,
        site_id: int,
    ) -> list[NetworkEndpoint]:
        """
        Ambil semua endpoint yang di-tag ke Site/Gedung tertentu.
        """
        stmt = select(NetworkEndpoint).where(NetworkEndpoint.site_id == site_id)
        res = await session.execute(stmt)
        endpoints = list(res.scalars().all())

        logger.info(
            "endpoint.list_by_site",
            site_id=site_id,
            count=len(endpoints),
        )
        return endpoints

    # ------------------------------------------------------------------
    # Override CREATE dengan guard tambahan (opsional tapi berguna)
    # ------------------------------------------------------------------
    async def create(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        obj_in: EndpointCreate,
        created_by: str | None = None,
    ) -> NetworkEndpoint:
        """
        Create endpoint baru dengan guard:
        - Pastikan MAC belum dipakai endpoint lain (prevent duplikat).
        - Logging event tanpa bocorkan hal sensitif lain.
        """
        # Schema sudah menormalisasi mac_address,
        # tapi untuk jaga-jaga, kita pakai helper yang sama dengan lookup.
        normalized_mac = self._normalize_mac(obj_in.mac_address)

        existing = await self.get_by_mac(session, normalized_mac)
        if existing is not None:
            msg = f"Endpoint dengan MAC {normalized_mac} sudah terdaftar (id={existing.id})."
            raise ValueError(
                msg,
            )

        logger.info(
            "endpoint.create.request",
            mac_address=normalized_mac,
            hostname=obj_in.hostname,
            device_type=obj_in.device_type,
            site_id=obj_in.site_id,
            nas_id=obj_in.nas_id,
            created_by=created_by,
        )

        # Delegasi ke CRUDBase (akan handle created_by + error handling)
        endpoint = await super().create(
            session,
            obj_in=obj_in,
            created_by=created_by,
        )

        logger.info(
            "endpoint.create.success",
            id=endpoint.id,
            mac_address=endpoint.mac_address,
        )
        return endpoint

    # ------------------------------------------------------------------
    # Override UPDATE (opsional: jaga uniqueness saat MAC diubah)
    # ------------------------------------------------------------------
    async def update(  # type: ignore[override]
        self,
        session: AsyncSession,
        *,
        db_obj: NetworkEndpoint,
        obj_in: EndpointUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> NetworkEndpoint:
        """
        Update endpoint dengan guard tambahan:
        - Jika MAC address diubah → cek apakah sudah dipakai endpoint lain.
        """
        if isinstance(obj_in, dict):
            payload = obj_in
        else:
            payload = obj_in.model_dump(exclude_unset=True)

        new_mac_raw = payload.get("mac_address")
        normalized_mac: str | None = None

        if new_mac_raw:
            normalized_mac = self._normalize_mac(new_mac_raw)
            # Kalau beda dengan existing, cek duplikat
            if normalized_mac != db_obj.mac_address:
                existing = await self.get_by_mac(session, normalized_mac)
                if existing is not None and existing.id != db_obj.id:
                    msg = f"Endpoint dengan MAC {normalized_mac} sudah terdaftar (id={existing.id})."
                    raise ValueError(
                        msg,
                    )
            # Pastikan yang dikirim ke CRUDBase sudah normal
            payload["mac_address"] = normalized_mac

        endpoint = await super().update(
            session,
            db_obj=db_obj,
            obj_in=payload,
            updated_by=updated_by,
        )

        if normalized_mac:
            logger.info(
                "endpoint.mac_changed",
                id=endpoint.id,
                old_mac=db_obj.mac_address,
                new_mac=endpoint.mac_address,
                updated_by=updated_by,
            )

        return endpoint


endpoint_service = EndpointService(NetworkEndpoint)
