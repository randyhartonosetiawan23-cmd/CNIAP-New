# NAS Rust Telemetry Cutover

DATE: 2026-05-21  
CHANGE: Implementasi fase awal integrasi SNMP Rust, flow aggregate NetFlow/IPFIX per NAS, DNS telemetry, dan surface frontend NAS.  
REASON: Rust menjadi data-plane telemetry utama, sementara backend tetap menguasai RBAC, kontrak API, persistence orchestration, dan frontend gateway.  
IMPACT: NAS list/detail, SNMP interface discovery, flow aggregate attribution, DNS resolver path staging, TimescaleDB/Redis/Rust collector boundaries.  
REF: NAS-RUST-TELEMETRY-CUTOVER

DATE: 2026-05-26
CHANGE: Tambah stability controls untuk Rust SNMP poller, Redis state contract canonical, batch backend overlay, dan refresh-aware NAS detail.
REASON: Implementasi menyeluruh perlu rollback-safe, tidak N+1 Redis, tidak menulis sample palsu, dan jelas membedakan ICMP latency dari SNMP poll duration.
IMPACT: Rust SNMP poll loop, Redis `telemetry:nas:{id}:state`, `NasRead`, NAS table/detail, queue publish gating, staging validation.
REF: NAS-RUST-SNMP-STABILITY

DATE: 2026-05-31
CHANGE: Pisahkan ownership Redis NAS per channel di DB0, batasi ICMP fan-out, turunkan SNMP menjadi heartbeat 300 detik, dan pisahkan publish NATS dari RabbitMQ legacy.
REASON: Lingkungan penelitian dengan resource terbatas membutuhkan write amplification rendah, bounded concurrency, Redis Cluster-compatible namespace, dan telemetry tanpa nilai buatan.
IMPACT: Rust SNMP/ICMP/accounting/flow paths, backend batch overlay, NATS fan-out, frontend NAS channel badges.
REF: NAS-RESOURCE-OPTIMIZATION

## Batas Fase Ini

- DEV/staging only. Tidak ada langkah deploy production di dokumen ini.
- Rust menguasai runtime SNMP telemetry, SNMP interface probe, NetFlow/IPFIX health counters, flow attribution, dan DNS syslog telemetry.
- FastAPI menguasai NAS registry, credential boundary, RBAC, typed read models, persistence hasil discovery, dan response error eksplisit.
- Frontend NAS mengonsumsi channel state yang sudah dinormalisasi: `snmp`, `icmp`, `flow`, `dns`, dan `radius`.
- DNS resolver tetap service khusus. Rust tidak menjadi recursive resolver.

## Implementasi yang Masuk

- Backend NAS read model punya telemetry channel state dan endpoint flow summary per NAS.
- NAS interface discovery sekarang memanggil Rust IF-MIB probe lalu hanya menyimpan interface baru setelah probe sukses.
- Flow aggregate TimescaleDB punya `device_id` dan indeks NAS/time untuk read path NAS-first.
- Rust collector metrics menampilkan unknown exporter, template miss, invalid IPFIX packet, flow queue drop, DNS parse/drop/write failure, dan SNMP poll error.
- Frontend NAS table menampilkan protocol badges; detail modal memuat channel state, Rust discovery action, flow summary, dan link ke traffic drilldown.
- Backend source selection tersedia lewat `NAS_SNMP_TELEMETRY_SOURCE=rust|go_legacy`; default adalah `rust`.
- Rust SNMP poller dapat dikendalikan lewat `SNMP_POLLER_ENABLED`, `SNMP_POLLER_INTERVAL_SECS`, `SNMP_MAX_CONCURRENT_TARGETS`, `SNMP_REQUEST_TIMEOUT_MS`, dan `SNMP_REQUEST_RETRIES`; default heartbeat adalah `300s`.
- Rust ICMP pinger memakai `PING_INTERVAL_SECS` default `30s` dan `PING_MAX_CONCURRENT_TARGETS` default `16`; write `device_status` hanya saat status berubah atau heartbeat `300s`.
- Jalur telemetry NAS memakai satu bus aktif: NATS untuk `telemetry.nas.*`, sementara `SNMP_RABBITMQ_TELEMETRY_ENABLED=false` dan `RABBITMQ_TELEMETRY_CONSUMER_ENABLED=false` menjaga RabbitMQ telemetry tetap legacy/disabled by default.
- Redis DB0 canonical dipisah per writer: `cniap:nas:{<id>}:snmp`, `:icmp`, `:flow`, `:radius`, dan `cniap:nas:lookup:ip:<ip>`. Backend masih membaca `telemetry:nas:{id}:state` sebagai fallback sementara.
- Startup backend DEV menjalankan reconcile lookup-only untuk `cniap:nas:lookup:ip:<ip>` agar NAS lama ikut teratribusi tanpa menulis ulang telemetry, metadata SNMP, atau memanggil RPC eksternal.
- Reconcile Redis penuh hanya menginisialisasi state legacy bila key belum ada; sample realtime tidak lagi ditimpa nilai nol sintetis.
- Nilai OID yang tidak tersedia tetap `null`; trap hanya menyimpan fakta teramati dan tidak menyuntikkan CPU/memory/speed/latency palsu.

## Risk Document

| Risiko | Dampak | Kontrol fase awal |
| --- | --- | --- |
| SNMP credential terbaca di jalur yang salah | Secret exposure dan lateral movement | Backend tetap pemilik config; Rust probe memakai DB credential path internal; jangan log community/auth/privacy password. |
| UDP collector disalahgunakan atau dibanjiri | Queue pressure, packet drop, DB overload | Batasi exposure jaringan collector, amati counter drop/invalid/template miss, staging load test sebelum production. |
| NetFlow/IPFIX double ingest | Traffic count ganda dan false analytics | Satu flow aggregate contract setelah parser; validasi exporter port dan packet counters per listener. |
| Redis/Timescale degraded | Channel status kosong/stale dan query gagal | Backend mengembalikan unknown/degraded state eksplisit; raw hot-path dipisah dari aggregate read-path. |
| DNS resolver routing regresi | Client DNS latency/outage | Resolver routing diubah di staging dulu; rollback NAS/router DNS upstream ke jalur existing. |
| Rust-only SNMP cutover mengubah frontend status | Operator salah membaca status | Source display di NAS detail menyebut Rust; sakelar source backend tersedia untuk rollback staging. |
| Redis state contract berubah | NAS table/detail salah membaca freshness atau metric kosong | Contract additive; field lama tetap ada; backend batch overlay fallback ke DB/legacy source. |
| Queue publish pada poll gagal menyegarkan `last_seen` palsu | Stale SNMP tidak terlihat | Rust hanya publish queue saat sample valid; poll gagal hanya update Redis `reason`. |
| Zabbix schema/OID kosong | SNMP poller tidak punya OID yang dapat dipoll | Redis reason `snmp_oid_schema_missing`; staging wajib sync Zabbix schema sebelum cutover. |
| `device_id=0` pada exporter tidak teratribusi | NAS flow summary kosong | Unknown exporter counter harus naik; perbaiki NAS mapping sebelum production. |

## Rollback Plan

1. Set `NAS_SNMP_TELEMETRY_SOURCE=go_legacy` hanya bila staging perlu kembali membaca cache SNMP legacy. Kembalikan ke `rust` setelah collector valid.
2. Set `SNMP_POLLER_ENABLED=false` untuk menghentikan Rust SNMP poller tanpa mengubah kode; frontend tetap memakai fallback `is_online`, `is_snmp_active`, dan `traffic_*`.
3. Keep `SNMP_RABBITMQ_TELEMETRY_ENABLED=false` dan `RABBITMQ_TELEMETRY_CONSUMER_ENABLED=false` untuk mencegah duplicate NAS telemetry delivery selama rollback.
4. Disable Rust SNMP/interface discovery route exposure at gateway or stop Rust collector feature in DEV/staging if probe pressure is unsafe. Existing NAS interface configs remain persisted.
5. Revert frontend protocol badges/flow drilldown change if operator view must return to the previous NAS surface while backend contracts stay additive.
6. Revert resolver routing on NAS/RouterOS to the existing upstream before changing resolver config again.
7. For database rollback, run downgrade for `2026_05_21_nas_flow_device_id` only if NAS flow summaries are not in use. Forward-compatible fallback is safer because `device_id` defaults to `0` for older writes.

## Staging Validation

1. SNMP: sample MikroTik/NAS with v2c and v3, validate poll state, timeout/auth error visibility, Redis DB0 channel keys dan legacy `telemetry:nas:{id}:state/schema` fallback, and Rust IF-MIB discovery success/failure without overwriting existing monitoring config.
2. NetFlow/IPFIX: validate v5, v9 template lifecycle, IPFIX template lifecycle, unknown exporter counters, aggregate attribution, and one NAS flow summary against sampled traffic.
3. DNS: run clients through the chosen resolver cache, verify latency/cache hit metrics, keep NAS/client DNS forensic logs visible in Rust/backend/frontend.
4. UI: validate `/radius/nas` table badges, NAS detail overview/interfaces/analytics/DNS tabs, traffic drilldown query context, stale/no-data/error states.
5. Pressure: exercise packet bursts and dependency outages; counters for queue drop, parser failure, Redis/DB degraded response, and SNMP error must remain visible.

## DNS Resolver Baseline

`deployment/config/unbound/unbound.conf` is a DEV/staging baseline for a dedicated validating cache. It intentionally does not add a production image/version or RouterOS routing change.

- [NEEDS VERIFICATION] Bind the runtime DNSSEC trust anchor path expected by the selected Unbound package or container image.
- [NEEDS VERIFICATION] Confirm campus ACL ranges, upstream recursion policy, resolver egress firewall policy, and resolver metrics endpoint before production.
- Keep client-level DNS attribution from NAS/syslog telemetry. Do not replace it with aggregate resolver logs alone.

## Open Verification

- [NEEDS VERIFICATION] Real exporters support the intended SNMP versions, NetFlow/IPFIX formats, DNS logging format, sampling, and ports.
- [NEEDS VERIFICATION] Inventory remaining Go/Zabbix SNMP consumers before removal beyond the NAS list/detail runtime read path.
- [NEEDS VERIFICATION] Validate Timescale retention/compression and flow indexes against staging volume before production sizing.
- [NEEDS VERIFICATION] Implement and validate the Rust IF-counter delta writer before treating `nas_interface_telemetry` analytics as active.
- [NEEDS VERIFICATION] Validate Redis Cluster client wiring in staging; DB0 namespace compatibility is implemented, but DEV compose still runs standalone Redis.
- [NEEDS VERIFICATION] Before any non-DEV rollout, explicitly migrate `deployment/environments/prod/rust_engine.env` and the Helm Rust deployment from DB `/2` to DB0; they remain unchanged because this implementation is DEV-only.
