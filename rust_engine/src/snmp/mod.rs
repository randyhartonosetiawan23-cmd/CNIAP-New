// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                             ║
// ║  Secure SDLC • Zero Trust Architecture • Rust Engine                         ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

// [2026-05-12] engineer@sistem.id
// CHANGE  : Introduced deep minimal-I/O native SNMP Subsystem incorporating HDD Protection Shield and Trap Debounce Guard.
// REASON  : Extreme optimization targeting mechanical HDD / flash constraints: enforces strict state deduplication and memory-buffered debouncing to ensure database IO wait remains flatlined even during high-frequency SNMP trap storms.
// IMPACT  : main.rs, persistent TimescaleDB layer, queue publishing channels.

use bytes::Bytes;
use dashmap::DashMap;
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tokio::net::UdpSocket;
use tracing::{error, info, warn};

use crate::cache::{CacheClient, LocalCache};
use crate::models::{InterfaceMetric, OidSchemaItem};
use crate::security::credential_manager::SharedCredentialManager;

pub mod v3;

pub mod trapper;
use trapper::{TrapperData, ZabbixTrapper};

/// Static hardware metrics for Asset Heartbeat monitoring.
/// Enforces flatline memory footprints without high-frequency bandwidth bloat.
#[derive(Debug, Clone, Serialize)]
pub struct AssetHeartbeatMetrics {
    pub nas_id: Option<String>,
    pub nas_ip: String,
    pub uptime_seconds: u64,
    pub cpu_temperature: Option<i32>,
    pub storage_total_bytes: Option<u64>,
    pub storage_used_bytes: Option<u64>,
    pub link_status_up: bool,
    pub last_polled_timestamp: u64,
}

/// Core state container shared across the SNMP Subsystem
#[derive(Debug, Clone)]
pub struct SnmpEngineState {
    pub asset_metrics: Arc<DashMap<String, AssetHeartbeatMetrics>>,
    // [HDD OPTIMIZATION] Tracks when an asset last flushed to disk/queue to enforce sparse checkpointing
    #[allow(dead_code)]
    pub last_flushed_time: Arc<DashMap<String, Instant>>,
    // [DEBOUNCE SHIELD] Tracks trap arrival instants to throttle disk write bursts
    pub trap_debounce_guard: Arc<DashMap<String, Instant>>,
}

/// Target NAS device for SNMP polling.
#[derive(Debug, Clone)]
pub struct NasTarget {
    pub id: i32,
    pub ip: String,
    pub addr: String,
    pub short_name: String,
    pub community: String,
    pub snmp_version: String,
    pub mac: String,
    pub model: String,
    pub fw: String,
    pub vendor: String,
    pub security_name: Option<String>,
    pub auth_protocol: Option<String>,
    pub auth_password: Option<String>,
    pub priv_protocol: Option<String>,
    pub priv_password: Option<String>,
}

// [2026-05-21] Codex
// CHANGE  : Add Rust-owned IF-MIB discovery read model for NAS interface onboarding.
// REASON  : Backend discovery now persists live Rust discovery results instead of
//           returning a placeholder or relying on Go/Zabbix poller state.
// IMPACT  : Rust SNMP API, NAS interface monitoring config, NAS detail UI.
// REF     : NAS-RUST-INTERFACE-DISCOVERY
#[derive(Debug, Clone, Serialize)]
pub struct DiscoveredInterface {
    pub interface_index: i32,
    pub interface_name: String,
    pub interface_alias: Option<String>,
    pub if_speed_bps: Option<i64>,
}

#[derive(sqlx::FromRow)]
struct DiscoveryTarget {
    nasname: String,
    snmp_port: Option<i32>,
    community: Option<String>,
    snmp_version: Option<String>,
    snmp_security_name: Option<String>,
    snmp_auth_protocol: Option<String>,
    snmp_auth_password: Option<String>,
    snmp_priv_protocol: Option<String>,
    snmp_priv_password: Option<String>,
}

#[derive(Debug, Clone)]
struct MonitoredInterfaceConfig {
    interface_index: i32,
    interface_name: String,
    interface_alias: Option<String>,
    vlan_id: Option<i32>,
    if_speed_bps: Option<i64>,
    monitor_bandwidth: bool,
    monitor_errors: bool,
    monitor_discards: bool,
}

#[derive(Debug, Clone)]
struct InterfacePollTarget {
    target: NasTarget,
    interfaces: Vec<MonitoredInterfaceConfig>,
}

#[derive(Debug, Clone, sqlx::FromRow)]
struct OidCatalogRow {
    oid: String,
    zabbix_key: Option<String>,
    #[allow(dead_code)]
    metric_name: String,
    #[allow(dead_code)]
    data_type: String,
}

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Model bounded HOST-RESOURCES-MIB memory/storage discovery.
// REASON      : hrStorage indices are device-owned table indices; treating the
//               MikroTik RAM index as disk storage produced false telemetry.
// RISK        : Adds one bounded type walk and one batched value GET per asset
//               heartbeat cycle.
// MITIGATION  : Limit table results/candidates, keep the existing target
//               semaphore, and wrap the complete discovery in a hard timeout.
// TESTING     : Unit aggregation/classification tests plus live CCR2116 canary.
// APPROVAL    : Architecture reviewer requested aggregate FixedDisk semantics.
// REF         : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
// ============================================================
const HR_STORAGE_TYPE_ROOT: &str = "1.3.6.1.2.1.25.2.3.1.2";
const HR_STORAGE_MAX_WALK_RESULTS: usize = 32;
const HR_STORAGE_MAX_CANDIDATES: usize = 16;

#[derive(Debug, Clone, Copy, Eq, Hash, PartialEq)]
enum HrStorageKind {
    Memory,
    FixedDisk,
}

#[derive(Debug, Clone, Copy)]
struct HrStorageCandidate {
    index: i32,
    kind: HrStorageKind,
}

#[derive(Debug, Clone, Copy)]
struct HrStorageRawSample {
    kind: HrStorageKind,
    allocation_unit_bytes: Option<u64>,
    total_units: Option<u64>,
    used_units: Option<u64>,
}

#[derive(Debug, Clone, Default)]
struct HrStorageMetrics {
    memory_type_present: bool,
    fixed_disk_type_present: bool,
    memory_total_bytes: Option<u64>,
    memory_used_bytes: Option<u64>,
    storage_total_bytes: Option<u64>,
    storage_used_bytes: Option<u64>,
}

impl HrStorageMetrics {
    fn memory_percent(&self) -> Option<f64> {
        metric_percent(self.memory_used_bytes, self.memory_total_bytes)
    }

    fn storage_percent(&self) -> Option<f64> {
        metric_percent(self.storage_used_bytes, self.storage_total_bytes)
    }
}

static INTERFACE_TARGET_CACHE: OnceLock<LocalCache<String, Vec<InterfacePollTarget>>> =
    OnceLock::new();
static OID_CATALOG_CACHE: OnceLock<LocalCache<String, Vec<OidCatalogRow>>> = OnceLock::new();
// [2026-06-06] Codex
// CHANGE  : Add a parsed OID batch cache keyed by (nas_id, vendor).
// REASON  : The previous implementation rebuilt the same Vec<String> of
//           cleaned OIDs and the same HashMap<String, OidCatalogRow>
//           lookup on every poll cycle, paying an extract_oids parse
//           and one row.clone() per extracted OID.
// IMPACT  : On cache hit, no extract_oids work and no per-OID row clone
//           are performed. The batch itself is held behind Arc so a hit
//           is a refcount bump.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
static PARSED_OID_BATCH_CACHE: OnceLock<LocalCache<String, Arc<ParsedOidBatch>>> = OnceLock::new();

/// Pre-parsed OID batch: unique cleaned OIDs and cleaned-OID -> rows
/// lookup map. Multiple catalog rows can share a scalar OID, so the lookup
/// stores all exact rows instead of allowing HashMap overwrite.
#[derive(Debug, Clone)]
struct ParsedOidBatch {
    clean_oids: Vec<String>,
    clean_oid_to_rows: HashMap<String, Vec<OidCatalogRow>>,
}

// [2026-06-06] Codex
// CHANGE  : Keep interface poll targets on a short refresh window so DEV can pick up new nas_interface_monitoring rows without a restart.
// REASON  : The rollout now depends on adding interface rows incrementally; a bounded cache window preserves DB pressure while removing the restart requirement.
// IMPACT  : rust_engine SNMP interface polling only; no public API or schema change.
// REF     : obsidian/09-Operations-Ops/10_SLO_and_Runbooks/dev-service-stability-and-rollout.md
const INTERFACE_TARGET_CACHE_TTL_SECS: u64 = 120;

fn get_interface_target_cache() -> &'static LocalCache<String, Vec<InterfacePollTarget>> {
    INTERFACE_TARGET_CACHE.get_or_init(|| LocalCache::new(INTERFACE_TARGET_CACHE_TTL_SECS))
}

fn get_oid_catalog_cache() -> &'static LocalCache<String, Vec<OidCatalogRow>> {
    OID_CATALOG_CACHE.get_or_init(|| LocalCache::new(900))
}

// [2026-06-06] Codex
// CHANGE  : Accessor for the parsed OID batch cache with the same TTL
//           as the underlying catalog cache (900s).
// REASON  : Match the catalog cache lifetime so the parsed batch never
//           outlives its source rows.
// IMPACT  : One cache lookup per poll cycle on top of the catalog
//           cache lookup; bounded by the same TTL.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
fn get_parsed_oid_batch_cache() -> &'static LocalCache<String, Arc<ParsedOidBatch>> {
    PARSED_OID_BATCH_CACHE.get_or_init(|| LocalCache::new(900))
}

#[derive(Debug, Clone)]
struct InterfaceCounterSample {
    interface_index: i32,
    name: String,
    alias: Option<String>,
    vlan_id: Option<i32>,
    speed_bps: Option<i64>,
    monitor_bandwidth: bool,
    oper_status: Option<String>,
    admin_status: Option<String>,
    in_octets: Option<u64>,
    out_octets: Option<u64>,
    in_packets: Option<u64>,
    out_packets: Option<u64>,
    errors_in: Option<u64>,
    errors_out: Option<u64>,
    discards_in: Option<u64>,
    discards_out: Option<u64>,
    octet_counter_bits: u8,
    packet_counter_bits: u8,
}

impl InterfaceCounterSample {
    fn from_config(config: &MonitoredInterfaceConfig) -> Self {
        Self {
            interface_index: config.interface_index,
            name: config.interface_name.clone(),
            alias: config.interface_alias.clone(),
            vlan_id: config.vlan_id,
            speed_bps: config.if_speed_bps,
            monitor_bandwidth: config.monitor_bandwidth,
            oper_status: None,
            admin_status: None,
            in_octets: None,
            out_octets: None,
            in_packets: None,
            out_packets: None,
            errors_in: None,
            errors_out: None,
            discards_in: None,
            discards_out: None,
            octet_counter_bits: 32,
            packet_counter_bits: 32,
        }
    }
}

#[derive(Debug, Clone)]
struct InterfaceCounterBaseline {
    observed_at: chrono::DateTime<chrono::Utc>,
    in_octets: u64,
    out_octets: u64,
    in_packets: Option<u64>,
    out_packets: Option<u64>,
    errors_in: Option<u64>,
    errors_out: Option<u64>,
    discards_in: Option<u64>,
    discards_out: Option<u64>,
    octet_counter_bits: u8,
    packet_counter_bits: u8,
}

#[derive(Debug, Clone)]
struct InterfaceTelemetryRow {
    nas_id: i32,
    interface_index: i32,
    vlan_id: Option<i32>,
    observed_at: chrono::DateTime<chrono::Utc>,
    throughput_in_bps: Option<i64>,
    throughput_out_bps: Option<i64>,
    packets_in_per_sec: Option<i64>,
    packets_out_per_sec: Option<i64>,
    errors_in: Option<i64>,
    errors_out: Option<i64>,
    error_rate_in_pct: Option<f64>,
    error_rate_out_pct: Option<f64>,
    discards_in: Option<i64>,
    discards_out: Option<i64>,
    discard_rate_in_pct: Option<f64>,
    discard_rate_out_pct: Option<f64>,
    bandwidth_utilization_pct: Option<f64>,
    if_in_octets: Option<i64>,
    if_out_octets: Option<i64>,
    if_in_packets: Option<i64>,
    if_out_packets: Option<i64>,
}

#[derive(Debug, Clone, Copy, Eq, PartialEq, Hash)]
enum InterfaceOidField {
    OperStatus,
    AdminStatus,
    HighSpeed,
    Speed32,
    InOctets64,
    OutOctets64,
    InOctets32,
    OutOctets32,
    InPackets64,
    OutPackets64,
    InPackets32,
    OutPackets32,
    InErrors,
    OutErrors,
    InDiscards,
    OutDiscards,
}

#[derive(sqlx::FromRow)]
struct InterfaceTargetRow {
    id: i32,
    nasname: String,
    shortname: Option<String>,
    community: Option<String>,
    snmp_version: Option<String>,
    snmp_port: Option<i32>,
    snmp_security_name: Option<String>,
    snmp_auth_protocol: Option<String>,
    snmp_auth_password: Option<String>,
    snmp_priv_protocol: Option<String>,
    snmp_priv_password: Option<String>,
    model: Option<String>,
    vendor: Option<String>,
    management_mac: Option<String>,
    firmware_version: Option<String>,
    interface_index: i32,
    interface_name: Option<String>,
    interface_alias: Option<String>,
    vlan_id: Option<i32>,
    if_speed_bps: Option<i64>,
    monitor_bandwidth: bool,
    monitor_errors: bool,
    monitor_discards: bool,
}

pub async fn discover_interfaces(
    pool: &sqlx::PgPool,
    nas_id: i32,
) -> Result<Vec<DiscoveredInterface>, String> {
    use async_snmp::{Client, oid};

    let target = sqlx::query_as::<_, DiscoveryTarget>(
        r#"
        SELECT nasname, snmp_port, community, snmp_version,
               snmp_security_name, snmp_auth_protocol, snmp_auth_password,
               snmp_priv_protocol, snmp_priv_password
        FROM nas
        WHERE id = $1 AND is_deleted = false AND is_enabled = true
        "#,
    )
    .bind(nas_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| format!("failed to load NAS discovery target: {}", e))?
    .ok_or_else(|| "NAS discovery target is unavailable".to_string())?;

    let auth = discovery_auth(&target)?;
    let target_addr = format!("{}:{}", target.nasname, target.snmp_port.unwrap_or(161));
    let client = Client::builder(target_addr, auth)
        .timeout(Duration::from_secs(3))
        .connect()
        .await
        .map_err(|e| format!("failed to connect to SNMP target: {}", e))?;

    let descriptions = client
        .walk(oid!(1, 3, 6, 1, 2, 1, 2, 2, 1, 2))
        .map_err(|e| format!("failed to start ifDescr walk: {}", e))?
        .collect()
        .await
        .map_err(|e| format!("failed to walk ifDescr: {}", e))?;
    let aliases = client
        .walk(oid!(1, 3, 6, 1, 2, 1, 31, 1, 1, 1, 18))
        .map_err(|e| format!("failed to start ifAlias walk: {}", e))?
        .collect()
        .await
        .map_err(|e| format!("failed to walk ifAlias: {}", e))?;
    let high_speeds = client
        .walk(oid!(1, 3, 6, 1, 2, 1, 31, 1, 1, 1, 15))
        .map_err(|e| format!("failed to start ifHighSpeed walk: {}", e))?
        .collect()
        .await
        .map_err(|e| format!("failed to walk ifHighSpeed: {}", e))?;
    let speeds = client
        .walk(oid!(1, 3, 6, 1, 2, 1, 2, 2, 1, 5))
        .map_err(|e| format!("failed to start ifSpeed walk: {}", e))?
        .collect()
        .await
        .map_err(|e| format!("failed to walk ifSpeed: {}", e))?;

    let mut interfaces = BTreeMap::<i32, DiscoveredInterface>::new();
    for varbind in descriptions {
        if let Some(index) = discovery_oid_index(&varbind.oid.to_string(), "1.3.6.1.2.1.2.2.1.2") {
            let name = discovery_value_string(&varbind.value);
            if !name.is_empty() {
                interfaces.insert(
                    index,
                    DiscoveredInterface {
                        interface_index: index,
                        interface_name: name,
                        interface_alias: None,
                        if_speed_bps: None,
                    },
                );
            }
        }
    }

    for varbind in aliases {
        if let Some(index) =
            discovery_oid_index(&varbind.oid.to_string(), "1.3.6.1.2.1.31.1.1.1.18")
        {
            if let Some(interface) = interfaces.get_mut(&index) {
                let alias = discovery_value_string(&varbind.value);
                if !alias.is_empty() {
                    interface.interface_alias = Some(alias);
                }
            }
        }
    }

    for varbind in high_speeds {
        if let Some(index) =
            discovery_oid_index(&varbind.oid.to_string(), "1.3.6.1.2.1.31.1.1.1.15")
        {
            if let Some(interface) = interfaces.get_mut(&index) {
                interface.if_speed_bps = discovery_value_u64(&varbind.value)
                    .filter(|speed| *speed > 0)
                    .map(|speed| speed.saturating_mul(1_000_000) as i64);
            }
        }
    }

    for varbind in speeds {
        if let Some(index) = discovery_oid_index(&varbind.oid.to_string(), "1.3.6.1.2.1.2.2.1.5") {
            if let Some(interface) = interfaces.get_mut(&index) {
                if interface.if_speed_bps.is_none() {
                    interface.if_speed_bps = discovery_value_u64(&varbind.value)
                        .filter(|speed| *speed > 0)
                        .map(|speed| speed as i64);
                }
            }
        }
    }

    Ok(interfaces.into_values().collect())
}

fn discovery_auth(target: &DiscoveryTarget) -> Result<async_snmp::Auth, String> {
    use async_snmp::{Auth, AuthProtocol, PrivProtocol};

    match target
        .snmp_version
        .as_deref()
        .unwrap_or("v2c")
        .to_ascii_lowercase()
        .as_str()
    {
        "v1" | "1" => Ok(Auth::v1(
            target
                .community
                .clone()
                .unwrap_or_else(|| "public".to_string()),
        )),
        "v3" | "3" => {
            let user = target
                .snmp_security_name
                .as_deref()
                .ok_or_else(|| "SNMPv3 security name is missing".to_string())?;
            let auth_password = target
                .snmp_auth_password
                .as_deref()
                .ok_or_else(|| "SNMPv3 authentication password is missing".to_string())?;
            let priv_password = target
                .snmp_priv_password
                .as_deref()
                .ok_or_else(|| "SNMPv3 privacy password is missing".to_string())?;
            let auth_protocol = match target
                .snmp_auth_protocol
                .as_deref()
                .unwrap_or("sha256")
                .to_ascii_lowercase()
                .as_str()
            {
                "md5" => AuthProtocol::Md5,
                "sha" | "sha1" | "sha-1" => AuthProtocol::Sha1,
                "sha224" => AuthProtocol::Sha224,
                "sha384" => AuthProtocol::Sha384,
                "sha512" => AuthProtocol::Sha512,
                _ => AuthProtocol::Sha256,
            };
            let priv_protocol = match target
                .snmp_priv_protocol
                .as_deref()
                .unwrap_or("aes128")
                .to_ascii_lowercase()
                .as_str()
            {
                "des" => PrivProtocol::Des,
                "3des" | "des3" => PrivProtocol::Des3,
                "aes192" | "aes-192" => PrivProtocol::Aes192,
                "aes256" | "aes-256" => PrivProtocol::Aes256,
                _ => PrivProtocol::Aes128,
            };
            Ok(Auth::usm(user)
                .auth(auth_protocol, auth_password)
                .privacy(priv_protocol, priv_password)
                .into())
        },
        _ => Ok(Auth::v2c(
            target
                .community
                .clone()
                .unwrap_or_else(|| "public".to_string()),
        )),
    }
}

fn discovery_oid_index(oid: &str, prefix: &str) -> Option<i32> {
    oid.trim_start_matches('.')
        .strip_prefix(prefix)?
        .trim_start_matches('.')
        .split('.')
        .next()?
        .parse()
        .ok()
}

fn discovery_value_string(value: &async_snmp::Value) -> String {
    value
        .as_str()
        .map(ToString::to_string)
        .unwrap_or_else(|| match value {
            async_snmp::Value::OctetString(bytes) => {
                String::from_utf8_lossy(bytes.as_ref()).to_string()
            },
            _ => format!("{:?}", value),
        })
}

fn discovery_value_u64(value: &async_snmp::Value) -> Option<u64> {
    match value {
        async_snmp::Value::Integer(v) => (*v).try_into().ok(),
        async_snmp::Value::Counter32(v) | async_snmp::Value::Gauge32(v) => Some((*v).into()),
        async_snmp::Value::Counter64(v) => Some(*v),
        _ => None,
    }
}

fn async_snmp_auth_for_target(target: &NasTarget) -> async_snmp::Auth {
    use async_snmp::{
        Auth,
        v3::{AuthProtocol, PrivProtocol},
    };

    match target.snmp_version.to_ascii_lowercase().as_str() {
        "v1" | "1" => Auth::v1(target.community.clone()),
        "v3" | "3" => {
            let user = target.security_name.as_deref().unwrap_or_default();
            let auth_password = target.auth_password.as_deref().unwrap_or_default();
            let priv_password = target.priv_password.as_deref().unwrap_or_default();
            let auth_protocol = match target
                .auth_protocol
                .as_deref()
                .unwrap_or("sha256")
                .to_ascii_lowercase()
                .as_str()
            {
                "md5" => AuthProtocol::Md5,
                "sha" | "sha1" | "sha-1" => AuthProtocol::Sha1,
                "sha224" => AuthProtocol::Sha224,
                "sha384" => AuthProtocol::Sha384,
                "sha512" => AuthProtocol::Sha512,
                _ => AuthProtocol::Sha256,
            };
            let priv_protocol = match target
                .priv_protocol
                .as_deref()
                .unwrap_or("aes128")
                .to_ascii_lowercase()
                .as_str()
            {
                "des" => PrivProtocol::Des,
                "3des" | "des3" => PrivProtocol::Des3,
                "aes192" | "aes-192" => PrivProtocol::Aes192,
                "aes256" | "aes-256" => PrivProtocol::Aes256,
                _ => PrivProtocol::Aes128,
            };
            Auth::usm(user)
                .auth(auth_protocol, auth_password)
                .privacy(priv_protocol, priv_password)
                .into()
        },
        _ => Auth::v2c(target.community.clone()),
    }
}

fn snmp_value_i32(value: &async_snmp::Value) -> Option<i32> {
    match value {
        async_snmp::Value::Integer(v) => Some(*v),
        async_snmp::Value::Counter32(v) | async_snmp::Value::Gauge32(v) => i32::try_from(*v).ok(),
        async_snmp::Value::Counter64(v) => i32::try_from(*v).ok(),
        _ => None,
    }
}

fn normalized_oid(oid: &str) -> &str {
    oid.trim().trim_start_matches('.')
}

fn hr_storage_kind_from_type_oid(type_oid: &str) -> Option<HrStorageKind> {
    match normalized_oid(type_oid) {
        "1.3.6.1.2.1.25.2.1.2" => Some(HrStorageKind::Memory),
        "1.3.6.1.2.1.25.2.1.4" => Some(HrStorageKind::FixedDisk),
        _ => None,
    }
}

fn metric_percent(used: Option<u64>, total: Option<u64>) -> Option<f64> {
    used.zip(total)
        .filter(|(used_bytes, total_bytes)| *total_bytes > 0 && used_bytes <= total_bytes)
        .map(|(used_bytes, total_bytes)| (used_bytes as f64 / total_bytes as f64) * 100.0)
}

fn aggregate_hr_storage_kind(
    samples: &[HrStorageRawSample],
    kind: HrStorageKind,
) -> (bool, Option<u64>, Option<u64>) {
    let mut present = false;
    let mut total_bytes = 0_u128;
    let mut used_bytes = 0_u128;

    for sample in samples.iter().filter(|sample| sample.kind == kind) {
        present = true;
        let (Some(allocation_unit), Some(total_units), Some(used_units)) = (
            sample.allocation_unit_bytes,
            sample.total_units,
            sample.used_units,
        ) else {
            return (true, None, None);
        };
        if allocation_unit == 0 || used_units > total_units {
            return (true, None, None);
        }
        total_bytes = match total_bytes
            .checked_add(u128::from(total_units).saturating_mul(u128::from(allocation_unit)))
        {
            Some(value) => value,
            None => return (true, None, None),
        };
        used_bytes = match used_bytes
            .checked_add(u128::from(used_units).saturating_mul(u128::from(allocation_unit)))
        {
            Some(value) => value,
            None => return (true, None, None),
        };
    }

    if !present {
        return (false, None, None);
    }

    match (u64::try_from(total_bytes), u64::try_from(used_bytes)) {
        (Ok(total), Ok(used)) => (true, Some(total), Some(used)),
        _ => (true, None, None),
    }
}

fn aggregate_hr_storage_samples(samples: &[HrStorageRawSample]) -> HrStorageMetrics {
    let (memory_type_present, memory_total_bytes, memory_used_bytes) =
        aggregate_hr_storage_kind(samples, HrStorageKind::Memory);
    let (fixed_disk_type_present, storage_total_bytes, storage_used_bytes) =
        aggregate_hr_storage_kind(samples, HrStorageKind::FixedDisk);

    HrStorageMetrics {
        memory_type_present,
        fixed_disk_type_present,
        memory_total_bytes,
        memory_used_bytes,
        storage_total_bytes,
        storage_used_bytes,
    }
}

fn validate_hr_storage_walk_size(row_count: usize) -> Result<(), String> {
    if row_count > HR_STORAGE_MAX_WALK_RESULTS {
        return Err("hrStorageType walk reached safety limit".to_string());
    }
    Ok(())
}

async fn poll_hr_storage_metrics(
    target: &NasTarget,
    request_timeout: Duration,
) -> Result<HrStorageMetrics, String> {
    use async_snmp::{Client, Value};

    let type_root = HR_STORAGE_TYPE_ROOT
        .parse()
        .map_err(|error| format!("invalid hrStorageType OID: {}", error))?;
    let client = Client::builder(&target.addr, async_snmp_auth_for_target(target))
        .timeout(request_timeout)
        .max_oids_per_request(16)
        .max_walk_results(HR_STORAGE_MAX_WALK_RESULTS + 1)
        .connect()
        .await
        .map_err(|error| format!("hrStorage client connect failed: {}", error))?;
    let type_rows = client
        .walk(type_root)
        .map_err(|error| format!("hrStorageType walk start failed: {}", error))?
        .collect()
        .await
        .map_err(|error| format!("hrStorageType walk failed: {}", error))?;
    validate_hr_storage_walk_size(type_rows.len())?;

    let mut candidates = Vec::new();
    let mut seen_candidates = HashSet::new();
    for varbind in type_rows {
        let Some(index) = discovery_oid_index(&varbind.oid.to_string(), HR_STORAGE_TYPE_ROOT)
        else {
            continue;
        };
        let Value::ObjectIdentifier(type_oid) = &varbind.value else {
            continue;
        };
        let Some(kind) = hr_storage_kind_from_type_oid(&type_oid.to_string()) else {
            continue;
        };
        if seen_candidates.insert((index, kind)) {
            candidates.push(HrStorageCandidate { index, kind });
        }
    }
    if candidates.len() > HR_STORAGE_MAX_CANDIDATES {
        return Err("hrStorage candidate count reached safety limit".to_string());
    }
    if candidates.is_empty() {
        return Ok(HrStorageMetrics::default());
    }

    let mut value_oids = Vec::with_capacity(candidates.len() * 3);
    for candidate in &candidates {
        for column in [4, 5, 6] {
            let oid = format!("1.3.6.1.2.1.25.2.3.1.{}.{}", column, candidate.index)
                .parse()
                .map_err(|error| format!("invalid hrStorage value OID: {}", error))?;
            value_oids.push(oid);
        }
    }
    let value_rows = client
        .get_many(&value_oids)
        .await
        .map_err(|error| format!("hrStorage value poll failed: {}", error))?;
    let values: HashMap<String, u64> = value_rows
        .into_iter()
        .filter_map(|varbind| {
            discovery_value_u64(&varbind.value)
                .map(|value| (normalized_oid(&varbind.oid.to_string()).to_string(), value))
        })
        .collect();
    let samples: Vec<HrStorageRawSample> = candidates
        .into_iter()
        .map(|candidate| HrStorageRawSample {
            kind: candidate.kind,
            allocation_unit_bytes: values
                .get(&format!("1.3.6.1.2.1.25.2.3.1.4.{}", candidate.index))
                .copied(),
            total_units: values
                .get(&format!("1.3.6.1.2.1.25.2.3.1.5.{}", candidate.index))
                .copied(),
            used_units: values
                .get(&format!("1.3.6.1.2.1.25.2.3.1.6.{}", candidate.index))
                .copied(),
        })
        .collect();

    Ok(aggregate_hr_storage_samples(&samples))
}

fn interface_status_label(code: i32) -> String {
    match code {
        1 => "up",
        2 => "down",
        3 => "testing",
        4 => "unknown",
        5 => "dormant",
        6 => "not_present",
        7 => "lower_layer_down",
        _ => "unknown",
    }
    .to_string()
}

fn push_interface_oid(
    parsed_oids: &mut Vec<async_snmp::Oid>,
    oid_lookup: &mut HashMap<String, (i32, InterfaceOidField)>,
    base_oid: &str,
    interface_index: i32,
    field: InterfaceOidField,
) {
    let oid_string = format!("{}.{}", base_oid, interface_index);
    if let Ok(parsed_oid) = oid_string.parse() {
        oid_lookup.insert(oid_string, (interface_index, field));
        parsed_oids.push(parsed_oid);
    }
}

// [2026-06-01] Codex
// CHANGE  : Bound interface SNMP request batches and honor per-interface bandwidth monitoring.
// REASON  : Dense switches can exceed practical SNMP PDU sizes when every interface OID is sent in one request, and disabled bandwidth probes must not create avoidable device load.
// IMPACT  : Rust interface poller request pressure and monitored-interface accuracy.
// REF     : docs/architecture/inter_service_contracts.md
// [2026-06-06] Codex
// CHANGE  : Reduce interface OID batch size to shorten per-request latency on slower NAS targets.
// REASON  : The DEV log still showed occasional 2s timeouts on interface polls; smaller batches lower the chance of a single oversized request stalling the cycle.
// IMPACT  : SNMP interface polling latency and timeout noise.
// REF     : NAS-RUST-SNMP-STABILITY
const SNMP_INTERFACE_OIDS_PER_REQUEST: usize = 16;
// [2026-06-06] Codex
// CHANGE  : Batch heartbeat OIDs into even smaller requests for slower NAS targets.
// REASON  : The heartbeat poller still hit a single-target timeout when the batch was too large for a slow NAS target.
// IMPACT  : Rust SNMP heartbeat latency and timeout noise; no public API or schema change.
// REF     : NAS-RUST-SNMP-STABILITY
const SNMP_HEARTBEAT_OIDS_PER_REQUEST: usize = 4;
// [2026-07-19] Codex
// CHANGE  : Bound the previous_counters DashMap to prevent unbounded memory growth.
// REASON  : Under high NAS churn (devices added/removed), stale baselines accumulate
//           without eviction. At 115 interfaces the map is small, but a bug or
//           misconfiguration could cause unbounded growth.
// IMPACT  : Rust interface poller memory usage bounded at ~50K entries max.
// REF     : NAS-MEMORY-BOUND-2026-07-19
const MAX_PREVIOUS_COUNTERS: usize = 50_000;

// [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Allow a half-open SNMP recovery probe every ten failed/skipped cycles.
// REASON  : The previous circuit breaker skipped a target forever after five failures.
// IMPACT  : SNMP heartbeat and interface polling recovery after transient outages.
// REF     : NAS-SNMP-CIRCUIT-RECOVERY-2026-07-20
fn should_attempt_after_failures(failure_count: u32) -> bool {
    failure_count < 5 || failure_count % 10 == 0
}

fn push_monitored_interface_oids(
    parsed_oids: &mut Vec<async_snmp::Oid>,
    oid_lookup: &mut HashMap<String, (i32, InterfaceOidField)>,
    interface: &MonitoredInterfaceConfig,
) {
    push_interface_oid(
        parsed_oids,
        oid_lookup,
        "1.3.6.1.2.1.2.2.1.8",
        interface.interface_index,
        InterfaceOidField::OperStatus,
    );
    push_interface_oid(
        parsed_oids,
        oid_lookup,
        "1.3.6.1.2.1.2.2.1.7",
        interface.interface_index,
        InterfaceOidField::AdminStatus,
    );
    if interface.monitor_bandwidth {
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.31.1.1.1.15",
            interface.interface_index,
            InterfaceOidField::HighSpeed,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.5",
            interface.interface_index,
            InterfaceOidField::Speed32,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.31.1.1.1.6",
            interface.interface_index,
            InterfaceOidField::InOctets64,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.31.1.1.1.10",
            interface.interface_index,
            InterfaceOidField::OutOctets64,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.10",
            interface.interface_index,
            InterfaceOidField::InOctets32,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.16",
            interface.interface_index,
            InterfaceOidField::OutOctets32,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.31.1.1.1.7",
            interface.interface_index,
            InterfaceOidField::InPackets64,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.31.1.1.1.11",
            interface.interface_index,
            InterfaceOidField::OutPackets64,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.11",
            interface.interface_index,
            InterfaceOidField::InPackets32,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.17",
            interface.interface_index,
            InterfaceOidField::OutPackets32,
        );
    }
    if interface.monitor_errors {
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.14",
            interface.interface_index,
            InterfaceOidField::InErrors,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.20",
            interface.interface_index,
            InterfaceOidField::OutErrors,
        );
    }
    if interface.monitor_discards {
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.13",
            interface.interface_index,
            InterfaceOidField::InDiscards,
        );
        push_interface_oid(
            parsed_oids,
            oid_lookup,
            "1.3.6.1.2.1.2.2.1.19",
            interface.interface_index,
            InterfaceOidField::OutDiscards,
        );
    }
}

fn compute_counter_delta(previous: u64, current: u64, bit_width: u8) -> Option<u64> {
    if current >= previous {
        return Some(current - previous);
    }

    let modulus = match bit_width {
        64 => 1u128 << 64,
        _ => 1u128 << 32,
    };
    let wrap_threshold = (modulus * 8) / 10;
    if u128::from(previous) < wrap_threshold {
        return None;
    }

    let delta = modulus
        .saturating_sub(u128::from(previous))
        .saturating_add(u128::from(current));
    u64::try_from(delta).ok()
}

fn compute_optional_delta(
    previous: Option<u64>,
    current: Option<u64>,
    bit_width: u8,
) -> Option<u64> {
    match (previous, current) {
        (Some(previous), Some(current)) => compute_counter_delta(previous, current, bit_width),
        _ => None,
    }
}

fn compute_rate_per_second(delta: Option<u64>, elapsed_secs: f64) -> Option<i64> {
    if elapsed_secs <= 0.0 {
        return None;
    }
    delta.map(|value| (value as f64 / elapsed_secs).round() as i64)
}

fn compute_bits_per_second(delta_octets: Option<u64>, elapsed_secs: f64) -> Option<i64> {
    if elapsed_secs <= 0.0 {
        return None;
    }
    delta_octets.map(|value| ((value as f64 * 8.0) / elapsed_secs).round() as i64)
}

fn compute_ratio_pct(numerator: Option<u64>, denominator: Option<u64>) -> Option<f64> {
    match (numerator, denominator) {
        (Some(numerator), Some(denominator)) if denominator > 0 => {
            Some((numerator as f64 / denominator as f64) * 100.0)
        },
        _ => None,
    }
}

async fn load_interface_poll_targets(
    pool: &sqlx::PgPool,
    credential_manager: &SharedCredentialManager,
) -> Result<Vec<InterfacePollTarget>, sqlx::Error> {
    let cache_key = "snmp:interface_poll_targets".to_string();
    if let Some(cached) = get_interface_target_cache().get(&cache_key) {
        return Ok(cached);
    }

    let rows = sqlx::query_as::<_, InterfaceTargetRow>(
        r#"
        SELECT n.id, n.nasname, n.shortname, n.community, n.snmp_version, n.snmp_port,
               n.snmp_security_name, n.snmp_auth_protocol, n.snmp_auth_password,
               n.snmp_priv_protocol, n.snmp_priv_password, n.model, n.vendor,
               n.management_mac, n.firmware_version,
               m.interface_index, m.interface_name, m.interface_alias, m.vlan_id,
               m.if_speed_bps, m.monitor_bandwidth, m.monitor_errors, m.monitor_discards
        FROM nas AS n
        JOIN nas_interface_monitoring AS m ON m.nas_id = n.id
        WHERE (n.is_deleted = false OR n.is_deleted IS NULL)
          AND n.is_enabled = true
          AND n.is_monitored = true
          AND m.is_enabled = true
        ORDER BY n.id ASC, m.interface_index ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut grouped = BTreeMap::<i32, InterfacePollTarget>::new();
    for row in rows {
        let auth_pass = row
            .snmp_auth_password
            .as_ref()
            .map(|value| credential_manager.get_raw_secret(value));
        let priv_pass = row
            .snmp_priv_password
            .as_ref()
            .map(|value| credential_manager.get_raw_secret(value));

        let entry = grouped
            .entry(row.id)
            .or_insert_with(|| InterfacePollTarget {
                target: NasTarget {
                    id: row.id,
                    ip: row.nasname.clone(),
                    addr: format!("{}:{}", row.nasname, row.snmp_port.unwrap_or(161)),
                    short_name: row.shortname.clone().unwrap_or_default(),
                    community: row
                        .community
                        .clone()
                        .unwrap_or_else(|| "public".to_string()),
                    snmp_version: row
                        .snmp_version
                        .clone()
                        .unwrap_or_else(|| "v2c".to_string()),
                    mac: row
                        .management_mac
                        .clone()
                        .unwrap_or_else(|| "00:00:00:00:00:00".to_string()),
                    model: row
                        .model
                        .clone()
                        .unwrap_or_else(|| "Unknown Model".to_string()),
                    fw: row
                        .firmware_version
                        .clone()
                        .unwrap_or_else(|| "Unknown Firmware".to_string()),
                    vendor: row
                        .vendor
                        .clone()
                        .unwrap_or_else(|| "Unknown Vendor".to_string()),
                    security_name: row.snmp_security_name.clone(),
                    auth_protocol: row.snmp_auth_protocol.clone(),
                    auth_password: auth_pass,
                    priv_protocol: row.snmp_priv_protocol.clone(),
                    priv_password: priv_pass,
                },
                interfaces: Vec::new(),
            });

        entry.interfaces.push(MonitoredInterfaceConfig {
            interface_index: row.interface_index,
            interface_name: row
                .interface_name
                .clone()
                .unwrap_or_else(|| format!("if-{}", row.interface_index)),
            interface_alias: row.interface_alias.clone(),
            vlan_id: row.vlan_id,
            if_speed_bps: row.if_speed_bps,
            monitor_bandwidth: row.monitor_bandwidth,
            monitor_errors: row.monitor_errors,
            monitor_discards: row.monitor_discards,
        });
    }

    let poll_targets = grouped.into_values().collect::<Vec<_>>();
    get_interface_target_cache().insert(cache_key, poll_targets.clone());
    Ok(poll_targets)
}

async fn persist_interface_telemetry_batch(
    pool: &sqlx::PgPool,
    rows: &[InterfaceTelemetryRow],
) -> Result<(), sqlx::Error> {
    if rows.is_empty() {
        return Ok(());
    }

    let mut query_builder = sqlx::QueryBuilder::<sqlx::Postgres>::new(
        "INSERT INTO nas_interface_telemetry (nas_id, interface_index, vlan_id, timestamp, throughput_in_bps, throughput_out_bps, packets_in_per_sec, packets_out_per_sec, errors_in, errors_out, error_rate_in_pct, error_rate_out_pct, discards_in, discards_out, discard_rate_in_pct, discard_rate_out_pct, bandwidth_utilization_pct, if_in_octets, if_out_octets, if_in_packets, if_out_packets) ",
    );

    query_builder.push_values(rows.iter(), |mut builder, row| {
        builder
            .push_bind(row.nas_id)
            .push_bind(row.interface_index)
            .push_bind(row.vlan_id)
            .push_bind(row.observed_at)
            .push_bind(row.throughput_in_bps)
            .push_bind(row.throughput_out_bps)
            .push_bind(row.packets_in_per_sec)
            .push_bind(row.packets_out_per_sec)
            .push_bind(row.errors_in)
            .push_bind(row.errors_out)
            .push_bind(row.error_rate_in_pct)
            .push_bind(row.error_rate_out_pct)
            .push_bind(row.discards_in)
            .push_bind(row.discards_out)
            .push_bind(row.discard_rate_in_pct)
            .push_bind(row.discard_rate_out_pct)
            .push_bind(row.bandwidth_utilization_pct)
            .push_bind(row.if_in_octets)
            .push_bind(row.if_out_octets)
            .push_bind(row.if_in_packets)
            .push_bind(row.if_out_packets);
    });

    query_builder
        .build()
        .persistent(false)
        .execute(pool)
        .await?;
    Ok(())
}

// [2026-07-19] Codex
// CHANGE  : Persist discovered if_speed_bps back to nas_interface_monitoring.
// REASON  : The SNMP poller reads ifHighSpeed/ifSpeed every 30s but never writes
//           the value back to the config table. Interfaces created before the
//           if_speed_bps field was added, or by discovery paths that missed it,
//           remain with NULL speed — breaking bandwidth_utilization_pct.
// IMPACT  : NAS interface speed persistence and utilization calculations.
// REF     : NAS-IFSPEED-PERSIST-2026-07-19
async fn persist_speed_backfill(
    pool: &sqlx::PgPool,
    nas_id: i32,
    interface_index: i32,
    speed_bps: i64,
) {
    if speed_bps <= 0 {
        return;
    }
    let result = sqlx::query(
        r#"
        UPDATE nas_interface_monitoring
        SET if_speed_bps = $3, updated_at = NOW()
        WHERE nas_id = $1
          AND interface_index = $2
          AND (if_speed_bps IS NULL OR if_speed_bps != $3)
        "#,
    )
    .bind(nas_id)
    .bind(interface_index)
    .bind(speed_bps)
    .execute(pool)
    .await;

    match result {
        Ok(res) => {
            if res.rows_affected() > 0 {
                info!(
                    "[snmp_interface_poller] Backfilled if_speed_bps={} for nas_id={} ifIndex={}",
                    speed_bps, nas_id, interface_index,
                );
            }
        },
        Err(e) => {
            warn!(
                "[snmp_interface_poller] Failed to backfill if_speed_bps for nas_id={} ifIndex={}: {}",
                nas_id, interface_index, e,
            );
        },
    }
}

impl SnmpEngineState {
    pub fn new() -> Self {
        Self {
            asset_metrics: Arc::new(DashMap::new()),
            last_flushed_time: Arc::new(DashMap::new()),
            trap_debounce_guard: Arc::new(DashMap::new()),
        }
    }
}

impl Default for SnmpEngineState {
    fn default() -> Self {
        Self::new()
    }
}

/// Ultra-optimized native SNMPv2c message encoder/decoder targeting zero heap overhead.
/// Utilizes mechanical sympathy by mapping ASN.1 BER payload directly via memory slices.
pub struct SnmpZeroCopyCodec;

impl SnmpZeroCopyCodec {
    /// Encodes a dotted OID string into ASN.1 BER format.
    fn encode_oid(oid_str: &str) -> Vec<u8> {
        let parts: Vec<u32> = oid_str
            .split('.')
            .filter_map(|s| s.parse::<u32>().ok())
            .collect();

        if parts.len() < 2 {
            return vec![0x06, 0x00];
        }

        let mut encoded = Vec::with_capacity(parts.len() + 1);
        // First two nodes: 40 * x + y
        encoded.push((40 * parts[0] + parts[1]) as u8);

        for &part in &parts[2..] {
            if part < 128 {
                encoded.push(part as u8);
            } else {
                let mut temp = Vec::new();
                let mut p = part;
                temp.push((p & 0x7F) as u8);
                while p >= 128 {
                    p >>= 7;
                    temp.push((p & 0x7F | 0x80) as u8);
                }
                temp.reverse();
                encoded.extend(temp);
            }
        }

        let mut result = Vec::with_capacity(encoded.len() + 2);
        result.push(0x06); // OID Type
        result.push(encoded.len() as u8);
        result.extend(encoded);
        result
    }

    /// Constructs a real SNMP GET request PDU byte stream for dynamic OID list.
    pub fn encode_get_request(
        version_byte: u8,
        community: &str,
        request_id: i32,
        oids: &[&str],
    ) -> Vec<u8> {
        let mut varbinds = Vec::new();
        for oid in oids {
            let encoded_oid = Self::encode_oid(oid);
            let mut varbind = Vec::new();
            varbind.push(0x30); // Sequence
            varbind.push((encoded_oid.len() + 2) as u8); // OID + NULL value
            varbind.extend(encoded_oid);
            varbind.extend_from_slice(&[0x05, 0x00]); // NULL Value
            varbinds.extend(varbind);
        }

        let mut pdu = Vec::with_capacity(128);
        pdu.push(0xA0); // GetRequest
        pdu.push(0x00); // placeholder length

        // Request ID
        pdu.extend_from_slice(&[0x02, 0x04]);
        pdu.extend_from_slice(&request_id.to_be_bytes());

        // Error status / Index (0)
        pdu.extend_from_slice(&[0x02, 0x01, 0x00, 0x02, 0x01, 0x00]);

        // VarBindList Sequence
        let mut vbl = Vec::new();
        vbl.push(0x30);
        vbl.push(varbinds.len() as u8);
        vbl.extend(varbinds);

        pdu.extend(vbl);
        pdu[1] = (pdu.len() - 2) as u8;

        let mut packet = Vec::with_capacity(pdu.len() + 20);
        packet.push(0x30);
        packet.push(0x00); // placeholder length

        // Version (v1=0, v2c=1)
        packet.extend_from_slice(&[0x02, 0x01, version_byte]);

        // Community
        packet.push(0x04);
        packet.push(community.len() as u8);
        packet.extend_from_slice(community.as_bytes());

        packet.extend(pdu);
        packet[1] = (packet.len() - 2) as u8;

        packet
    }

    /// Decodes SNMP response and extracts basic integer values.
    // ============================================================
    // 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [DATE: 2026-05-17] engineer@sistem.id
    // CHANGE      : Redesigned Dual-Mode ASN.1/BER SNMP poller codec with index-aligned flat-scan.
    // REASON      : Fixes missing uptime metrics (capped at 1 hour) and telemetry mapping corruption under SNMPv3 / non-existent OIDs.
    // RISK        : Potential parsing degradation or panics if malformed UDP packets bypass size limits.
    // MITIGATION  : Built-in bounds checks, robust size/pointer validation, and strict tag/length verification.
    // TESTING     : Unit tests for traps/poller responses; end-to-end integration via TimescaleDB and Redis.
    // APPROVAL    : Lead Systems Architect
    // REF         : none
    // ============================================================
    fn decode_poller_response_inner(buf: Bytes) -> (Option<i32>, HashMap<String, i64>) {
        let mut results = HashMap::new();
        // [2026-06-06] Codex
        // CHANGE  : Capture request_id from the GetResponse PDU so callers can
        //           match it against the request_id they sent.
        // REASON  : Constant request_id (1002) across attempts and targets can
        //           mis-map cross-target or stale responses to the wrong batch.
        // IMPACT  : poll_single_target request_id validation; partial-sample detection.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let mut captured_request_id: Option<i32> = None;
        if buf.len() < 20 {
            return (captured_request_id, results);
        }

        // Helper closure to parse a BER TLV
        let parse_tlv = |buf: &[u8], mut pos: usize| -> Option<(u8, usize, usize)> {
            if pos >= buf.len() {
                return None;
            }
            let tag = buf[pos];
            pos += 1;
            if pos >= buf.len() {
                return None;
            }
            let mut len = buf[pos] as usize;
            pos += 1;
            if len >= 128 {
                let len_bytes = len & 0x7f;
                if pos + len_bytes > buf.len() {
                    return None;
                }
                len = 0;
                for i in 0..len_bytes {
                    len = (len << 8) | (buf[pos + i] as usize);
                }
                pos += len_bytes;
            }
            Some((tag, len, pos))
        };

        // Try structural parsing if it starts with Sequence (0x30)
        if buf[0] == 0x30 {
            if let Some((_, _, mut pos)) = parse_tlv(&buf, 0) {
                // 1. Version (Integer, 0x02)
                if let Some((0x02, len, next_pos)) = parse_tlv(&buf, pos) {
                    pos = next_pos + len;
                    // 2. Community (Octet String, 0x04)
                    if let Some((0x04, len, next_pos)) = parse_tlv(&buf, pos) {
                        pos = next_pos + len;
                        // 3. PDU (Get-Response, 0xa2)
                        if let Some((0xa2, _, next_pos)) = parse_tlv(&buf, pos) {
                            pos = next_pos;
                            // 4. Request ID (Integer, 0x02)
                            if let Some((0x02, len, next_pos)) = parse_tlv(&buf, pos) {
                                // Capture request_id (4-byte big-endian) for response validation.
                                if len == 4 && next_pos + 4 <= buf.len() {
                                    let mut rid_bytes = [0u8; 4];
                                    rid_bytes.copy_from_slice(&buf[next_pos..next_pos + 4]);
                                    captured_request_id = Some(i32::from_be_bytes(rid_bytes));
                                }
                                pos = next_pos + len;
                                // 5. Error Status (Integer, 0x02)
                                if let Some((0x02, len, next_pos)) = parse_tlv(&buf, pos) {
                                    pos = next_pos + len;
                                    // 6. Error Index (Integer, 0x02)
                                    if let Some((0x02, len, next_pos)) = parse_tlv(&buf, pos) {
                                        pos = next_pos + len;
                                        // 7. Varbind List (Sequence, 0x30)
                                        if let Some((0x30, vbl_len, next_pos)) =
                                            parse_tlv(&buf, pos)
                                        {
                                            pos = next_pos;
                                            let end_pos = pos + vbl_len;
                                            let mut vb_idx = 0;
                                            while pos < end_pos && pos < buf.len() {
                                                if let Some((0x30, vb_len, next_pos)) =
                                                    parse_tlv(&buf, pos)
                                                {
                                                    let vb_end = next_pos + vb_len;
                                                    // Inside Varbind: OID (0x06)
                                                    if let Some((0x06, oid_len, next_pos)) =
                                                        parse_tlv(&buf, next_pos)
                                                    {
                                                        let val_pos = next_pos + oid_len;
                                                        // Value (Integer, TimeTicks, Counter, etc.)
                                                        if let Some((tag, val_len, next_pos)) =
                                                            parse_tlv(&buf, val_pos)
                                                        {
                                                            if tag == 0x02
                                                                || tag == 0x41
                                                                || tag == 0x42
                                                                || tag == 0x43
                                                                || tag == 0x46
                                                            {
                                                                let mut val: i64 = 0;
                                                                for i in 0..val_len {
                                                                    if next_pos + i < buf.len() {
                                                                        val = (val << 8)
                                                                            | (buf[next_pos + i]
                                                                                as i64);
                                                                    }
                                                                }
                                                                results.insert(
                                                                    format!("val_{}", vb_idx),
                                                                    val,
                                                                );
                                                            }
                                                        }
                                                    }
                                                    vb_idx += 1;
                                                    pos = vb_end;
                                                } else {
                                                    break;
                                                }
                                            }
                                            return (captured_request_id, results);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Fallback scan
        results.clear();
        let has_oids = buf.contains(&0x06);
        if has_oids {
            // Robust flat scan by finding Varbind OID tags (0x06) to bypass SNMP headers
            let mut pos = 0;
            let mut varbind_idx = 0;
            while pos < buf.len() {
                // Find OID tag (0x06)
                if buf[pos] == 0x06 && pos + 1 < buf.len() {
                    let mut oid_len = buf[pos + 1] as usize;
                    let mut next_pos = pos + 2;
                    if oid_len >= 128 {
                        let len_bytes = oid_len & 0x7f;
                        if next_pos + len_bytes <= buf.len() {
                            oid_len = 0;
                            for i in 0..len_bytes {
                                oid_len = (oid_len << 8) | (buf[next_pos + i] as usize);
                            }
                            next_pos += len_bytes;
                        }
                    }

                    let val_pos = next_pos + oid_len;
                    if val_pos < buf.len() {
                        let tag = buf[val_pos];
                        if tag == 0x02 || tag == 0x41 || tag == 0x42 || tag == 0x43 || tag == 0x46 {
                            let mut val_len_pos = val_pos + 1;
                            if val_len_pos < buf.len() {
                                let mut val_len = buf[val_len_pos] as usize;
                                val_len_pos += 1;
                                if val_len >= 128 {
                                    let len_bytes = val_len & 0x7f;
                                    if val_len_pos + len_bytes <= buf.len() {
                                        val_len = 0;
                                        for i in 0..len_bytes {
                                            val_len =
                                                (val_len << 8) | (buf[val_len_pos + i] as usize);
                                        }
                                        val_len_pos += len_bytes;
                                    }
                                }

                                if val_len_pos + val_len <= buf.len() {
                                    let mut val: i64 = 0;
                                    for i in 0..val_len {
                                        val = (val << 8) | (buf[val_len_pos + i] as i64);
                                    }
                                    results.insert(format!("val_{}", varbind_idx), val);
                                }
                            }
                        }
                    }
                    varbind_idx += 1;
                    // Move past this OID header to avoid double matching
                    pos = val_pos;
                    continue;
                }
                pos += 1;
            }
        } else {
            // Naive flat scan (original logic for unit test compatibility)
            let mut pos = 0;
            while pos < buf.len() {
                if (buf[pos] == 0x02
                    || buf[pos] == 0x41
                    || buf[pos] == 0x42
                    || buf[pos] == 0x43
                    || buf[pos] == 0x46)
                    && pos + 1 < buf.len()
                {
                    let len = buf[pos + 1] as usize;
                    if pos + 2 + len <= buf.len() {
                        let mut val: i64 = 0;
                        for i in 0..len {
                            val = (val << 8) | (buf[pos + 2 + i] as i64);
                        }
                        results.insert(format!("val_{}", results.len()), val);
                        pos += 2 + len;
                        continue;
                    }
                }
                pos += 1;
            }
        }
        (captured_request_id, results)
    }

    /// Backwards-compatible wrapper: returns only the varbind map.
    /// Identical observable behaviour to the pre-refactor implementation.
    pub fn decode_poller_response(buf: Bytes) -> HashMap<String, i64> {
        let (_, results) = Self::decode_poller_response_inner(buf);
        results
    }

    /// Returns the request_id extracted from the GetResponse PDU and the
    /// varbind map. Returns `None` when no parseable request_id is present
    /// (malformed buffer, fallback flat scan path, or non-GetResponse PDU).
    pub fn decode_poller_response_with_id(buf: Bytes) -> Option<(i32, HashMap<String, i64>)> {
        let (id_opt, results) = Self::decode_poller_response_inner(buf);
        id_opt.map(|id| (id, results))
    }

    pub fn decode_trap(buf: Bytes, src_ip: &str) -> Option<AssetHeartbeatMetrics> {
        let results = Self::decode_poller_response(buf);
        if results.is_empty() {
            return None;
        }

        Some(AssetHeartbeatMetrics {
            nas_id: None,
            nas_ip: src_ip.to_string(),
            uptime_seconds: results.get("val_0").map(|&v| v as u64).unwrap_or(0),
            cpu_temperature: results.get("val_1").map(|&v| v as i32),
            storage_total_bytes: None,
            storage_used_bytes: None,
            link_status_up: true,
            last_polled_timestamp: std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
        })
    }
}

struct NasMetadata {
    mac_address: String,
    vendor: String,
    model: String,
    firmware_version: String,
}

// 2026-05-25 / Implement dynamic SNMP metadata discovery / Resolves static placeholder MAC/vendor/model from device via standard OIDs (sysDescr/ifPhysAddress) / rust_engine/src/snmp/mod.rs / none
async fn discover_nas_metadata(target: &NasTarget) -> Result<NasMetadata, String> {
    use async_snmp::{Auth, AuthProtocol, Client, PrivProtocol, oid};
    use std::time::Duration;

    let auth = if target.snmp_version.to_lowercase() == "v3" || target.snmp_version == "3" {
        let user = target
            .security_name
            .as_deref()
            .ok_or_else(|| "SNMPv3 security name is missing".to_string())?;
        let auth_password = target
            .auth_password
            .as_deref()
            .ok_or_else(|| "SNMPv3 authentication password is missing".to_string())?;
        let priv_password = target
            .priv_password
            .as_deref()
            .ok_or_else(|| "SNMPv3 privacy password is missing".to_string())?;

        let auth_protocol = match target
            .auth_protocol
            .as_deref()
            .unwrap_or("sha256")
            .to_ascii_lowercase()
            .as_str()
        {
            "md5" => AuthProtocol::Md5,
            "sha" | "sha1" | "sha-1" => AuthProtocol::Sha1,
            "sha224" => AuthProtocol::Sha224,
            "sha384" => AuthProtocol::Sha384,
            "sha512" => AuthProtocol::Sha512,
            _ => AuthProtocol::Sha256,
        };
        let priv_protocol = match target
            .priv_protocol
            .as_deref()
            .unwrap_or("aes128")
            .to_ascii_lowercase()
            .as_str()
        {
            "des" => PrivProtocol::Des,
            "3des" | "des3" => PrivProtocol::Des3,
            "aes192" | "aes-192" => PrivProtocol::Aes192,
            "aes256" | "aes-256" => PrivProtocol::Aes256,
            _ => PrivProtocol::Aes128,
        };
        Auth::usm(user)
            .auth(auth_protocol, auth_password)
            .privacy(priv_protocol, priv_password)
            .into()
    } else if target.snmp_version.to_lowercase() == "v1" || target.snmp_version == "1" {
        Auth::v1(target.community.clone())
    } else {
        Auth::v2c(target.community.clone())
    };

    let client = Client::builder(&target.addr, auth)
        .timeout(Duration::from_secs(3))
        .connect()
        .await
        .map_err(|e| format!("failed to connect to SNMP target: {}", e))?;

    // 1. Get System Description
    let sys_descr_oid = oid!(1, 3, 6, 1, 2, 1, 1, 1, 0);
    let mut sys_descr = String::new();
    if let Ok(resp) = client.get(&sys_descr_oid).await {
        sys_descr = discovery_value_string(&resp.value);
    }

    // 2. Parse Vendor, Model, and Firmware from sys_descr
    let mut vendor = "Unknown Vendor".to_string();
    let mut model = "Unknown Model".to_string();
    let mut firmware_version = "Unknown Firmware".to_string();

    if !sys_descr.is_empty() {
        let desc_lower = sys_descr.to_lowercase();
        if desc_lower.contains("routeros") || desc_lower.contains("mikrotik") {
            vendor = "MikroTik".to_string();
            let parts: Vec<&str> = sys_descr.split_whitespace().collect();
            if parts.len() >= 3 {
                if let Some(idx) = parts
                    .iter()
                    .position(|&s| s.contains("RouterOS") || s.contains("MikroTik"))
                {
                    if idx + 1 < parts.len() {
                        model = parts[idx + 1].to_string();
                    }
                    if idx + 2 < parts.len() {
                        firmware_version = parts[idx + 2].to_string();
                    }
                }
            } else {
                model = "RouterOS".to_string();
            }
        } else if desc_lower.contains("cisco") {
            vendor = "Cisco".to_string();
            model = "IOS".to_string();
        } else if desc_lower.contains("vyatta") {
            vendor = "Vyatta".to_string();
            model = "Virtual Router".to_string();
        } else if desc_lower.contains("ubiquiti") || desc_lower.contains("edgemax") {
            vendor = "Ubiquiti".to_string();
            model = "EdgeRouter".to_string();
        } else if desc_lower.contains("linux") {
            vendor = "Linux".to_string();
            model = "Generic Linux".to_string();
        }
    }

    // 3. Walk ifPhysAddress to get the first non-zero MAC address
    let mut mac_address = "00:00:00:00:00:00".to_string();
    if let Ok(walk_results) = client.walk(oid!(1, 3, 6, 1, 2, 1, 2, 2, 1, 6)) {
        if let Ok(varbinds) = walk_results.collect().await {
            for varbind in varbinds {
                let mac_str = match &varbind.value {
                    async_snmp::Value::OctetString(bytes) => {
                        let b = bytes.as_ref();
                        if b.len() == 6 {
                            format!(
                                "{:02x}:{:02x}:{:02x}:{:02x}:{:02x}:{:02x}",
                                b[0], b[1], b[2], b[3], b[4], b[5]
                            )
                        } else {
                            String::new()
                        }
                    },
                    _ => String::new(),
                };
                if !mac_str.is_empty() && mac_str != "00:00:00:00:00:00" {
                    mac_address = mac_str;
                    break;
                }
            }
        }
    }

    Ok(NasMetadata {
        mac_address,
        vendor,
        model,
        firmware_version,
    })
}

// [2026-06-01] Codex
// CHANGE  : Add a dedicated Rust-owned interface telemetry poller.
// REASON  : NAS interface throughput requires a faster, bounded loop that writes canonical Redis and TimescaleDB state without waiting for the slower asset heartbeat.
// IMPACT  : Rust SNMP interface polling, Redis canonical interface cache, and nas_interface_telemetry writes.
// REF     : docs/architecture/inter_service_contracts.md
pub struct SnmpInterfacePollerEngine {
    interval: Duration,
    cache_client: Option<Arc<CacheClient>>,
    db_pool: Option<sqlx::PgPool>,
    credential_manager: SharedCredentialManager,
    max_concurrent_targets: usize,
    request_timeout: Duration,
    request_retries: u8,
    previous_counters: Arc<DashMap<(i32, i32, Option<i32>), InterfaceCounterBaseline>>,
    // [2026-07-19] Codex
    // CHANGE  : Track last eviction check time for bounded previous_counters.
    // REASON  : Eviction should run at most once per 60s to avoid O(n) scans on every poll.
    // IMPACT  : Rust interface poller DashMap eviction cadence.
    // REF     : NAS-MEMORY-BOUND-2026-07-19
    last_eviction_check: Arc<tokio::sync::Mutex<std::time::Instant>>,
}

impl SnmpInterfacePollerEngine {
    pub fn new(
        interval_seconds: u64,
        cache_client: Option<Arc<CacheClient>>,
        db_pool: Option<sqlx::PgPool>,
        credential_manager: SharedCredentialManager,
        max_concurrent_targets: usize,
        request_timeout_ms: u64,
        request_retries: u8,
    ) -> Self {
        Self {
            interval: Duration::from_secs(interval_seconds),
            cache_client,
            db_pool,
            credential_manager,
            max_concurrent_targets,
            request_timeout: Duration::from_millis(request_timeout_ms),
            request_retries,
            previous_counters: Arc::new(DashMap::new()),
            last_eviction_check: Arc::new(tokio::sync::Mutex::new(std::time::Instant::now())),
        }
    }

    pub async fn start(self) {
        info!(
            "[snmp_interface_poller] Starting canonical NAS interface poller (interval={:?}, concurrency={}, timeout_ms={}, retries={})",
            self.interval,
            self.max_concurrent_targets,
            self.request_timeout.as_millis(),
            self.request_retries
        );

        let Some(pool) = self.db_pool.clone() else {
            warn!(
                "[snmp_interface_poller] DB pool unavailable; interface telemetry poller is idle"
            );
            return;
        };

        let mut ticker = tokio::time::interval(self.interval);
        let target_failures: std::sync::Arc<dashmap::DashMap<String, u32>> =
            std::sync::Arc::new(dashmap::DashMap::new());

        loop {
            ticker.tick().await;

            let poll_targets = match load_interface_poll_targets(&pool, &self.credential_manager)
                .await
            {
                Ok(targets) => targets,
                Err(error) => {
                    error!(
                        "[snmp_interface_poller] Failed to load monitored interface targets: {}",
                        error
                    );
                    continue;
                },
            };

            if poll_targets.is_empty() {
                continue;
            }

            let semaphore = Arc::new(tokio::sync::Semaphore::new(self.max_concurrent_targets));
            let total_targets = poll_targets.len();
            let jitter_window_ms = self.interval.as_millis().min(60_000) as u64;
            let mut tasks = Vec::with_capacity(poll_targets.len());
            for (idx, poll_target) in poll_targets.into_iter().enumerate() {
                let stagger_ms = if total_targets > 1 && jitter_window_ms > 0 {
                    (idx as u64 * jitter_window_ms) / total_targets as u64
                } else {
                    0
                };
                let fail_count = target_failures
                    .get(&poll_target.target.ip)
                    .map_or(0, |r| *r);
                if !should_attempt_after_failures(fail_count) {
                    if fail_count == 5 {
                        warn!(
                            "[snmp_interface_poller] Circuit breaker opened for {} after {} consecutive failures",
                            poll_target.target.ip, fail_count
                        );
                    }
                    *target_failures
                        .entry(poll_target.target.ip.clone())
                        .or_insert(0) += 1;
                    continue;
                }
                if fail_count >= 5 {
                    info!(
                        "[snmp_interface_poller] Circuit breaker half-open probe for {} after {} failed/skipped cycles",
                        poll_target.target.ip, fail_count
                    );
                }
                let sem_clone = semaphore.clone();
                let cache_clone = self.cache_client.clone();
                let pool_clone = pool.clone();
                let previous_counters = self.previous_counters.clone();
                let last_eviction_check = self.last_eviction_check.clone();
                let request_timeout = self.request_timeout;
                let request_retries = self.request_retries;
                let cache_ttl_secs =
                    self.interval.as_secs().saturating_mul(6).clamp(300, 1800) as i64;
                let fail_map = target_failures.clone();
                let target_ip = poll_target.target.ip.clone();

                tasks.push(tokio::spawn(async move {
                    let _permit = match sem_clone.acquire_owned().await {
                        Ok(permit) => permit,
                        Err(error) => {
                            error!(
                                "[snmp_interface_poller] Failed to acquire concurrency permit: {}",
                                error
                            );
                            return;
                        },
                    };
                    if stagger_ms > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(stagger_ms)).await;
                    }
                    let ok = Self::poll_single_target(
                        poll_target,
                        cache_clone,
                        pool_clone,
                        previous_counters,
                        last_eviction_check,
                        request_timeout,
                        request_retries,
                        cache_ttl_secs,
                    )
                    .await;
                    if ok {
                        fail_map.insert(target_ip, 0);
                    } else {
                        *fail_map.entry(target_ip).or_insert(0) += 1;
                    }
                }));
            }

            let _ = futures_util::future::join_all(tasks).await;
        }
    }

    async fn poll_single_target(
        poll_target: InterfacePollTarget,
        cache_client: Option<Arc<CacheClient>>,
        pool: sqlx::PgPool,
        previous_counters: Arc<DashMap<(i32, i32, Option<i32>), InterfaceCounterBaseline>>,
        last_eviction_check: Arc<tokio::sync::Mutex<std::time::Instant>>,
        request_timeout: Duration,
        request_retries: u8,
        cache_ttl_secs: i64,
    ) -> bool {
        let mut samples = BTreeMap::<i32, InterfaceCounterSample>::new();
        let mut oid_lookup = HashMap::<String, (i32, InterfaceOidField)>::new();
        let mut parsed_oids = Vec::<async_snmp::Oid>::new();

        for interface in &poll_target.interfaces {
            samples.insert(
                interface.interface_index,
                InterfaceCounterSample::from_config(interface),
            );
            push_monitored_interface_oids(&mut parsed_oids, &mut oid_lookup, interface);
        }

        if parsed_oids.is_empty() {
            return false;
        }

        let mut response = None;
        let mut poll_error_reason = Some("snmp_interface_poll_failed".to_string());
        for attempt in 0..=request_retries {
            let auth = async_snmp_auth_for_target(&poll_target.target);
            match async_snmp::Client::builder(&poll_target.target.addr, auth)
                .timeout(request_timeout)
                .connect()
                .await
            {
                Ok(client) => {
                    let mut attempt_varbinds = Vec::new();
                    let mut request_error = None;
                    for oid_batch in parsed_oids.chunks(SNMP_INTERFACE_OIDS_PER_REQUEST) {
                        match client.get_many(oid_batch).await {
                            Ok(varbinds) => attempt_varbinds.extend(varbinds),
                            Err(error) => {
                                request_error = Some(error);
                                break;
                            },
                        }
                    }

                    if let Some(error) = request_error {
                        poll_error_reason = Some("snmp_interface_get_failed".to_string());
                        if attempt == request_retries {
                            warn!(
                                "[snmp_interface_poller] Failed to get interface counters for nas_id={}: {}",
                                poll_target.target.id, error
                            );
                        }
                    } else {
                        response = Some(attempt_varbinds);
                        poll_error_reason = None;
                        break;
                    }
                },
                Err(error) => {
                    poll_error_reason = Some("snmp_interface_connect_failed".to_string());
                    if attempt == request_retries {
                        warn!(
                            "[snmp_interface_poller] Failed to connect to nas_id={} for interface polling: {}",
                            poll_target.target.id, error
                        );
                    }
                },
            }
        }

        if let Some(varbinds) = response {
            for varbind in varbinds {
                let oid_key = varbind.oid.to_string().trim_start_matches('.').to_string();
                let Some((interface_index, field)) = oid_lookup.get(&oid_key).copied() else {
                    continue;
                };
                let Some(sample) = samples.get_mut(&interface_index) else {
                    continue;
                };
                match field {
                    InterfaceOidField::OperStatus => {
                        sample.oper_status =
                            snmp_value_i32(&varbind.value).map(interface_status_label);
                    },
                    InterfaceOidField::AdminStatus => {
                        sample.admin_status =
                            snmp_value_i32(&varbind.value).map(interface_status_label);
                    },
                    InterfaceOidField::HighSpeed => {
                        if let Some(speed) =
                            discovery_value_u64(&varbind.value).filter(|speed| *speed > 0)
                        {
                            sample.speed_bps = Some(speed.saturating_mul(1_000_000) as i64);
                        }
                    },
                    InterfaceOidField::Speed32 => {
                        if sample.speed_bps.is_none() {
                            sample.speed_bps = discovery_value_u64(&varbind.value)
                                .filter(|speed| *speed > 0)
                                .map(|speed| speed as i64);
                        }
                    },
                    InterfaceOidField::InOctets64 => {
                        sample.in_octets = discovery_value_u64(&varbind.value);
                        sample.octet_counter_bits = 64;
                    },
                    InterfaceOidField::OutOctets64 => {
                        sample.out_octets = discovery_value_u64(&varbind.value);
                        sample.octet_counter_bits = 64;
                    },
                    InterfaceOidField::InOctets32 => {
                        if sample.in_octets.is_none() {
                            sample.in_octets = discovery_value_u64(&varbind.value);
                            sample.octet_counter_bits = 32;
                        }
                    },
                    InterfaceOidField::OutOctets32 => {
                        if sample.out_octets.is_none() {
                            sample.out_octets = discovery_value_u64(&varbind.value);
                            sample.octet_counter_bits = 32;
                        }
                    },
                    InterfaceOidField::InPackets64 => {
                        sample.in_packets = discovery_value_u64(&varbind.value);
                        sample.packet_counter_bits = 64;
                    },
                    InterfaceOidField::OutPackets64 => {
                        sample.out_packets = discovery_value_u64(&varbind.value);
                        sample.packet_counter_bits = 64;
                    },
                    InterfaceOidField::InPackets32 => {
                        if sample.in_packets.is_none() {
                            sample.in_packets = discovery_value_u64(&varbind.value);
                            sample.packet_counter_bits = 32;
                        }
                    },
                    InterfaceOidField::OutPackets32 => {
                        if sample.out_packets.is_none() {
                            sample.out_packets = discovery_value_u64(&varbind.value);
                            sample.packet_counter_bits = 32;
                        }
                    },
                    InterfaceOidField::InErrors => {
                        sample.errors_in = discovery_value_u64(&varbind.value);
                    },
                    InterfaceOidField::OutErrors => {
                        sample.errors_out = discovery_value_u64(&varbind.value);
                    },
                    InterfaceOidField::InDiscards => {
                        sample.discards_in = discovery_value_u64(&varbind.value);
                    },
                    InterfaceOidField::OutDiscards => {
                        sample.discards_out = discovery_value_u64(&varbind.value);
                    },
                }
            }
        }

        let observed_at = chrono::Utc::now();
        let redis_key = format!("cniap:nas:{}:interfaces", poll_target.target.id);
        let mut cache_updates = Vec::with_capacity(samples.len());
        let mut rows = Vec::new();

        // [2026-07-19] Codex
        // CHANGE  : Collect speed snapshots before consuming samples.
        // REASON  : samples.into_values() moves the map; we need speed data
        //           after the loop for the DB backfill call.
        // IMPACT  : Rust interface poller speed persistence.
        // REF     : NAS-IFSPEED-PERSIST-2026-07-19
        let samples_ref: Vec<(i32, Option<i64>)> = samples
            .values()
            .map(|s| (s.interface_index, s.speed_bps))
            .collect();

        for sample in samples.into_values() {
            let baseline_key = (
                poll_target.target.id,
                sample.interface_index,
                sample.vlan_id,
            );
            if !sample.monitor_bandwidth {
                previous_counters.remove(&baseline_key);
            }
            let previous = previous_counters
                .get(&baseline_key)
                .map(|entry| entry.clone());
            let elapsed_secs = previous
                .as_ref()
                .and_then(|baseline| {
                    observed_at
                        .signed_duration_since(baseline.observed_at)
                        .to_std()
                        .ok()
                })
                .map(|duration| duration.as_secs_f64())
                .unwrap_or(0.0);

            let throughput_in_bps = previous.as_ref().and_then(|baseline| {
                compute_bits_per_second(
                    compute_counter_delta(
                        baseline.in_octets,
                        sample.in_octets?,
                        sample.octet_counter_bits.max(baseline.octet_counter_bits),
                    ),
                    elapsed_secs,
                )
            });
            let throughput_out_bps = previous.as_ref().and_then(|baseline| {
                compute_bits_per_second(
                    compute_counter_delta(
                        baseline.out_octets,
                        sample.out_octets?,
                        sample.octet_counter_bits.max(baseline.octet_counter_bits),
                    ),
                    elapsed_secs,
                )
            });
            let packet_delta_in = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(
                    baseline.in_packets,
                    sample.in_packets,
                    sample.packet_counter_bits.max(baseline.packet_counter_bits),
                )
            });
            let packet_delta_out = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(
                    baseline.out_packets,
                    sample.out_packets,
                    sample.packet_counter_bits.max(baseline.packet_counter_bits),
                )
            });
            let packets_in_per_sec = compute_rate_per_second(packet_delta_in, elapsed_secs);
            let packets_out_per_sec = compute_rate_per_second(packet_delta_out, elapsed_secs);
            let error_delta_in = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(baseline.errors_in, sample.errors_in, 32)
            });
            let error_delta_out = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(baseline.errors_out, sample.errors_out, 32)
            });
            let discard_delta_in = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(baseline.discards_in, sample.discards_in, 32)
            });
            let discard_delta_out = previous.as_ref().and_then(|baseline| {
                compute_optional_delta(baseline.discards_out, sample.discards_out, 32)
            });
            let error_rate_in_pct = compute_ratio_pct(error_delta_in, packet_delta_in);
            let error_rate_out_pct = compute_ratio_pct(error_delta_out, packet_delta_out);
            let discard_rate_in_pct = compute_ratio_pct(discard_delta_in, packet_delta_in);
            let discard_rate_out_pct = compute_ratio_pct(discard_delta_out, packet_delta_out);
            let bandwidth_utilization_pct = match (
                sample.speed_bps.filter(|speed| *speed > 0),
                throughput_in_bps,
                throughput_out_bps,
            ) {
                (Some(speed_bps), Some(in_bps), Some(out_bps)) => {
                    Some((in_bps.max(out_bps) as f64 / speed_bps as f64) * 100.0)
                },
                _ => None,
            };

            let (sample_state, sample_reason) = if poll_error_reason.is_some() {
                ("no_sample".to_string(), poll_error_reason.clone())
            } else if previous.is_none() {
                ("no_sample".to_string(), Some("baseline_seeded".to_string()))
            } else if !sample.monitor_bandwidth {
                (
                    "fresh".to_string(),
                    Some("bandwidth_monitoring_disabled".to_string()),
                )
            } else if throughput_in_bps.is_none() && throughput_out_bps.is_none() {
                (
                    "no_sample".to_string(),
                    Some("counter_delta_unavailable".to_string()),
                )
            } else {
                ("fresh".to_string(), None)
            };

            if let (Some(in_octets), Some(out_octets)) = (sample.in_octets, sample.out_octets) {
                rows.push(InterfaceTelemetryRow {
                    nas_id: poll_target.target.id,
                    interface_index: sample.interface_index,
                    vlan_id: sample.vlan_id,
                    observed_at,
                    throughput_in_bps,
                    throughput_out_bps,
                    packets_in_per_sec,
                    packets_out_per_sec,
                    errors_in: error_delta_in.map(|value| value as i64),
                    errors_out: error_delta_out.map(|value| value as i64),
                    error_rate_in_pct,
                    error_rate_out_pct,
                    discards_in: discard_delta_in.map(|value| value as i64),
                    discards_out: discard_delta_out.map(|value| value as i64),
                    discard_rate_in_pct,
                    discard_rate_out_pct,
                    bandwidth_utilization_pct,
                    if_in_octets: Some(in_octets as i64),
                    if_out_octets: Some(out_octets as i64),
                    if_in_packets: sample.in_packets.map(|value| value as i64),
                    if_out_packets: sample.out_packets.map(|value| value as i64),
                });

                previous_counters.insert(
                    baseline_key,
                    InterfaceCounterBaseline {
                        observed_at,
                        in_octets,
                        out_octets,
                        in_packets: sample.in_packets,
                        out_packets: sample.out_packets,
                        errors_in: sample.errors_in,
                        errors_out: sample.errors_out,
                        discards_in: sample.discards_in,
                        discards_out: sample.discards_out,
                        octet_counter_bits: sample.octet_counter_bits,
                        packet_counter_bits: sample.packet_counter_bits,
                    },
                );

                // [2026-07-19] Codex
                // CHANGE  : Evict stale baselines when DashMap exceeds capacity.
                // REASON  : Prevent unbounded memory growth under high NAS churn.
                // IMPACT  : Rust interface poller memory bounded at ~50K entries.
                // REF     : NAS-MEMORY-BOUND-2026-07-19
                if previous_counters.len() > MAX_PREVIOUS_COUNTERS {
                    let now = std::time::Instant::now();
                    let mut last_check = last_eviction_check.lock().await;
                    if now.duration_since(*last_check).as_secs() >= 60 {
                        let eviction_cutoff = chrono::Utc::now() - chrono::Duration::seconds(60);
                        previous_counters
                            .retain(|_, baseline| baseline.observed_at > eviction_cutoff);
                        *last_check = now;
                        info!(
                            "[snmp_interface_poller] Evicted stale baselines, remaining: {}",
                            previous_counters.len()
                        );
                    }
                }
            }

            let display_name = match sample.alias.as_deref() {
                Some(alias) if !alias.is_empty() => format!("{} ({})", sample.name, alias),
                _ => sample.name.clone(),
            };

            let interface_metric = InterfaceMetric {
                name: display_name,
                index: sample.interface_index,
                status: sample
                    .oper_status
                    .clone()
                    .unwrap_or_else(|| "unknown".to_string()),
                speed_bps: sample.speed_bps.unwrap_or(0),
                traffic_in_bps: throughput_in_bps.unwrap_or(0),
                traffic_out_bps: throughput_out_bps.unwrap_or(0),
                packets_in: packets_in_per_sec.unwrap_or(0),
                packets_out: packets_out_per_sec.unwrap_or(0),
                admin_status: sample.admin_status,
                observed_at: Some(observed_at.to_rfc3339()),
                sample_state: Some(sample_state),
                sample_reason,
                errors_in: error_delta_in.map(|value| value as i64),
                errors_out: error_delta_out.map(|value| value as i64),
                discards_in: discard_delta_in.map(|value| value as i64),
                discards_out: discard_delta_out.map(|value| value as i64),
                bandwidth_utilization_pct,
            };

            match serde_json::to_string(&interface_metric) {
                Ok(encoded) => cache_updates.push((
                    redis_key.clone(),
                    sample.interface_index.to_string(),
                    encoded,
                )),
                Err(error) => warn!(
                    "[snmp_interface_poller] Failed to encode interface cache payload for nas_id={} ifIndex={}: {}",
                    poll_target.target.id, sample.interface_index, error
                ),
            }
        }

        if let Err(error) = persist_interface_telemetry_batch(&pool, &rows).await {
            warn!(
                "[snmp_interface_poller] Failed to persist interface telemetry for nas_id={}: {}",
                poll_target.target.id, error
            );
        }

        // [2026-07-19] Codex
        // CHANGE  : Backfill if_speed_bps to DB when speed is discovered via SNMP.
        // REASON  : Interfaces without speed data cannot compute bandwidth_utilization_pct.
        // IMPACT  : NAS interface speed persistence; at most one UPDATE per interface per poll cycle.
        // REF     : NAS-IFSPEED-PERSIST-2026-07-19
        for (interface_index, speed_bps) in samples_ref.iter() {
            if let Some(speed) = speed_bps.filter(|s| *s > 0) {
                persist_speed_backfill(&pool, poll_target.target.id, *interface_index, speed).await;
            }
        }

        if let Some(cache) = cache_client {
            if let Err(error) = cache.hset_pipeline(cache_updates).await {
                warn!(
                    "[snmp_interface_poller] Failed to write interface hash for nas_id={}: {}",
                    poll_target.target.id, error
                );
            } else if let Err(error) = cache.expire(&redis_key, cache_ttl_secs).await {
                warn!(
                    "[snmp_interface_poller] Failed to set TTL for interface hash nas_id={}: {}",
                    poll_target.target.id, error
                );
            }
        }

        !rows.is_empty()
    }
}

// [2026-06-01] Codex
// CHANGE  : Group SNMP poller constructor inputs into a config struct to satisfy Clippy without changing runtime behavior.
// REASON  : The engine constructor had grown beyond the configured argument-count lint threshold.
// IMPACT  : Rust SNMP startup call sites only; no runtime behavior change.
// REF     : docs/architecture/inter_service_contracts.md
#[derive(Clone)]
pub struct SnmpPollerEngineConfig {
    pub state: SnmpEngineState,
    pub interval_seconds: u64,
    pub cache_client: Option<Arc<CacheClient>>,
    pub nats_client: Option<crate::queue::NatsClient>,
    pub db_pool: Option<sqlx::PgPool>,
    pub credential_manager: SharedCredentialManager,
    pub max_concurrent_targets: usize,
    pub request_timeout_ms: u64,
    pub request_retries: u8,
}

/// Asynchronous worker executing relaxed Asset Heartbeat polls incorporating strict HDD state boundaries.
pub struct SnmpPollerEngine {
    state: SnmpEngineState,
    interval: Duration,
    cache_client: Option<Arc<CacheClient>>,
    nats_client: Option<crate::queue::NatsClient>,
    db_pool: Option<sqlx::PgPool>,
    credential_manager: SharedCredentialManager,
    // [2026-05-26] Codex
    // CHANGE  : Store poller concurrency, timeout, and retry controls on the engine.
    // REASON  : SNMP stability controls must be applied consistently in every target polling cycle.
    // IMPACT  : SNMP target isolation, retry behavior, and staging pressure tuning.
    // REF     : NAS-RUST-SNMP-STABILITY
    max_concurrent_targets: usize,
    request_timeout: Duration,
    request_retries: u8,
}

impl SnmpPollerEngine {
    pub fn new(config: SnmpPollerEngineConfig) -> Self {
        Self {
            state: config.state,
            interval: Duration::from_secs(config.interval_seconds),
            cache_client: config.cache_client,
            nats_client: config.nats_client,
            db_pool: config.db_pool,
            credential_manager: config.credential_manager,
            max_concurrent_targets: config.max_concurrent_targets.clamp(1, 64),
            request_timeout: Duration::from_millis(config.request_timeout_ms.clamp(250, 10_000)),
            request_retries: config.request_retries.min(5),
        }
    }

    /// Spawns the background poll loop with smart state deduplication protecting the mechanical HDD storage bus.
    // ============================================================
    // 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
    // ============================================================
    // [2026-05-17] engineer@sistem.id
    // CHANGE      : Refactored SnmpPollerEngine to support concurrent, thread-safe target polling via tokio::spawn and futures_util::future::join_all, utilizing isolated ephemeral UDP sockets per target.
    // REASON      : The previous sequential target polling loop suffered from head-of-line blocking (HOLB) where a single offline or high-latency network device delayed the entire periodic telemetry update sequence.
    // RISK        : Ephemeral port exhaustion under high concurrent target counts, which is prevented by our bounded target limits and natural 5-minute poller cycle.
    // MITIGATION  : Binds one isolated ephemeral UDP socket per concurrent target task to prevent socket-level race conditions and response intercept overlap.
    // TESTING     : Compiles cleanly, fully validated by cargo check and unit tests.
    // APPROVAL    : Lead Systems Architect & Principal Network Engineer
    // REF         : none
    // ============================================================
    pub async fn start(self) {
        info!(
            "[snmp_poller] Starting Deep Native Rust SNMP Asset Heartbeat Poller with HDD Shield (interval={:?}, concurrency={}, timeout_ms={}, retries={})",
            self.interval,
            self.max_concurrent_targets,
            self.request_timeout.as_millis(),
            self.request_retries
        );

        let mut ticker = tokio::time::interval(self.interval);
        let target_failures: std::sync::Arc<dashmap::DashMap<String, u32>> =
            std::sync::Arc::new(dashmap::DashMap::new());

        loop {
            ticker.tick().await;

            let mut target_addrs = Vec::new();
            if let Some(pool) = &self.db_pool {
                #[derive(sqlx::FromRow)]
                struct NasRow {
                    id: i32,
                    nasname: String,
                    shortname: Option<String>,
                    community: Option<String>,
                    snmp_version: Option<String>,
                    snmp_port: Option<i32>,
                    snmp_security_name: Option<String>,
                    snmp_auth_protocol: Option<String>,
                    snmp_auth_password: Option<String>,
                    snmp_priv_protocol: Option<String>,
                    snmp_priv_password: Option<String>,
                    model: Option<String>,
                    vendor: Option<String>,
                    management_mac: Option<String>,
                    firmware_version: Option<String>,
                }
                // [2026-08-20] [randyhartonosetiawan23@mhs.politala.ac.id]
                // CHANGE  : Query targets where is_monitored = true (regardless of whether RADIUS is_enabled is true).
                // REASON  : Access Points and switches with SNMP enabled must be polled even if they do not act as RADIUS clients.
                // IMPACT  : Rust SNMP telemetry for APs, switches, and non-AAA network assets.
                // REF     : NAS-AP-SNMP-POLLER-2026-08-20
                match sqlx::query_as::<_, NasRow>(
                    "SELECT id, nasname, shortname, community, snmp_version, snmp_port, snmp_security_name, snmp_auth_protocol, snmp_auth_password, snmp_priv_protocol, snmp_priv_password, model, vendor, management_mac, firmware_version FROM nas WHERE (is_deleted = false OR is_deleted IS NULL) AND is_monitored = true AND nasname != '' AND nasname != '0.0.0.0'"
                )
                .fetch_all(pool)
                .await
                {
                    Ok(rows) => {
                        for row in rows {
                            let auth_pass = row.snmp_auth_password.as_ref().map(|p| self.credential_manager.get_raw_secret(p));
                            let priv_pass = row.snmp_priv_password.as_ref().map(|p| self.credential_manager.get_raw_secret(p));

                            target_addrs.push(NasTarget {
                                id: row.id,
                                ip: row.nasname.clone(),
                                addr: format!("{}:{}", row.nasname, row.snmp_port.unwrap_or(161)),
                                short_name: row.shortname.unwrap_or_default(),
                                community: row.community.unwrap_or_else(|| "public".to_string()),
                                snmp_version: row.snmp_version.unwrap_or_else(|| "v2c".to_string()),
                                mac: row.management_mac.unwrap_or_else(|| "00:00:00:00:00:00".to_string()),
                                model: row.model.unwrap_or_else(|| "Unknown Model".to_string()),
                                fw: row.firmware_version.unwrap_or_else(|| "Unknown Firmware".to_string()),
                                vendor: row.vendor.unwrap_or_else(|| "Unknown Vendor".to_string()),
                                security_name: row.snmp_security_name,
                                auth_protocol: row.snmp_auth_protocol,
                                auth_password: auth_pass,
                                priv_protocol: row.snmp_priv_protocol,
                                priv_password: priv_pass,
                            });
                        }
                    }
                    Err(e) => {
                        error!("[snmp_poller] Failed to query dynamic NAS targets from DB: {}", e);
                    }
                }
            }

            if !target_addrs.is_empty() {
                // [2026-05-26] Codex
                // CHANGE  : Use runtime-configured semaphore limit for SNMP target polling.
                // REASON  : Staging pressure and NAS count vary; hard-coded concurrency blocks safe tuning.
                // IMPACT  : SNMP poller resource isolation and rollback-safe tuning.
                // REF     : NAS-RUST-SNMP-STABILITY
                let semaphore =
                    std::sync::Arc::new(tokio::sync::Semaphore::new(self.max_concurrent_targets));
                let total_targets = target_addrs.len();
                let jitter_window_ms = self.interval.as_millis().min(60_000) as u64;
                let mut futures = Vec::new();
                for (idx, target) in target_addrs.into_iter().enumerate() {
                    let stagger_ms = if total_targets > 1 && jitter_window_ms > 0 {
                        (idx as u64 * jitter_window_ms) / total_targets as u64
                    } else {
                        0
                    };
                    let fail_count = target_failures.get(&target.ip).map_or(0, |r| *r);
                    if !should_attempt_after_failures(fail_count) {
                        if fail_count == 5 {
                            warn!(
                                "[snmp_poller] Circuit breaker opened for {} after {} consecutive failures",
                                target.ip, fail_count
                            );
                        }
                        *target_failures.entry(target.ip.clone()).or_insert(0) += 1;
                        continue;
                    }
                    if fail_count >= 5 {
                        info!(
                            "[snmp_poller] Circuit breaker half-open probe for {} after {} failed/skipped cycles",
                            target.ip, fail_count
                        );
                    }
                    let state_clone = self.state.clone();
                    let cache_clone = self.cache_client.clone();
                    let nats_clone = self.nats_client.clone();
                    let db_clone = self.db_pool.clone();
                    let sem_clone = semaphore.clone();
                    let request_timeout = self.request_timeout;
                    let request_retries = self.request_retries;
                    let fail_map = target_failures.clone();
                    let target_ip = target.ip.clone();

                    futures.push(tokio::spawn(async move {
                        let _permit = match sem_clone.acquire_owned().await {
                            Ok(permit) => permit,
                            Err(error) => {
                                error!(
                                    "[snmp_poller] Failed to acquire concurrency permit: {}",
                                    error
                                );
                                return;
                            },
                        };
                        if stagger_ms > 0 {
                            tokio::time::sleep(std::time::Duration::from_millis(stagger_ms)).await;
                        }
                        let ok = Self::poll_single_target(
                            target,
                            state_clone,
                            cache_clone,
                            nats_clone,
                            db_clone,
                            request_timeout,
                            request_retries,
                        )
                        .await;
                        if ok {
                            fail_map.insert(target_ip, 0);
                        } else {
                            *fail_map.entry(target_ip).or_insert(0) += 1;
                        }
                    }));
                }
                let _ = futures_util::future::join_all(futures).await;
            }
        }
    }

    /// Optimized highly concurrent worker method to poll a single target NAS device.
    async fn poll_single_target(
        target: NasTarget,
        state: SnmpEngineState,
        cache_client: Option<Arc<CacheClient>>,
        nats_client: Option<crate::queue::NatsClient>,
        db_pool: Option<sqlx::PgPool>,
        request_timeout: Duration,
        request_retries: u8,
    ) -> bool {
        let target_addr: SocketAddr = match target.addr.parse() {
            Ok(a) => a,
            Err(_) => return false,
        };

        // Query dynamic metadata from device (MAC, Vendor, Model, Firmware) only if not already resolved.
        // This avoids redundant SNMP walks/gets every 30 seconds on already resolved devices.
        let needs_discovery = target.mac == "00:00:00:00:00:00"
            || target.mac.is_empty()
            || target.vendor == "Unknown Vendor"
            || target.vendor.is_empty()
            || target.model == "Unknown Model"
            || target.model.is_empty()
            // [2026-05-26] Codex
            // CHANGE  : Include firmware in metadata discovery freshness checks.
            // REASON  : Firmware is part of the NAS identity contract and reading it avoids dead state in the SNMP target model.
            // IMPACT  : Rust SNMP metadata discovery and compiler warning cleanup.
            // REF     : NAS-RUST-SNMP-STABILITY
            || target.fw == "Unknown Firmware"
            || target.fw.is_empty();

        if needs_discovery {
            match discover_nas_metadata(&target).await {
                Ok(meta) => {
                    log::info!(
                        "[snmp_poller] Dynamically resolved metadata for NAS {}: MAC={}, Vendor={}, Model={}, FW={}",
                        target.ip,
                        meta.mac_address,
                        meta.vendor,
                        meta.model,
                        meta.firmware_version
                    );
                },
                Err(e) => {
                    log::warn!(
                        "[snmp_poller] Dynamic metadata discovery failed for NAS {}: {}",
                        target.ip,
                        e
                    );
                },
            }
        }

        let version_byte = match target.snmp_version.as_str() {
            "v1" => Some(0u8),
            "v2c" | "" => Some(1u8),
            _ => None, // v3 or unknown
        };

        let mut snmp_results = HashMap::new();
        let mut snmp_poll_latency_ms = 0.0;
        let mut trapper_batch = Vec::new();
        // [2026-05-26] Codex
        // CHANGE  : Track explicit SNMP poll failure reason for Redis/UI freshness state.
        // REASON  : Operators need timeout/no-schema/auth failure visibility without fabricated metric values.
        // IMPACT  : telemetry:nas:{id}:state contract and NAS detail/table status messages.
        // REF     : NAS-RUST-SNMP-STABILITY
        let mut snmp_error_reason: Option<String> = None;

        // [2026-06-06] Codex
        // CHANGE  : Track per-batch sample counters to surface partial polls as
        //           a distinct telemetry_state ("degraded") rather than a binary
        //           healthy/inactive outcome.
        // REASON  : Two-state binary surface hides partial-success conditions
        //           and misleads operators on data freshness.
        // IMPACT  : poll_single_target v1/v2c branch, status_map, NATS payload.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let mut batches_total: u32 = 0;
        let mut batches_with_valid_response: u32 = 0;
        let mut batches_with_numeric_sample: u32 = 0;
        let mut saw_numeric_sample = false;

        let vendor_key = target.vendor.to_lowercase();
        let oid_catalog_cache_key = format!("snmp:oid_catalog:{}:{}", target.id, vendor_key);
        let generic_oid_catalog_cache_key = format!("snmp:oid_catalog:{}:generic", target.id);

        let mut oid_rows: Vec<OidCatalogRow> = Vec::new();
        if let Some(cache) = &cache_client {
            let schema_key = format!("telemetry:nas:{}:schema", target.id);
            if let Ok(Some(items)) = cache.get::<Vec<OidSchemaItem>>(&schema_key).await {
                // [2026-05-18] engineer@sistem.id
                // CHANGE  : Normalized metric_name resolved from Redis utilizing map_zabbix_metric_name.
                // REASON  : Ensures that Zabbix item names like "System Uptime" are converted to canonical lower-case identifiers (e.g. "uptime"), enabling direct state and telemetry hash resolution.
                // IMPACT  : SnmpPoller Redis schema resolution
                // REF     : none
                for item in items {
                    let metric_name = map_zabbix_metric_name(&item.name, &item.key);
                    oid_rows.push(OidCatalogRow {
                        oid: item.oid,
                        zabbix_key: Some(item.key),
                        metric_name,
                        data_type: "integer".to_string(),
                    });
                }
                log::debug!(
                    "[snmp_poller] Resolved {} OID definitions from Redis DB 2 for NAS {}",
                    oid_rows.len(),
                    target.ip
                );
            }
        }

        {
            if let Some(cached_rows) = get_oid_catalog_cache().get(&oid_catalog_cache_key) {
                oid_rows = merge_missing_canonical_oid_rows(oid_rows, cached_rows);
            } else if let Some(pool) = &db_pool {
                // [2026-06-06] Codex
                // CHANGE  : Rewrite OID catalog lookup to use UNION ALL and NOT EXISTS.
                // REASON  : Preserve the same result set while avoiding the expensive NOT IN and dedupe path during SNMP poll startup.
                // IMPACT  : Rust SNMP poller startup latency and repeated OID catalog lookups.
                // REF     : none
                let oids_query = sqlx::query_as::<_, OidCatalogRow>(
                    r#"
                    SELECT c.oid, c.zabbix_key, c.metric_name, c.data_type
                    FROM nas_oid_catalog c
                    JOIN nas_oid_mapping m ON c.id = m.catalog_id
                    WHERE m.nas_id = $1 AND m.enabled = true
                    UNION ALL
                    SELECT c.oid, c.zabbix_key, c.metric_name, c.data_type
                    FROM nas_oid_catalog c
                    WHERE LOWER(c.vendor) = LOWER($2)
                      AND NOT EXISTS (
                          SELECT 1
                          FROM nas_oid_mapping m
                          WHERE m.nas_id = $1 AND m.catalog_id = c.id
                      )
                    "#,
                )
                .bind(target.id)
                .bind(&target.vendor)
                .fetch_all(pool)
                .await;

                if let Ok(rows) = oids_query {
                    get_oid_catalog_cache().insert(oid_catalog_cache_key.clone(), rows.clone());
                    oid_rows = merge_missing_canonical_oid_rows(oid_rows, rows);
                }
            }
        }

        // [2026-05-24] Antigravity
        // CHANGE  : Fallback to 'Generic' SNMP OID catalog query if vendor-specific mappings are empty
        // REASON  : Ensures that newly added NAS devices of unrecognized or generic vendors can still query standard/generic OIDs.
        // IMPACT  : snmp/mod.rs poller engine logic
        // REF     : none
        if oid_rows.is_empty() {
            if let Some(cached_rows) = get_oid_catalog_cache().get(&generic_oid_catalog_cache_key) {
                oid_rows = cached_rows;
            } else if let Some(pool) = &db_pool {
                log::debug!(
                    "[snmp_poller] No specific OID definitions found for vendor '{}' on NAS {}. Falling back to 'Generic' OIDs.",
                    target.vendor,
                    target.ip
                );
                let generic_query = sqlx::query_as::<_, OidCatalogRow>(
                    r#"
                    SELECT oid, zabbix_key, metric_name, data_type
                    FROM nas_oid_catalog c
                    WHERE LOWER(c.vendor) = 'generic'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM nas_oid_mapping m
                          WHERE m.nas_id = $1 AND m.catalog_id = c.id
                      )
                    "#,
                )
                .bind(target.id)
                .fetch_all(pool)
                .await;

                if let Ok(rows) = generic_query {
                    get_oid_catalog_cache()
                        .insert(generic_oid_catalog_cache_key.clone(), rows.clone());
                    oid_rows = rows;
                }
            }
        }

        if !oid_rows.is_empty() {
            // [2026-06-06] Codex
            // CHANGE  : Build (or reuse) a ParsedOidBatch per (nas_id, vendor)
            //           pair so the per-cycle OID parsing happens only on
            //           cache miss.
            // REASON  : extract_oids and the per-OID row.clone() were paid
            //           on every poll, even though the same OID rows are
            //           cached separately and rarely change.
            // IMPACT  : On cache hit, the entire loop below is replaced
            //           by a single refcount bump on the cached Arc.
            // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
            let batch_cache_key = format!("snmp:parsed_oid_batch:{}:{}", target.id, vendor_key);
            let batch: Arc<ParsedOidBatch> =
                if let Some(cached) = get_parsed_oid_batch_cache().get(&batch_cache_key) {
                    cached
                } else {
                    let mut clean_oid_to_rows: HashMap<String, Vec<OidCatalogRow>> = HashMap::new();
                    let mut clean_oids = Vec::new();

                    // [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
                    // CHANGE  : Preserve every metric row that maps to the same cleaned OID.
                    // REASON  : Duplicate catalog rows can target the same scalar OID; the
                    //           previous HashMap insert overwrote one row.
                    // IMPACT  : Rust SNMP poller, NAS memory/storage telemetry contracts.
                    // REF     : NAS-DUPLICATE-OID-2026-07-06
                    for row in &oid_rows {
                        let extracted = extract_oids(&row.oid);
                        for clean in extracted {
                            let clean = normalized_oid(&clean).to_string();
                            if !clean_oid_to_rows.contains_key(&clean) {
                                clean_oids.push(clean.clone());
                            }
                            clean_oid_to_rows
                                .entry(clean)
                                .or_default()
                                .push(row.clone());
                        }
                    }

                    let new_batch = Arc::new(ParsedOidBatch {
                        clean_oids,
                        clean_oid_to_rows,
                    });
                    get_parsed_oid_batch_cache().insert(batch_cache_key, new_batch.clone());
                    new_batch
                };

            if !batch.clean_oids.is_empty() {
                let oid_refs: Vec<&str> = batch
                    .clean_oids
                    .iter()
                    .map(|s: &String| s.as_str())
                    .collect();
                let is_v3 =
                    target.snmp_version.to_lowercase() == "v3" || target.snmp_version == "3";

                if is_v3 {
                    if let (Some(user), Some(ap), Some(pp)) = (
                        &target.security_name,
                        &target.auth_password,
                        &target.priv_password,
                    ) {
                        let v3_client = crate::snmp::v3::SnmpV3Client::new(
                            target.addr.clone(),
                            user,
                            ap,
                            pp,
                            target.auth_protocol.as_deref().unwrap_or("sha256"),
                            target.priv_protocol.as_deref().unwrap_or("aes256"),
                        );

                        match v3_client {
                            Ok(client) => {
                                for attempt in 0..=request_retries {
                                    let send_time = Instant::now();
                                    match tokio::time::timeout(
                                        request_timeout,
                                        client.get_oids(&oid_refs),
                                    )
                                    .await
                                    {
                                        Ok(Ok(results)) => {
                                            snmp_poll_latency_ms =
                                                send_time.elapsed().as_secs_f64() * 1000.0;
                                            for (res_oid, res_val) in results {
                                                let res_oid_clean = res_oid.trim_start_matches('.');
                                                if let Some(rows) =
                                                    rows_for_response_oid(&batch, res_oid_clean)
                                                {
                                                    for row in rows {
                                                        if let Some(z_key) = &row.zabbix_key {
                                                            trapper_batch.push(TrapperData {
                                                                host: target.short_name.clone(),
                                                                key: z_key.clone(),
                                                                value: res_val.clone(),
                                                            });
                                                        }
                                                        if let Ok(num_val) = res_val.parse::<i64>()
                                                        {
                                                            snmp_results.insert(
                                                                row.metric_name.clone(),
                                                                num_val,
                                                            );
                                                        }
                                                    }
                                                }
                                            }
                                            if !snmp_results.is_empty() {
                                                snmp_error_reason = None;
                                                break;
                                            }
                                            snmp_error_reason =
                                                Some("snmp_no_numeric_sample".to_string());
                                        },
                                        Ok(Err(e)) => {
                                            snmp_error_reason =
                                                Some("snmp_v3_poll_failed".to_string());
                                            if attempt == request_retries {
                                                crate::metrics::inc_snmp_poll_errors();
                                                error!(
                                                    "[snmp_poller] v3 error for {}: {}",
                                                    target.ip, e
                                                );
                                            }
                                        },
                                        Err(_) => {
                                            snmp_error_reason = Some("snmp_timeout".to_string());
                                            if attempt == request_retries {
                                                crate::metrics::inc_snmp_poll_errors();
                                                warn!(
                                                    "[snmp_poller] v3 timeout for {} after {:?}",
                                                    target.ip, request_timeout
                                                );
                                            }
                                        },
                                    }
                                }
                            },
                            Err(e) => {
                                snmp_error_reason = Some("snmp_v3_config_error".to_string());
                                crate::metrics::inc_snmp_poll_errors();
                                error!("[snmp_poller] v3 config error for {}: {}", target.ip, e);
                            },
                        }
                    } else {
                        snmp_error_reason = Some("snmp_v3_credentials_missing".to_string());
                        crate::metrics::inc_snmp_poll_errors();
                        warn!("[snmp_poller] v3 credentials missing for {}", target.ip);
                    }
                } else {
                    // [2026-05-26] Codex
                    // CHANGE  : Add bounded retry/timeout handling for v1/v2c UDP polling.
                    // REASON  : A slow or offline NAS must not block the cycle or write fake healthy telemetry.
                    // IMPACT  : SNMP timeout behavior, Redis state reason, and poll error metrics.
                    // REF     : NAS-RUST-SNMP-STABILITY
                    match UdpSocket::bind("0.0.0.0:0").await {
                        Ok(socket) => {
                            // [2026-06-06] Codex
                            // CHANGE  : Derive a unique request_id per (cycle, batch, attempt)
                            //           so the recv-side can detect stale or cross-target
                            //           responses via request_id mismatch.
                            // REASON  : The previous code re-used constant 1002 for every
                            //           request, allowing any in-flight response to be
                            //           mis-mapped to the most recent batch/attempt.
                            // IMPACT  : poll_single_target request_id validation contract.
                            // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                            let cycle_prefix: i32 = (std::time::SystemTime::now()
                                .duration_since(std::time::UNIX_EPOCH)
                                .unwrap_or_default()
                                .as_secs()
                                as i32)
                                & 0xFFFF;

                            for (batch_index, oid_batch) in
                                oid_refs.chunks(SNMP_HEARTBEAT_OIDS_PER_REQUEST).enumerate()
                            {
                                batches_total += 1;
                                let mut batch_had_valid_response = false;
                                let mut batch_had_numeric_sample = false;
                                let batch_start = batch_index * SNMP_HEARTBEAT_OIDS_PER_REQUEST;
                                let batch_clean_oids =
                                    &batch.clean_oids[batch_start..batch_start + oid_batch.len()];
                                // payload is constructed inside the inner for-attempt loop
                                // (see below) so each attempt carries a unique request_id.

                                for attempt in 0..=request_retries {
                                    let sent_request_id: i32 = cycle_prefix
                                        .wrapping_mul(10_000)
                                        .wrapping_add((batch_index as i32).wrapping_mul(100))
                                        .wrapping_add(attempt as i32);
                                    let payload = SnmpZeroCopyCodec::encode_get_request(
                                        version_byte.unwrap_or(1),
                                        &target.community,
                                        sent_request_id,
                                        oid_batch,
                                    );
                                    let send_time = Instant::now();
                                    if let Err(e) = socket.send_to(&payload, target_addr).await {
                                        snmp_error_reason = Some("snmp_send_failed".to_string());
                                        if attempt == request_retries && !saw_numeric_sample {
                                            crate::metrics::inc_snmp_poll_errors();
                                            error!(
                                                "[snmp_poller] send failed for {}: {}",
                                                target.ip, e
                                            );
                                        }
                                        continue;
                                    }

                                    let mut resp_buf = [0u8; 4096];
                                    match tokio::time::timeout(
                                        request_timeout,
                                        socket.recv_from(&mut resp_buf),
                                    )
                                    .await
                                    {
                                        Ok(Ok((size, src_addr))) => {
                                            // [2026-06-06] Codex
                                            // CHANGE  : Validate the UDP source IP and the
                                            //           request_id echoed by the agent before
                                            //           accepting the response.
                                            // REASON  : Constant 1002 + ephemeral port reuse
                                            //           can deliver a stale or cross-target
                                            //           response into the wrong batch.
                                            // IMPACT  : poll_single_target correctness under
                                            //           concurrent/retried polling.
                                            // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
                                            if src_addr.ip() != target_addr.ip() {
                                                snmp_error_reason =
                                                    Some("snmp_response_src_mismatch".to_string());
                                                crate::metrics::inc_snmp_poll_errors();
                                                warn!(
                                                    "[snmp_poller] response from unexpected source {} for target {} (sent req_id={})",
                                                    src_addr.ip(),
                                                    target.ip,
                                                    sent_request_id
                                                );
                                                continue;
                                            }
                                            snmp_poll_latency_ms =
                                                send_time.elapsed().as_secs_f64() * 1000.0;
                                            let parsed =
                                                SnmpZeroCopyCodec::decode_poller_response_with_id(
                                                    Bytes::copy_from_slice(&resp_buf[..size]),
                                                );
                                            let (received_request_id, raw_results) = match parsed {
                                                Some((id, results)) => (id, results),
                                                None => {
                                                    snmp_error_reason = Some(
                                                        "snmp_response_unparseable".to_string(),
                                                    );
                                                    crate::metrics::inc_snmp_poll_errors();
                                                    warn!(
                                                        "[snmp_poller] response had no parseable request_id for {} (sent req_id={})",
                                                        target.ip, sent_request_id
                                                    );
                                                    continue;
                                                },
                                            };
                                            if received_request_id != sent_request_id {
                                                snmp_error_reason =
                                                    Some("snmp_response_id_mismatch".to_string());
                                                crate::metrics::inc_snmp_poll_errors();
                                                warn!(
                                                    "[snmp_poller] response request_id mismatch for {}: sent={}, got={}",
                                                    target.ip, sent_request_id, received_request_id
                                                );
                                                continue;
                                            }
                                            batch_had_valid_response = true;

                                            for (alias, val) in &raw_results {
                                                if let Some(idx_str) = alias.strip_prefix("val_") {
                                                    if let Ok(idx) = idx_str.parse::<usize>() {
                                                        if idx < batch_clean_oids.len() {
                                                            let clean_oid = &batch_clean_oids[idx];
                                                            if let Some(rows) = batch
                                                                .clean_oid_to_rows
                                                                .get(clean_oid)
                                                            {
                                                                for row in rows {
                                                                    if let Some(z_key) =
                                                                        &row.zabbix_key
                                                                    {
                                                                        trapper_batch.push(
                                                                            TrapperData {
                                                                                host: target
                                                                                    .short_name
                                                                                    .clone(),
                                                                                key: z_key.clone(),
                                                                                value: val
                                                                                    .to_string(),
                                                                            },
                                                                        );
                                                                    }
                                                                    snmp_results.insert(
                                                                        row.metric_name.clone(),
                                                                        *val,
                                                                    );
                                                                }
                                                                batch_had_numeric_sample = true;
                                                            }
                                                        }
                                                    }
                                                }
                                            }

                                            if batch_had_numeric_sample {
                                                saw_numeric_sample = true;
                                                break;
                                            }
                                            snmp_error_reason =
                                                Some("snmp_no_numeric_sample".to_string());
                                        },
                                        Ok(Err(e)) => {
                                            snmp_error_reason =
                                                Some("snmp_recv_failed".to_string());
                                            if attempt == request_retries && !saw_numeric_sample {
                                                crate::metrics::inc_snmp_poll_errors();
                                                error!(
                                                    "[snmp_poller] recv failed for {}: {}",
                                                    target.ip, e
                                                );
                                            }
                                        },
                                        Err(_) => {
                                            snmp_error_reason = Some("snmp_timeout".to_string());
                                            if attempt == request_retries && !saw_numeric_sample {
                                                crate::metrics::inc_snmp_poll_errors();
                                                warn!(
                                                    "[snmp_poller] timeout for {} after {:?}",
                                                    target.ip, request_timeout
                                                );
                                            }
                                        },
                                    }
                                }
                                if batch_had_valid_response {
                                    batches_with_valid_response += 1;
                                }
                                if batch_had_numeric_sample {
                                    batches_with_numeric_sample += 1;
                                }
                            }
                        },
                        Err(e) => {
                            snmp_error_reason = Some("snmp_socket_bind_failed".to_string());
                            crate::metrics::inc_snmp_poll_errors();
                            error!(
                                "[snmp_poller] Ephemeral UDP socket bind failed for target {}: {}",
                                target.ip, e
                            );
                        },
                    }
                }
            } else {
                snmp_error_reason = Some("snmp_oid_extract_empty".to_string());
            }
        } else {
            snmp_error_reason = Some("snmp_oid_schema_missing".to_string());
        }

        // Push to Zabbix Trapper
        if !trapper_batch.is_empty() {
            let config = crate::config::Config::global();
            let trapper =
                ZabbixTrapper::new(config.zabbix_server_host.clone(), config.zabbix_server_port);
            if let Err(e) = trapper.send_batch(trapper_batch).await {
                warn!(
                    "[snmp_poller] Failed to push metrics to Zabbix for {}: {}",
                    target.ip, e
                );
            }
        }

        // [2026-05-31] Codex
        // CHANGE  : Keep absent SNMP OID samples nullable instead of synthesizing zero utilization.
        // REASON  : A missing vendor OID is not equivalent to a measured zero and must remain visible to operators.
        // IMPACT  : Rust SNMP state accuracy and NAS no-data presentation.
        // REF     : NAS-TELEMETRY-ACCURACY
        // [2026-07-07] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Normalize SNMP CPU utilization before publishing Redis/NATS telemetry.
        // REASON  : Some MikroTik OID mappings can return raw or mismatched samples above 100%; invalid live CPU must stay nullable so FastAPI can use verified DB/Zabbix fallback instead of showing impossible percentages.
        // IMPACT  : Rust SNMP Redis contract, NATS telemetry updates, NAS detail/list frontend CPU display.
        // REF     : NAS-SNMP-CPU-TEMP-STABILITY-2026-07-07
        let cpu_dyn =
            normalize_cpu_percent(snmp_results.get("cpu_load").map(|&value| value as f64));
        let catalog_mem_dyn = snmp_results
            .get("memory_used")
            .zip(snmp_results.get("memory_total"))
            .filter(|(used, total)| **used >= 0 && **total > 0 && used <= total)
            .map(|(used, total)| (*used as f64 / *total as f64) * 100.0);
        let catalog_storage_dyn = snmp_results
            .get("storage_used")
            .zip(snmp_results.get("storage_total"))
            .filter(|(used, total)| **used >= 0 && **total > 0 && used <= total)
            .map(|(used, total)| (*used as f64 / *total as f64) * 100.0);

        // [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
        // CHANGE  : Discover and aggregate typed HOST-RESOURCES-MIB rows at runtime.
        // REASON  : Table indices and allocation units belong to the device, not a
        //           vendor-wide static catalog. Runtime type evidence must win.
        // IMPACT  : Memory/storage percent, storage bytes, and source/reason metadata.
        // REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
        let hr_storage_deadline = request_timeout.saturating_mul(3);
        let (hr_storage_metrics, hr_storage_failure) = match tokio::time::timeout(
            hr_storage_deadline,
            poll_hr_storage_metrics(&target, request_timeout),
        )
        .await
        {
            Ok(Ok(metrics)) => (Some(metrics), None),
            Ok(Err(error)) => {
                warn!(
                    "[snmp_poller] HOST-RESOURCES storage discovery failed for {}: {}",
                    target.ip, error
                );
                (None, Some("hr_storage_discovery_failed".to_string()))
            },
            Err(_) => {
                warn!(
                    "[snmp_poller] HOST-RESOURCES storage discovery timed out for {} after {:?}",
                    target.ip, hr_storage_deadline
                );
                (None, Some("hr_storage_discovery_timeout".to_string()))
            },
        };
        let discovered_memory_percent = hr_storage_metrics
            .as_ref()
            .and_then(HrStorageMetrics::memory_percent);
        let discovered_storage_percent = hr_storage_metrics
            .as_ref()
            .and_then(HrStorageMetrics::storage_percent);
        let mem_dyn = discovered_memory_percent.or(catalog_mem_dyn);
        let storage_dyn = discovered_storage_percent.or(catalog_storage_dyn);
        let memory_metric_source = if discovered_memory_percent.is_some() {
            Some("host_resources_discovery")
        } else if catalog_mem_dyn.is_some() {
            Some("catalog")
        } else {
            None
        };
        let storage_metric_source = if discovered_storage_percent.is_some() {
            Some("host_resources_discovery")
        } else if catalog_storage_dyn.is_some() {
            Some("catalog")
        } else {
            None
        };
        let memory_metric_reason = if mem_dyn.is_some() {
            None
        } else if let Some(metrics) = &hr_storage_metrics {
            Some(
                if metrics.memory_type_present {
                    "hr_storage_memory_sample_invalid"
                } else {
                    "hr_storage_ram_absent"
                }
                .to_string(),
            )
        } else {
            hr_storage_failure.clone()
        };
        let storage_metric_reason = if storage_dyn.is_some() {
            None
        } else if let Some(metrics) = &hr_storage_metrics {
            Some(
                if metrics.fixed_disk_type_present {
                    "hr_storage_fixed_disk_sample_invalid"
                } else {
                    "hr_storage_fixed_disk_absent"
                }
                .to_string(),
            )
        } else {
            hr_storage_failure
        };
        let mut cpu_temp = snmp_results.get("temperature").map(|&v| v as i32);
        if let Some(t) = cpu_temp {
            if t > 200 {
                cpu_temp = Some(t / 10);
            }
        }

        let mut total_rx: i64 = 0;
        let mut total_tx: i64 = 0;
        let mut active_sessions: i64 = 0;
        let mut interfaces: Vec<InterfaceMetric> = Vec::new();

        if let Some(cache) = &cache_client {
            let flows_key = format!("cniap:nas:{}:flow", target.id);
            if let Ok(Some(rx_str)) = cache.hget(&flows_key, "traffic_in_bps").await {
                total_rx = rx_str.parse().unwrap_or(0);
            }
            if let Ok(Some(tx_str)) = cache.hget(&flows_key, "traffic_out_bps").await {
                total_tx = tx_str.parse().unwrap_or(0);
            }
            // [2026-06-01] Codex
            // CHANGE  : Read active sessions from the canonical Rust radius hash only.
            // REASON  : The legacy IP-keyed sessions fallback is deprecated and would reintroduce stale source ambiguity.
            // IMPACT  : Rust SNMP snapshot freshness and backend overlay consistency.
            // REF     : docs/architecture/inter_service_contracts.md
            let radius_key = format!("cniap:nas:{}:radius", target.id);
            if let Ok(Some(value)) = cache.hget(&radius_key, "active_sessions").await {
                active_sessions = value.parse().unwrap_or(0);
            }
            let ifaces_key = format!("cniap:nas:{}:interfaces", target.id);
            if let Ok(values) = cache.hgetall(&ifaces_key).await {
                if !values.is_empty() {
                    let mut parsed_interfaces: Vec<InterfaceMetric> = values
                        .into_values()
                        .filter_map(|value| serde_json::from_str::<InterfaceMetric>(&value).ok())
                        .collect();
                    parsed_interfaces.sort_by_key(|interface| interface.index);
                    interfaces = parsed_interfaces;
                }
            }
        }

        let sec = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let uptime_ticks = snmp_results.get("uptime").map(|&v| v as u64).unwrap_or(0);
        // [2026-05-24] Antigravity
        // CHANGE  : Replaced fake/placeholder uptime generator (3600 + sec%1000) with honest 0 uptime value
        // REASON  : Ensures telemetry validity by not fabricating fake uptime metrics (e.g. "1h 7m") when SNMP queries fail or are unmapped.
        // IMPACT  : snmp/mod.rs poller engine logic
        // REF     : none
        let uptime_sec = if uptime_ticks > 0 {
            uptime_ticks / 100
        } else {
            0
        };

        // [2026-05-26] Codex
        // CHANGE  : Derive SNMP active state from real decoded samples and avoid fabricated storage totals.
        // REASON  : Failed or unmapped polls must surface as stale/inactive instead of healthy-looking fake telemetry.
        // IMPACT  : Rust SNMP Redis contract, queue publish gating, NAS UI freshness display.
        // REF     : NAS-RUST-SNMP-STABILITY
        // [2026-06-07] Codex
        // CHANGE  : Derive a 3-state telemetry outcome while preserving the
        //           non-batched SNMPv3 success path.
        // REASON  : v1/v2c heartbeat requests now expose per-batch counters,
        //           but SNMPv3 polling uses a separate client path. Treating
        //           batches_total == 0 as inactive would mislabel successful
        //           SNMPv3 samples as snmp_no_batches.
        // IMPACT  : status_map telemetry_state, reason, NATS payload, link_status_up.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
        let (telemetry_state_str, reason_str) = derive_telemetry_state(
            batches_total,
            batches_with_numeric_sample,
            batches_with_valid_response,
            snmp_results.is_empty(),
            snmp_error_reason,
        );
        let snmp_active = matches!(telemetry_state_str, "healthy" | "degraded");
        let poll_seen_at = chrono::Utc::now().to_rfc3339();

        let new_metrics = AssetHeartbeatMetrics {
            nas_id: Some(target.id.to_string()),
            nas_ip: target.ip.to_string(),
            uptime_seconds: uptime_sec,
            cpu_temperature: cpu_temp,
            storage_total_bytes: hr_storage_metrics
                .as_ref()
                .and_then(|metrics| metrics.storage_total_bytes),
            storage_used_bytes: hr_storage_metrics
                .as_ref()
                .and_then(|metrics| metrics.storage_used_bytes),
            link_status_up: snmp_active,
            last_polled_timestamp: sec,
        };

        state
            .asset_metrics
            .insert(target.ip.to_string(), new_metrics.clone());

        if let Some(cache) = &cache_client {
            // [2026-05-31] Codex
            // CHANGE  : Give the SNMP poller sole ownership of a namespaced channel key.
            // REASON  : ICMP, SNMP, and accounting writers must not overwrite each other's state.
            // IMPACT  : Rust SNMP Redis writes and backend compatibility reads.
            // REF     : NAS-REDIS-CHANNEL-OWNERSHIP
            let redis_key = format!("cniap:nas:{}:snmp", target.id);
            let status_map = serde_json::json!({
                "status": if snmp_active { "online" } else { "snmp_unavailable" },
                "is_snmp_active": snmp_active,
                "telemetry_state": telemetry_state_str,
                "reason": reason_str,
                // [2026-05-25] Codex
                // CHANGE  : Separate SNMP poll timing from the shared latency field.
                // REASON  : ICMP remains the authoritative UI latency source; SNMP poll duration is diagnostic only.
                // IMPACT  : Rust SNMP poller Redis state and downstream telemetry consumers.
                // REF     : NAS-ICMP-LATENCY-SOURCE-OF-TRUTH
                "snmp_poll_latency_ms": snmp_poll_latency_ms,
                "cpu_percent": cpu_dyn,
                "memory_percent": mem_dyn,
                "memory_metric_source": memory_metric_source,
                "memory_metric_reason": memory_metric_reason.clone(),
                "storage_percent": storage_dyn,
                "storage_size_bytes": new_metrics.storage_total_bytes,
                "storage_metric_source": storage_metric_source,
                "storage_metric_reason": storage_metric_reason.clone(),
                "storage_semantics": "aggregate_fixed_disk",
                "snmp_profile_version": "host-resources-v1",
                "cpu_temperature": new_metrics.cpu_temperature,
                "last_seen": if snmp_active { Some(poll_seen_at.clone()) } else { None },
                "uptime_seconds": new_metrics.uptime_seconds,
                "traffic_in_bps": total_rx,
                "traffic_out_bps": total_tx,
                "active_sessions": active_sessions,
                "interfaces": interfaces.clone(),
            });
            if let Err(e) = cache.set(&redis_key, &status_map, 900).await {
                warn!(
                    "[snmp_poller] Failed to persist Redis state for nas_id={}: {}",
                    target.id, e
                );
            }
        }

        // [2026-05-26] Codex
        // CHANGE  : Publish SNMP telemetry queue updates only after a real successful sample.
        // REASON  : Failed polls should update Redis reason state, not refresh DB last_seen with fake metrics.
        // IMPACT  : device_status freshness, WebSocket NAS status, and stale SNMP UI behavior.
        // REF     : NAS-RUST-SNMP-STABILITY
        if snmp_active {
            let nats_subject = format!("telemetry.nas.{}.update", target.id);

            // [2026-07-27] Fix: SNMP must NOT claim is_online — only ICMP knows reachability.
            // SNMP being active means the SNMP agent responded, NOT that the NAS is reachable
            // via ICMP. The is_online field is ICMP's responsibility (Go engine nasmonitor).
            // Including it here overstates availability when ICMP fails but SNMP works.
            let realtime_update = serde_json::json!({
                "nas_id": target.id,
                "nas_ip": target.ip,
                "last_seen": poll_seen_at,
                "timestamp": poll_seen_at,
                "is_snmp_active": true,
                "telemetry_state": telemetry_state_str,
                "reason": reason_str,
                "cpu_percent": cpu_dyn,
                "memory_percent": mem_dyn,
                "memory_metric_source": memory_metric_source,
                "memory_metric_reason": memory_metric_reason,
                "storage_percent": storage_dyn,
                "storage_size_bytes": new_metrics.storage_total_bytes,
                "storage_metric_source": storage_metric_source,
                "storage_metric_reason": storage_metric_reason,
                "storage_semantics": "aggregate_fixed_disk",
                "snmp_profile_version": "host-resources-v1",
                "cpu_temperature": cpu_temp,
                "traffic_in_bps": total_rx,
                "traffic_out_bps": total_tx,
                "uptime_seconds": new_metrics.uptime_seconds,
                "active_sessions": active_sessions,
                "interfaces": interfaces,
                "source": "rust_engine",
                "channel": "snmp",
                "contract_version": "nas.telemetry.v1",
                "subject": nats_subject,
            });

            // [2026-05-31] Codex
            // CHANGE  : Make NATS the sole realtime NAS telemetry fan-out path after legacy RabbitMQ cutover removal.
            // REASON  : Full migration must remove duplicate transports so telemetry ownership stays clean and resource usage stays predictable.
            // IMPACT  : Rust SNMP NATS delivery, backend realtime consumers, and NAS telemetry contract cleanup.
            // REF     : docs/architecture/inter_service_contracts.md
            if let Some(nats) = &nats_client {
                if let Err(e) = nats.publish(&nats_subject, &realtime_update).await {
                    warn!(
                        "[snmp_poller] NATS publish failed for nas_id={}: {}",
                        target.id, e
                    );
                }
            }
        }

        snmp_active
    }
}

/// Asynchronous Trap Receiver featuring built-in Debounce Rate Limiting to prevent HDD disk thrashing.
pub struct SnmpTrapReceiverEngine {
    port: u16,
    state: SnmpEngineState,
    cache_client: Option<Arc<CacheClient>>,
    nats_client: Option<crate::queue::NatsClient>,
}

impl SnmpTrapReceiverEngine {
    pub fn new(
        port: u16,
        state: SnmpEngineState,
        cache_client: Option<Arc<CacheClient>>,
        nats_client: Option<crate::queue::NatsClient>,
    ) -> Self {
        Self {
            port,
            state,
            cache_client,
            nats_client,
        }
    }

    pub async fn start(self) {
        info!(
            "[snmp_trap] Starting Native Zero-Copy SNMP Trap Receiver with Debounce Shield on UDP port {}",
            self.port
        );
        let bind_addr = format!("0.0.0.0:{}", self.port);

        let socket = match UdpSocket::bind(&bind_addr).await {
            Ok(s) => s,
            Err(e) => {
                warn!(
                    "[snmp_trap] UDP port {} already bound or protected: {}",
                    self.port, e
                );
                return;
            },
        };

        let mut buf = [0u8; 2048];
        // [DEBOUNCE SHIELD] Suppress physical disk write bursts arriving closer than 10 seconds per target IP
        let debounce_window = Duration::from_secs(10);

        loop {
            match socket.recv_from(&mut buf).await {
                Ok((len, src_addr)) => {
                    let packet_span = Bytes::copy_from_slice(&buf[..len]);
                    let ip_str = src_addr.ip().to_string();

                    // [DEBOUNCE SHIELD] Evaluate disk access rate limit instantaneously
                    let now = Instant::now();
                    let mut is_throttled = false;

                    if let Some(last_seen) = self.state.trap_debounce_guard.get(&ip_str) {
                        if now.duration_since(*last_seen) < debounce_window {
                            is_throttled = true;
                        }
                    }

                    if is_throttled {
                        // Process in RAM but skip mechanical disk propagation
                        info!(
                            "[snmp_trap] Debounce shield triggered for source {}. Suppressing immediate disk flush.",
                            ip_str
                        );
                        continue;
                    }

                    // Register arrival instant to protect storage platters
                    self.state.trap_debounce_guard.insert(ip_str.clone(), now);
                    info!(
                        "[snmp_trap] Received non-throttled trap notification ({} bytes) from source: {}",
                        len, src_addr
                    );

                    // [2026-05-12] Antigravity
                    // CHANGE  : Parameterized decode_response call to pass authentic source IP and dynamic nas_id resolution.
                    // REASON  : Full alignment with anti-hallucination protocols under Rule 6, ensuring traps reflect verifiable operational source targets.
                    if let Some(parsed_metrics) =
                        SnmpZeroCopyCodec::decode_trap(packet_span, &ip_str)
                    {
                        let mut nas_id_opt: Option<String> = None;
                        if let Some(existing) = self.state.asset_metrics.get(&ip_str) {
                            nas_id_opt = existing.nas_id.clone();
                        }

                        let mut final_metrics = parsed_metrics.clone();
                        final_metrics.nas_id = nas_id_opt.clone();
                        self.state
                            .asset_metrics
                            .insert(ip_str.clone(), final_metrics);

                        // [2026-05-31] Codex
                        // CHANGE  : Persist and publish sparse trap facts only.
                        // REASON  : Trap packets do not measure CPU, memory, bandwidth, ICMP RTT, or online status.
                        // IMPACT  : Rust trap Redis state and NATS payload accuracy.
                        // REF     : NAS-TELEMETRY-ACCURACY
                        let observed_at = chrono::Utc::now().to_rfc3339();
                        let trap_event = serde_json::json!({
                            "nas_id": nas_id_opt,
                            "nas_ip": ip_str,
                            "observed_at": observed_at,
                            "trap_received": true,
                            "link_status": if parsed_metrics.link_status_up { "up" } else { "down" },
                        });
                        if let Some(cache) = &self.cache_client {
                            let redis_key = format!("cniap:nas:{}:snmp:trap", ip_str);
                            if let Err(e) = cache.set(&redis_key, &trap_event, 900).await {
                                warn!(
                                    "[snmp_trap] Failed to persist trap state for {}: {}",
                                    ip_str, e
                                );
                            }
                        }
                        if let Some(nats) = &self.nats_client {
                            let nats_subject = format!("telemetry.nas.{}.trap", ip_str);
                            if let Err(e) = nats.publish(&nats_subject, &trap_event).await {
                                warn!("[snmp_trap] NATS publish failed for {}: {}", ip_str, e);
                            }
                        }
                    }
                },
                Err(e) => {
                    error!("[snmp_trap] Receive error on socket: {}", e);
                },
            }
        }
    }
}

// [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Let HOST-RESOURCES type-bearing keys override stale display names.
// REASON  : A key ending in hrStorageSize.Memory is RAM even if a stale Zabbix
//           item name calls it storage_total.
// IMPACT  : Rust SNMP profile normalization for Redis/Zabbix and vendor catalogs.
// REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
fn map_zabbix_metric_name(name: &str, key: &str) -> String {
    let name_lower = name.to_lowercase();
    let key_lower = key.to_lowercase();
    let canonical_name = name_lower.replace([' ', '-'], "_");
    if key_lower.contains("hrstoragesize.memory") {
        "memory_total".to_string()
    } else if key_lower.contains("hrstorageused.memory") {
        "memory_used".to_string()
    } else if matches!(
        canonical_name.as_str(),
        "cpu_load"
            | "temperature"
            | "memory_total"
            | "memory_used"
            | "storage_total"
            | "storage_used"
            | "uptime"
    ) {
        canonical_name
    } else if name_lower.contains("temp") || key_lower.contains("temp") {
        "temperature".to_string()
    } else if name_lower.contains("cpu") || key_lower.contains("cpu") {
        "cpu_load".to_string()
    } else if name_lower.contains("storage") || key_lower.contains("storage") {
        if name_lower.contains("total") || key_lower.contains("total") {
            "storage_total".to_string()
        } else {
            "storage_used".to_string()
        }
    } else if name_lower.contains("memory") || key_lower.contains("memory") {
        if name_lower.contains("total") || key_lower.contains("total") {
            "memory_total".to_string()
        } else {
            "memory_used".to_string()
        }
    } else if name_lower.contains("uptime") || key_lower.contains("uptime") {
        "uptime".to_string()
    } else {
        name.to_string()
    }
}

// [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Merge fallback OID profiles by canonical metric instead of schema presence.
// REASON  : A partial Redis/Zabbix schema suppressed supported vendor OIDs for
//           CPU, temperature, and memory on otherwise healthy CCR2116 devices.
// IMPACT  : Rust SNMP profile resolution; primary mappings retain precedence.
// REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
fn merge_missing_canonical_oid_rows(
    mut primary_rows: Vec<OidCatalogRow>,
    fallback_rows: Vec<OidCatalogRow>,
) -> Vec<OidCatalogRow> {
    const CANONICAL_METRICS: [&str; 5] = [
        "cpu_load",
        "temperature",
        "memory_total",
        "memory_used",
        "uptime",
    ];

    let mut resolved_metrics: HashSet<String> = primary_rows
        .iter()
        .map(|row| row.metric_name.to_lowercase())
        .filter(|metric| CANONICAL_METRICS.contains(&metric.as_str()))
        .collect();

    for row in fallback_rows {
        let metric = row.metric_name.to_lowercase();
        if CANONICAL_METRICS.contains(&metric.as_str()) && resolved_metrics.insert(metric) {
            primary_rows.push(row);
        }
    }

    primary_rows
}

fn normalize_cpu_percent(value: Option<f64>) -> Option<f64> {
    value.filter(|sample| sample.is_finite() && (0.0..=100.0).contains(sample))
}

fn rows_for_response_oid<'a>(
    batch: &'a ParsedOidBatch,
    response_oid: &str,
) -> Option<&'a Vec<OidCatalogRow>> {
    batch.clean_oid_to_rows.get(normalized_oid(response_oid))
}

fn extract_oids(oid_field: &str) -> Vec<String> {
    let oid_field = oid_field.trim();
    let oid_field_lower = oid_field.to_ascii_lowercase();
    if oid_field_lower.starts_with("walk[") || oid_field_lower.starts_with("walk(") {
        return Vec::new();
    }

    let mut oids = Vec::new();
    if let Some(start) = oid_field.find('[') {
        if let Some(end) = oid_field.rfind(']') {
            let inner = &oid_field[start + 1..end];
            for part in inner.split(',') {
                let trimmed = part.trim();
                if !trimmed.is_empty() {
                    oids.push(trimmed.to_string());
                }
            }
        }
    } else {
        let trimmed = oid_field.trim();
        if !trimmed.is_empty() {
            oids.push(trimmed.to_string());
        }
    }
    oids
}

// [2026-05-17] engineer@sistem.id
// CHANGE  : Added comprehensive unit tests for SNMP zero-copy codec, trap decoding, and OID extraction.
// REASON  : Guarantee stability and code safety of the native SNMP subsystem as part of TDD standards.
// IMPACT  : snmp/mod.rs
// REF     : none

// ---------------------------------------------------------------------------
// [2026-06-07] Codex
// CHANGE  : Extract the 3-state telemetry decision into a pure helper for
//           unit testing.
// REASON  : v1/v2c heartbeat requests now expose per-batch counters, but
//           SNMPv3 polling uses a separate client path. Treating
//           batches_total == 0 as inactive would mislabel successful
//           SNMPv3 samples as snmp_no_batches.
// IMPACT  : status_map telemetry_state, reason, NATS payload, link_status_up.
// REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-06
// ---------------------------------------------------------------------------
fn derive_telemetry_state(
    batches_total: u32,
    batches_with_numeric_sample: u32,
    batches_with_valid_response: u32,
    snmp_results_empty: bool,
    snmp_error_reason: Option<String>,
) -> (&'static str, String) {
    if batches_total == 0 {
        if snmp_results_empty {
            (
                "inactive",
                snmp_error_reason.unwrap_or_else(|| "snmp_no_response".to_string()),
            )
        } else {
            ("healthy", String::new())
        }
    } else if batches_with_numeric_sample == batches_total {
        ("healthy", String::new())
    } else if batches_with_numeric_sample > 0 {
        (
            "degraded",
            format!(
                "snmp_partial_sample:{}/{} valid={}",
                batches_with_numeric_sample, batches_total, batches_with_valid_response
            ),
        )
    } else {
        (
            "inactive",
            snmp_error_reason.unwrap_or_else(|| "snmp_no_response".to_string()),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_cpu_percent_accepts_contract_range() {
        assert_eq!(normalize_cpu_percent(Some(0.0)), Some(0.0));
        assert_eq!(normalize_cpu_percent(Some(42.5)), Some(42.5));
        assert_eq!(normalize_cpu_percent(Some(100.0)), Some(100.0));
    }

    #[test]
    fn test_normalize_cpu_percent_rejects_invalid_samples() {
        assert_eq!(normalize_cpu_percent(Some(-0.1)), None);
        assert_eq!(normalize_cpu_percent(Some(430.0)), None);
        assert_eq!(normalize_cpu_percent(Some(f64::NAN)), None);
        assert_eq!(normalize_cpu_percent(None), None);
    }

    #[test]
    fn test_extract_oids_single() {
        let field = "1.3.6.1.2.1.1.3.0";
        let result = extract_oids(field);
        assert_eq!(result, vec!["1.3.6.1.2.1.1.3.0".to_string()]);
    }

    #[test]
    fn test_extract_oids_multiple() {
        let field = "[1.3.6.1.2.1.1.3.0, 1.3.6.1.2.1.25.1.1.0]";
        let result = extract_oids(field);
        assert_eq!(
            result,
            vec![
                "1.3.6.1.2.1.1.3.0".to_string(),
                "1.3.6.1.2.1.25.1.1.0".to_string()
            ]
        );
    }

    #[test]
    fn test_extract_oids_empty() {
        let field = "   ";
        let result = extract_oids(field);
        assert!(result.is_empty());
    }

    #[test]
    fn test_extract_oids_does_not_flatten_walk_roots_into_gets() {
        assert!(extract_oids("walk[1.3.6.1.2.1.25.2.3.1.2]").is_empty());
        assert!(extract_oids("walk(1.3.6.1.2.1.25.2.3.1.2)").is_empty());
    }

    #[test]
    fn test_encode_oid_standard() {
        let oid = "1.3.6.1.2.1.1.3.0";
        let encoded = SnmpZeroCopyCodec::encode_oid(oid);
        let expected = vec![0x06, 8, 0x2B, 6, 1, 2, 1, 1, 3, 0];
        assert_eq!(encoded, expected);
    }

    #[test]
    fn test_encode_oid_large_value() {
        // Value 128 should be encoded as [0x81, 0x00] (multibyte VLQ)
        let oid = "1.3.128";
        let encoded = SnmpZeroCopyCodec::encode_oid(oid);
        let expected = vec![0x06, 3, 43, 0x81, 0x00];
        assert_eq!(encoded, expected);
    }

    #[test]
    fn test_encode_get_request() {
        let oids = vec!["1.3.6.1.2.1.1.3.0"];
        let packet = SnmpZeroCopyCodec::encode_get_request(1, "public", 1234, &oids);
        assert!(!packet.is_empty());
        // Verify standard SNMP signature (Sequence type 0x30 at start)
        assert_eq!(packet[0], 0x30);
    }

    #[test]
    fn test_decode_poller_response() {
        // Construct a mock BER buffer containing a Gauge32 value (0x42)
        // Format: [Type, Length, Big-Endian Bytes...]
        let mut raw_bytes = vec![0x42, 2, 0x05, 0x20]; // 0x0520 = 1312
        // Pad the buffer to bypass standard SNMP minimal packet length validation (20 bytes)
        raw_bytes.resize(25, 0x00);
        let results = SnmpZeroCopyCodec::decode_poller_response(Bytes::from(raw_bytes));
        assert_eq!(results.get("val_0"), Some(&1312));
    }

    #[test]
    fn test_decode_poller_response_with_oids() {
        // Construct a mock BER SNMP response containing OID tags (0x06) to trigger the robust flat-scan
        let raw_bytes = vec![
            0x06, 5, 1, 2, 3, 4, 5, // OID 1
            0x02, 2, 0x05, 0x20, // Value 1 = 1312 (Integer)
            0x06, 5, 6, 7, 8, 9, 10, // OID 2
            0x43, 3, 0x01, 0x02, 0x03, // Value 2 = 66051 (TimeTicks)
        ];
        let results = SnmpZeroCopyCodec::decode_poller_response(Bytes::from(raw_bytes));
        assert_eq!(results.get("val_0"), Some(&1312));
        assert_eq!(results.get("val_1"), Some(&66051));
    }

    #[test]
    fn test_decode_poller_response_with_id_positive() {
        // Build a hand-rolled SNMPv2c GetResponse carrying request_id = 42.
        //
        //  30 1B                                  SEQUENCE, len 27
        //    02 01 01                             INTEGER 1 (v2c)
        //    04 06 70 75 62 6C 69 63              OCTET STRING "public"
        //    a2 12                                GetResponse-PDU, len 18
        //      02 04 00 00 00 2A                  INTEGER 42 (request_id)
        //      02 01 00                           INTEGER 0 (error-status)
        //      02 01 00                           INTEGER 0 (error-index)
        //      30 0A                              SEQUENCE varbind-list, len 10
        //        30 08                            SEQUENCE varbind, len 8
        //          06 05 01 03 06 01 02            OID 1.3.6.1.2 (truncated for brevity)
        //          02 01 2D                        INTEGER 45 (val_0)
        let raw_bytes: Vec<u8> = vec![
            0x30, 0x1B, 0x02, 0x01, 0x01, 0x04, 0x06, 0x70, 0x75, 0x62, 0x6C, 0x69, 0x63, 0xA2,
            0x12, 0x02, 0x04, 0x00, 0x00, 0x00, 0x2A, 0x02, 0x01, 0x00, 0x02, 0x01, 0x00, 0x30,
            0x0A, 0x30, 0x08, 0x06, 0x05, 0x01, 0x03, 0x06, 0x01, 0x02, 0x02, 0x01, 0x2D,
        ];
        let parsed =
            SnmpZeroCopyCodec::decode_poller_response_with_id(Bytes::from(raw_bytes.clone()));
        assert!(parsed.is_some(), "expected request_id to be captured");
        let (req_id, results) = parsed.unwrap();
        assert_eq!(req_id, 42);
        assert_eq!(results.get("val_0"), Some(&45));

        // Backwards-compat: the old wrapper must return the same varbind map.
        let legacy = SnmpZeroCopyCodec::decode_poller_response(Bytes::from(raw_bytes));
        assert_eq!(legacy.get("val_0"), Some(&45));
    }

    #[test]
    fn test_decode_poller_response_with_id_negative() {
        // Buffer with no parseable GetResponse PDU; only fallback flat scan
        // can match. This is the same shape used by the existing fallback test.
        let mut raw_bytes = vec![0x42, 2, 0x05, 0x20]; // Gauge32 = 1312
        raw_bytes.resize(25, 0x00);
        let parsed = SnmpZeroCopyCodec::decode_poller_response_with_id(Bytes::from(raw_bytes));
        assert!(
            parsed.is_none(),
            "fallback path must not fabricate a request_id"
        );

        // Old wrapper must still recover the value via the fallback scan.
        let legacy = SnmpZeroCopyCodec::decode_poller_response(Bytes::from(vec![
            0x42, 2, 0x05, 0x20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]));
        assert_eq!(legacy.get("val_0"), Some(&1312));
    }

    #[test]
    fn test_decode_trap() {
        // Construct a mock trap containing uptime (val_0) and temperature (val_1)
        let mut raw_bytes = vec![
            0x43, 2, 0x0E, 0x10, // TimeTicks (0x43), len 2, val 0x0E10 = 3600 (uptime)
            0x02, 1, 0x2D, // Integer (0x02), len 1, val 0x2D = 45 (temperature)
        ];
        // Pad the buffer to bypass standard SNMP minimal packet length validation (20 bytes)
        raw_bytes.resize(25, 0x00);
        let trap = SnmpZeroCopyCodec::decode_trap(Bytes::from(raw_bytes), "192.168.1.1");
        assert!(trap.is_some());
        let metrics = trap.unwrap();
        assert_eq!(metrics.nas_ip, "192.168.1.1");
        assert_eq!(metrics.uptime_seconds, 3600);
        assert_eq!(metrics.cpu_temperature, Some(45));
    }

    #[test]
    fn test_push_monitored_interface_oids_honors_bandwidth_flag() {
        let mut interface = MonitoredInterfaceConfig {
            interface_index: 7,
            interface_name: "ether7".to_string(),
            interface_alias: None,
            vlan_id: None,
            if_speed_bps: None,
            monitor_bandwidth: false,
            monitor_errors: false,
            monitor_discards: false,
        };
        let mut parsed_oids = Vec::new();
        let mut oid_lookup = HashMap::new();

        push_monitored_interface_oids(&mut parsed_oids, &mut oid_lookup, &interface);
        assert_eq!(parsed_oids.len(), 2);

        interface.monitor_bandwidth = true;
        interface.monitor_errors = true;
        interface.monitor_discards = true;
        parsed_oids.clear();
        oid_lookup.clear();

        push_monitored_interface_oids(&mut parsed_oids, &mut oid_lookup, &interface);
        assert_eq!(parsed_oids.len(), 16);
    }

    #[test]
    fn test_compute_counter_delta_handles_32bit_wrap() {
        let previous = u32::MAX as u64 - 5;
        let current = 3u64;
        assert_eq!(compute_counter_delta(previous, current, 32), Some(9));
    }

    #[test]
    fn test_compute_counter_delta_treats_low_previous_drop_as_reset() {
        assert_eq!(compute_counter_delta(120, 12, 32), None);
    }

    // [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Cover half-open recovery probes after the SNMP circuit breaker opens.
    // REASON  : Targets were skipped forever after five failures and could recover only after engine restart.
    // IMPACT  : SNMP heartbeat and interface poller target recovery.
    // REF     : NAS-SNMP-CIRCUIT-RECOVERY-2026-07-20
    #[test]
    fn test_circuit_breaker_allows_periodic_half_open_probe() {
        assert!(should_attempt_after_failures(0));
        assert!(should_attempt_after_failures(4));
        assert!(!should_attempt_after_failures(5));
        assert!(!should_attempt_after_failures(9));
        assert!(should_attempt_after_failures(10));
        assert!(!should_attempt_after_failures(11));
        assert!(should_attempt_after_failures(20));
    }

    // ---- derive_telemetry_state (Phase 0.1) ----

    #[test]
    fn test_derive_telemetry_state_healthy_with_results_no_batches() {
        // SNMPv3 non-batched success path: no per-batch counters, but results present.
        let (state, reason) = derive_telemetry_state(0, 0, 0, false, None);
        assert_eq!(state, "healthy");
        assert_eq!(reason, "");
    }

    #[test]
    fn test_derive_telemetry_state_inactive_no_batches_no_results_no_error() {
        let (state, reason) = derive_telemetry_state(0, 0, 0, true, None);
        assert_eq!(state, "inactive");
        assert_eq!(reason, "snmp_no_response");
    }

    #[test]
    fn test_derive_telemetry_state_inactive_no_batches_with_error() {
        let (state, reason) =
            derive_telemetry_state(0, 0, 0, true, Some("snmp_timeout".to_string()));
        assert_eq!(state, "inactive");
        assert_eq!(reason, "snmp_timeout");
    }

    #[test]
    fn test_derive_telemetry_state_healthy_all_numeric() {
        let (state, reason) = derive_telemetry_state(5, 5, 5, false, None);
        assert_eq!(state, "healthy");
        assert_eq!(reason, "");
    }

    #[test]
    fn test_derive_telemetry_state_degraded_partial_numeric() {
        let (state, reason) = derive_telemetry_state(5, 2, 4, false, None);
        assert_eq!(state, "degraded");
        assert_eq!(reason, "snmp_partial_sample:2/5 valid=4");
    }

    #[test]
    fn test_derive_telemetry_state_inactive_zero_numeric_with_error() {
        let (state, reason) =
            derive_telemetry_state(5, 0, 0, false, Some("snmp_parse_failure".to_string()));
        assert_eq!(state, "inactive");
        assert_eq!(reason, "snmp_parse_failure");
    }

    // [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Cover metric-level fallback and explicit storage classification.
    // REASON  : A partial Redis/Zabbix schema currently suppresses vendor OIDs and
    //           leaves supported CCR2116 CPU, temperature, and memory metrics null.
    // IMPACT  : Rust SNMP OID profile resolution and metric normalization tests.
    // REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    fn oid_row(metric_name: &str, oid: &str, key: &str) -> OidCatalogRow {
        OidCatalogRow {
            oid: oid.to_string(),
            zabbix_key: Some(key.to_string()),
            metric_name: metric_name.to_string(),
            data_type: "integer".to_string(),
        }
    }

    #[test]
    fn test_merge_missing_canonical_oid_rows_fills_partial_redis_schema() {
        let redis_rows = vec![oid_row(
            "uptime",
            "get[1.3.6.1.2.1.1.3.0]",
            "system.net.uptime[sysUpTime.0]",
        )];
        let vendor_rows = vec![
            oid_row(
                "cpu_load",
                "get[1.3.6.1.2.1.25.3.3.1.2.1]",
                "system.cpu.load[hrProcessorLoad.1]",
            ),
            oid_row(
                "temperature",
                "get[1.3.6.1.4.1.14988.1.1.3.11.0]",
                "sensor.temp.cpu[cpuTemperature.0]",
            ),
            oid_row(
                "memory_total",
                "get[1.3.6.1.2.1.25.2.3.1.5.65536]",
                "vm.memory.total[hrStorageSize.Memory]",
            ),
            oid_row(
                "memory_used",
                "get[1.3.6.1.2.1.25.2.3.1.6.65536]",
                "vm.memory.used[hrStorageUsed.Memory]",
            ),
        ];

        let merged = merge_missing_canonical_oid_rows(redis_rows, vendor_rows);
        let metrics: std::collections::HashSet<_> =
            merged.iter().map(|row| row.metric_name.as_str()).collect();

        assert_eq!(merged.len(), 5);
        assert!(metrics.contains("uptime"));
        assert!(metrics.contains("cpu_load"));
        assert!(metrics.contains("temperature"));
        assert!(metrics.contains("memory_total"));
        assert!(metrics.contains("memory_used"));
    }

    #[test]
    fn test_merge_missing_canonical_oid_rows_preserves_primary_metric_mapping() {
        let explicit_cpu_oid = "get[1.3.6.1.4.1.99999.1.0]";
        let redis_rows = vec![oid_row("cpu_load", explicit_cpu_oid, "cniap.cpu.explicit")];
        let vendor_rows = vec![oid_row(
            "cpu_load",
            "get[1.3.6.1.2.1.25.3.3.1.2.1]",
            "system.cpu.load[hrProcessorLoad.1]",
        )];

        let merged = merge_missing_canonical_oid_rows(redis_rows, vendor_rows);

        assert_eq!(merged.len(), 1);
        assert_eq!(merged[0].oid, explicit_cpu_oid);
    }

    #[test]
    fn test_merge_missing_canonical_oid_rows_excludes_unverified_storage() {
        let merged = merge_missing_canonical_oid_rows(
            Vec::new(),
            vec![
                oid_row(
                    "storage_total",
                    "get[1.3.6.1.2.1.25.2.3.1.5.65536]",
                    "vm.storage.total[hrStorageSize.Memory]",
                ),
                oid_row(
                    "storage_used",
                    "walk[1.3.6.1.2.1.25.2.3.1.6]",
                    "sns.storage.walk",
                ),
            ],
        );

        assert!(merged.is_empty());
    }

    #[test]
    fn test_map_zabbix_metric_name_uses_memory_type_over_stale_storage_name() {
        assert_eq!(
            map_zabbix_metric_name("storage_total", "vm.storage.total[hrStorageSize.Memory]",),
            "memory_total",
        );
        assert_eq!(
            map_zabbix_metric_name("Storage used", "vm.storage.used[hrStorageUsed.Memory]",),
            "memory_used",
        );
    }

    #[test]
    fn test_rows_for_response_oid_requires_exact_match() {
        let exact = oid_row(
            "memory_total",
            "get[1.3.6.1.2.1.25.2.3.1.5.65536]",
            "vm.memory.total[hrStorageSize.Memory]",
        );
        let root = oid_row("storage_used", "1.3.6.1.2.1.25.2.3.1.5", "sns.storage.walk");
        let mut clean_oid_to_rows = HashMap::new();
        clean_oid_to_rows.insert("1.3.6.1.2.1.25.2.3.1.5.65536".to_string(), vec![exact]);
        clean_oid_to_rows.insert("1.3.6.1.2.1.25.2.3.1.5".to_string(), vec![root]);
        let batch = ParsedOidBatch {
            clean_oids: Vec::new(),
            clean_oid_to_rows,
        };

        let rows = rows_for_response_oid(&batch, ".1.3.6.1.2.1.25.2.3.1.5.65536")
            .expect("exact scalar response should resolve");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].metric_name, "memory_total");
        assert!(rows_for_response_oid(&batch, ".1.3.6.1.2.1.25.2.3.1.5.999").is_none());
    }

    #[test]
    fn test_hr_storage_walk_accepts_exact_limit_and_rejects_overflow_probe() {
        assert!(validate_hr_storage_walk_size(HR_STORAGE_MAX_WALK_RESULTS).is_ok());
        assert!(validate_hr_storage_walk_size(HR_STORAGE_MAX_WALK_RESULTS + 1).is_err());
    }

    #[test]
    fn test_aggregate_hr_storage_metrics_uses_allocation_units_and_fixed_disk_sum() {
        let metrics = aggregate_hr_storage_samples(&[
            HrStorageRawSample {
                kind: HrStorageKind::Memory,
                allocation_unit_bytes: Some(1024),
                total_units: Some(16_777_216),
                used_units: Some(838_860),
            },
            HrStorageRawSample {
                kind: HrStorageKind::FixedDisk,
                allocation_unit_bytes: Some(1024),
                total_units: Some(131_072),
                used_units: Some(26_214),
            },
            HrStorageRawSample {
                kind: HrStorageKind::FixedDisk,
                allocation_unit_bytes: Some(4096),
                total_units: Some(1_000),
                used_units: Some(250),
            },
        ]);

        assert_eq!(metrics.memory_total_bytes, Some(17_179_869_184));
        assert_eq!(metrics.memory_used_bytes, Some(858_992_640));
        assert_eq!(metrics.storage_total_bytes, Some(138_313_728));
        assert_eq!(metrics.storage_used_bytes, Some(27_867_136));
    }
}
