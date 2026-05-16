import redis
import json
import os

# Konfigurasi dari .env (Manual untuk mempermudah script mandiri)
REDIS_HOST = '127.0.0.1'
REDIS_PORT = 6379
REDIS_PASSWORD = 'dev_redis_pass_2025'
REDIS_SSL = True

# DB 1 is REDIS_DB_GO (Telemetri State)
r_go = redis.Redis(
    host=REDIS_HOST, 
    port=REDIS_PORT, 
    password=REDIS_PASSWORD, 
    db=1, 
    ssl=REDIS_SSL,
    ssl_cert_reqs=None # Skip cert validation for dev
)

try:
    # DB 1 juga menyimpan nas:meta:{id}
    # Cari semua kunci metadata NAS
    meta_keys = r_go.keys("nas:meta:*")
    print(f"--- ANALISIS TELEMETRI SNMPv3 ---")
    print(f"Ditemukan {len(meta_keys)} metadata NAS di Redis DB 1")

    v3_nas_ids = []
    for key in meta_keys:
        meta = r_go.hgetall(key)
        # Convert bytes to string
        meta = {k.decode(): v.decode() for k, v in meta.items()}
        if meta.get("snmp_version") == "v3":
            nas_id = key.decode().split(":")[-1]
            v3_nas_ids.append((nas_id, meta.get("ip")))

    if not v3_nas_ids:
        print("TIDAK ADA NAS yang terkonfigurasi SNMPv3 di Redis Metadata.")
    else:
        print(f"Ditemukan {len(v3_nas_ids)} NAS dengan SNMPv3:")
        for nid, ip in v3_nas_ids:
            state_key = f"telemetry:nas:{nid}:state"
            state_data = r_go.get(state_key)
            if state_data:
                state = json.loads(state_data)
                status = state.get("status", "unknown")
                cpu = state.get("cpu_percent", 0)
                last_seen = state.get("last_seen", "never")
                print(f"  - ID {nid} ({ip}): Status={status}, CPU={cpu}%, Last Seen={last_seen}")
                if status == "online" or cpu > 0:
                    print(f"    [SUCCESS] Data SNMPv3 berhasil ditarik!")
                else:
                    print(f"    [FAILED] NAS Offline atau polling gagal.")
            else:
                print(f"  - ID {nid} ({ip}): [MISSING] Tidak ada data state di Redis.")
except Exception as e:
    print(f"[ERROR] Gagal terhubung ke Redis: {str(e)}")
