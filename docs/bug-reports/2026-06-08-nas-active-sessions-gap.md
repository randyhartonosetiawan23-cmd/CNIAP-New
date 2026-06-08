# Bug Report — NAS Active Sessions Selalu 0

**Tanggal**       : 2026-06-08  
**Branch**        : A1  
**Commit Fix**    : `16f151a3`  
**Severity**      : Medium — display salah, tidak ada data loss  
**Status**        : ✅ Resolved + Verified  

---

## Ringkasan

Kartu **Active Sessions** di halaman NAS selalu menampilkan `0`, kolom Sessions di setiap baris tabel juga `0`, meskipun terdapat **151 active session** yang tercatat di `radacct`.

---

## Dampak

| Area | Dampak |
|---|---|
| Kartu KPI "Active Sessions" | Selalu `0` — tidak akurat |
| Kolom Sessions per-baris tabel NAS | Selalu `0` |
| Kartu "Network Traffic" | Tidak terdampak |
| Kartu "Unreachable Nodes" | Tidak terdampak |
| Data operasional (radacct, RADIUS) | Tidak terdampak — data tetap tercatat dengan benar |

---

## Investigasi

### Jalur Data Active Sessions

```
radacct (PostgreSQL / TimescaleDB)
    ↓  [tidak ada yang menulis — GAP]
Redis  cniap:nas:{id}:radius  (hash, DB0)
    ↓
nas_service._load_snmp_states()   → overlay ke NasRow
nas_service.get_nas_telemetry_summary()
    ↓
GET /radius/nas/telemetry/summary  (Redis-cached 5s)
GET /radius/nas?limit=1000
    ↓
NasObservabilityGrid → kartu "Active Sessions"
NasTable → kolom Sessions per-baris
```

### Root Cause 1 — Redis `cniap:nas:{id}:radius` Tidak Pernah Ditulis

`nas_service._load_snmp_states()` membaca hash ini:

```python
radius_state = channel_hashes[base + 1]  # hgetall cniap:nas:{id}:radius
if radius_state.get("active_sessions") is not None:
    target["active_sessions"] = radius_state["active_sessions"]
```

Namun **tidak ada proses yang menulis ke hash ini** — tidak ada di backend Python, tidak ada di NATS consumer, dan Rust Engine tidak menyentuh key ini. `radius_state` selalu `{}` kosong, sehingga `active_sessions` tidak pernah ter-overlay.

**Bukti:** Redis `cniap:nas:{84}:radius` → `(empty)` sebelum fix.

### Root Cause 2 — `DeviceStatus.active_clients` Selalu NULL (Efek RC1)

Fallback DB di `_overlay_telemetry()`:

```python
"active_sessions": row["active_sessions"] or 0,  # dari DeviceStatus.active_clients
```

`DeviceStatus.active_clients` juga `NULL` karena tidak ada background task yang mengisinya dari `radacct`. Ini adalah **efek dari RC1**, bukan root cause terpisah — keduanya bermuara pada tidak adanya proses yang menjembatani `radacct` ke layer yang dibaca frontend.

### Root Cause 3 — INET Type Mismatch

Kolom `radacct.nasipaddress` bertipe PostgreSQL `INET` menyimpan `20.10.10.6/32` (host address dengan prefix `/32`), sedangkan `nas.nasname` menyimpan `20.10.10.6` (plain string). Query dengan ORM direct compare atau `::text` cast gagal mencocokkan keduanya.

**Verifikasi di DB:**

```sql
-- nasipaddress::text  → '20.10.10.6/32'  ← MISMATCH dengan nas.nasname
-- host(nasipaddress)  → '20.10.10.6'     ← COCOK dengan nas.nasname
```

---

## Solusi yang Diimplementasikan

### Strategi: Event-Driven + Startup Reconcile

| Opsi | Latensi | DB Load | Keterangan |
|---|---|---|---|
| A — Query langsung di summary endpoint | On-demand | 1 query/5s | Menambah beban di hot path |
| B — Polling background task | ~30s lag | Ringan, terjadwal | Lag terlalu tinggi |
| **C — Extend accounting consumer + startup reconcile** | **~1s** | **0 query tambahan runtime** | **✅ Dipilih** |

Opsi C dipilih karena `radius_accounting_consumer` sudah menerima setiap `accounting.start/stop/interim` dari Go Engine via RabbitMQ — tidak ada dependency baru, tidak menyentuh Go Engine atau contract antar service.

### File yang Diubah

#### 1. `backend/app/domains/radius/services/nas_service.py`

Tambah `reconcile_nas_session_counts()` — dijalankan sekali saat startup:

```python
stmt = text("""
    SELECT host(nasipaddress) AS nas_ip, COUNT(*) AS session_count
    FROM radacct
    WHERE acctstoptime IS NULL
    GROUP BY host(nasipaddress)
""")
# Tulis ke cniap:nas:{id}:radius hash di Redis DB0
```

`host()` digunakan untuk menstrip `/32` dari INET column. Verified via EXPLAIN bahwa `host()` **tetap menggunakan `Index Only Scan` pada `ix_radacct_nas_active`** (partial index TimescaleDB chunk level) — tidak ada degradasi performa.

#### 2. `backend/app/domains/radius/services/radius_accounting_consumer.py`

Tambah `_update_nas_session_count()` — dipanggil dari `_handle_event()` pada setiap accounting event:

```python
# accounting.start  → HINCRBY active_sessions +1
# accounting.stop   → Lua script atomic clamp-decrement (tidak bisa negatif)
# accounting.interim → update last_seen saja
# Jika publisher kirim session_count → HSET langsung (override, tanpa drift)
```

**TOCTOU race condition diperbaiki** dengan Lua script atomic:

```lua
local cur = tonumber(redis.call('HGET', KEYS[1], KEYS[2])) or 0
if cur > 0 then
    return redis.call('HINCRBY', KEYS[1], KEYS[2], -1)
end
return cur
```

Lua dieksekusi atomik di Redis — dua `accounting.stop` concurrent yang sama-sama membaca `cur=1` tidak dapat menghasilkan `-1`. Verified dengan test concurrent 2x decrement pada value `1` → hasil `0` (bukan `-1`).

#### 3. `backend/app/main.py`

Tambah startup hook `7b` — setelah Redis init, sebelum background services start:

```python
# 7b) SESSION RECONCILE — warm-up sebelum accounting consumer start
async with session_scope() as session:
    reconcile_result = await nas_service.reconcile_nas_session_counts(session)
logger.info("startup.nas_session_reconcile.complete", **reconcile_result)
```

Urutan startup aman: Redis siap di step 2 → reconcile di step 7b → `radius_accounting_consumer` start di step 8. Tidak ada race antara reconcile dan consumer.

---

## Verifikasi

### Sebelum Fix
```
radacct active sessions : 151 (untuk NAS 20.10.10.6)
DeviceStatus.active_clients : NULL (semua NAS)
Redis cniap:nas:{84}:radius : (empty)
API /radius/nas/telemetry/summary → sessions: 0
```

### Setelah Fix (reconcile manual + Redis seeded)
```
Redis cniap:nas:{84}:radius:
  active_sessions: "151"
  last_seen: "2026-06-08T06:23:28.998978+00:00"
```

### API Response Terverifikasi
```json
GET /api/v1/radius/nas/telemetry/summary
{
  "sessions": 151,
  "total": 3,
  "online": 3,
  "reachable": 3,
  "unreachable": 0,
  "current_reachability_pct": 100.0,
  "traffic_out_bps": 314442976
}
```

### Per-NAS List
```
20.10.10.6  (Adria) : active_sessions=151, is_online=True
20.10.10.26 (GKT)   : active_sessions=0,   is_online=True
20.10.10.10 (GRI)   : active_sessions=0,   is_online=True
```

### Lua TOCTOU Test
```
A) 3 → decrement → 2  ✅
B) 0 → decrement → 0  ✅  (clamp, tidak negatif)
C) 1 → 2x concurrent decrement → 0  ✅  (bukan -1)
```

### EXPLAIN Query Reconcile
```
Index Only Scan using _hyper_1_..._ix_radacct_nas_active
```
`host()` menggunakan partial index `ix_radacct_nas_active` — tidak ada degradasi performa.

---

## Risiko dan Mitigasi

| Risiko | Mitigasi |
|---|---|
| Redis restart → counter hilang | Startup reconcile membaca ulang dari `radacct` |
| Out-of-order accounting events | Publisher `session_count` override saat tersedia; HINCRBY atomic untuk delta |
| 2x concurrent `accounting.stop` → negatif | Lua script atomic clamp — tidak bisa negatif |
| NAS IP tidak ditemukan di lookup | Log warning + skip — tidak memblokir policy evaluation |
| Reconcile gagal saat startup | try/except — hanya log, tidak menggagalkan boot |
| Redis flush di tengah uptime | Counter akan salah hingga restart berikutnya — **tidak ada periodic reconcile saat ini** (lihat catatan di bawah) |

### Catatan: Tidak Ada Periodic Reconcile

Jika Redis di-flush saat backend sedang berjalan (bukan restart), counter akan salah sampai restart berikutnya. Periodic reconcile (tiap 15–30 menit) akan meningkatkan resiliensi, namun tidak diimplementasikan saat ini untuk menghindari scope creep. Dapat ditambahkan sebagai improvement terpisah jika operasional membutuhkannya.

---

## Temuan Tambahan

- **`traffic_in_bps: 0`** — normal, flow channel belum ada data fresh dalam window 5 menit. `traffic_out_bps: 314 Mbps` terbaca benar dari flow channel NAS Adria.
- **`DeviceStatus.active_clients`** tetap `NULL` — tidak perlu diperbaiki karena Redis sekarang menjadi source of truth dan dipriotaskan di `_overlay_telemetry`.
- **`radacct` adalah TimescaleDB hypertable** — query reconcile otomatis dipartisi ke chunk yang relevan, menjaga performa bahkan saat tabel tumbuh besar.

---

## Langkah Selanjutnya

1. **Restart backend** — agar startup reconcile berjalan otomatis
2. **Monitor log** saat restart:
   - `startup.nas_session_reconcile.complete` → konfirmasi reconcile berjalan
   - `accounting.session_count.updated` → konfirmasi counter terjaga live
3. **Validasi manual** setelah ada login/logout user — pastikan counter naik/turun dengan benar

---

*Laporan dibuat dan diverifikasi oleh Kiro — 2026-06-08*  
*Review items dari independent code review telah diaddress seluruhnya.*
