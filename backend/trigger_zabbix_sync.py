
import asyncio
import uuid

from app.common.schemas.messages_schema import ZabbixHostSpec, ZabbixSyncRequest
from app.core.messaging import send_to_go_engine


async def trigger_zabbix_sync() -> None:
    # 20.10.10.26 details
    host_spec = ZabbixHostSpec(
        host="20.10.10.26",
        name="20.10.10.26",
        ip="20.10.10.26",
        port=161,
        community="public",
        snmp_version="v3",
        snmp_security_name="cniap_user",
        snmp_auth_protocol=1,
        snmp_auth_password="auth_password_decrypted",
        snmp_priv_protocol=1,
        snmp_priv_password="priv_password_decrypted",
        groups=["NAS", "MikroTik"],
        templates=["Template Net Network Generic Device SNMP"],
    )

    request = ZabbixSyncRequest(
        request_id=str(uuid.uuid4()),
        action="sync_hosts",
        hosts=[host_spec],
    )

    # Send to go.zabbix.sync
    await send_to_go_engine(queue="go.zabbix.sync", message=request)
    print("Triggered Zabbix sync for 20.10.10.26")


if __name__ == "__main__":
    asyncio.run(trigger_zabbix_sync())
