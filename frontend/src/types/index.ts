// User Types (Admin)
export interface User {
    id: number;
    public_id: string;
    username: string;
    email: string;
    full_name: string | null;
    department: string | null;
    is_active: boolean;
    mfa_enabled: boolean;
    role_id: string | null;
    is_superuser: boolean;
    role_slug: string | null;
    role_name: string | null;
    last_login_at: string | null;
    last_login_ip: string | null;
    created_at: string;
    updated_at: string | null;
}

export interface UserCreate {
    username: string;
    email: string;
    password?: string;
    full_name?: string;
    department?: string;
    is_active?: boolean;
    mfa_enabled?: boolean;
    role_id?: string;
}

export type UserUpdate = Partial<UserCreate>;

// Radius User Types (End Users)
export interface RadiusAttribute {
    kind: 'check' | 'reply';
    attribute: string;
    op: string;
    value: string;
    is_sensitive?: boolean;
}

export interface RadiusUser {
    id: number;
    username: string;
    full_name: string | null;
    department: string | null;
    comment: string | null;
    is_active: boolean;
    groups: string[];
    custom_attributes: RadiusAttribute[];
    created_at: string | null;
    created_by: string | null;
    // Operational Telemetry
    active_sessions: number;
    total_usage_30d: number;
    // QoS / Quota Overrides
    bandwidth_limit_kbps?: number | null;
    upload_limit_kbps?: number | null;
    data_quota_mb?: number | null;
    time_quota_hours?: number | null;
}

export interface RadiusUserCreate {
    username: string;
    password: string;
    full_name?: string | null;
    department?: string | null;
    comment?: string | null;
    groups: string[];
    custom_attributes: RadiusAttribute[];
    bandwidth_limit_kbps?: number | null;
    upload_limit_kbps?: number | null;
    data_quota_mb?: number | null;
    time_quota_hours?: number | null;
}

export interface RadiusUserUpdate {
    password?: string;
    full_name?: string | null;
    department?: string | null;
    comment?: string | null;
    groups?: string[];
    is_active?: boolean;
    custom_attributes?: RadiusAttribute[];
    bandwidth_limit_kbps?: number | null;
    upload_limit_kbps?: number | null;
    data_quota_mb?: number | null;
    time_quota_hours?: number | null;
}

// RADIUS Profile Types (Groups)
export interface RadiusProfile {
    id: number;
    name: string;
    description: string | null;
    tracking_mode: 'off' | 'coarse' | 'full';
    is_active: boolean;
    auto_disconnect_oldest: boolean;
    dynamic_bandwidth_split: boolean;
    simultaneous_use: number | null;
    session_timeout: number | null;
    schedule_days: string[] | null;
    schedule_start_time: string | null;
    schedule_end_time: string | null;
    mikrotik_address_list: string | null;
    mikrotik_group: string | null;
    bandwidth_profile_id: number | null;
    bandwidth_profile: {
        id: number;
        name: string;
        upload_limit_bps: number;
        download_limit_bps: number;
        mikrotik_rate_limit: string;
    } | null;
    attributes: RadiusAttribute[];
    created_at: string;
    updated_at: string | null;
    created_by: string | null;
}

export type RadiusProfileCreate = Omit<RadiusProfile, 'id' | 'created_at' | 'updated_at' | 'created_by' | 'bandwidth_profile'>;
export type RadiusProfileUpdate = Partial<RadiusProfileCreate>;

// NAS Types
// [2026-05-21] Codex
// CHANGE  : Add normalized NAS telemetry, flow summary, and discovery types.
// REASON  : NAS table/detail consume the backend-owned Rust telemetry contract.
// IMPACT  : Frontend NAS inventory, detail modal, and traffic drilldown queries.
// REF     : NAS-RUST-TELEMETRY-CONTRACT
export type NasTelemetryChannelState = 'healthy' | 'degraded' | 'stale' | 'inactive' | 'unknown';

export interface NasTelemetryChannel {
    state: NasTelemetryChannelState;
    last_seen: string | null;
    reason: string | null;
    source: string;
}

export interface NasTelemetryChannels {
    snmp: NasTelemetryChannel;
    icmp: NasTelemetryChannel;
    flow: NasTelemetryChannel;
    dns: NasTelemetryChannel;
    radius: NasTelemetryChannel;
}

export interface NasFlowPeer {
    ip: string;
    bytes: number;
    packets: number;
    flows: number;
}

export interface NasFlowSummary {
    nas_id: number;
    exporter: string;
    window_hours: number;
    state: NasTelemetryChannelState;
    latest_seen: string | null;
    bytes: number;
    packets: number;
    flows: number;
    top_sources: NasFlowPeer[];
    top_destinations: NasFlowPeer[];
    reason: string | null;
}

export interface DiscoveredNasInterface {
    interface_index: number;
    interface_name: string;
    interface_alias: string | null;
    if_speed_bps: number | null;
}

export interface NasInterfaceDiscoveryResult {
    nas_id: number;
    nas_name: string;
    discovered: DiscoveredNasInterface[];
    created_count: number;
    skipped_count: number;
    timestamp: string;
    error: string | null;
}

export type NasPortSampleState = 'fresh' | 'stale' | 'no_sample';

// [2026-07-17] OpenCode
// CHANGE  : Add source and quality metadata to the NAS port response contract.
// REASON  : The backend now distinguishes live Redis, historical fallback, and unavailable samples.
// IMPACT  : NAS detail consumers can present freshness and quality without inferring from null values.
// REF     : ADR-001-nas-read-model-v2-daily-ledger
export type NasPortMetricQuality = 'complete' | 'partial' | 'degraded' | 'unavailable';

export interface NasPortMetricMeta {
    source: 'redis_live' | 'timescaleddb_fallback' | 'none' | string;
    observed_at: string | null;
    state: NasPortSampleState;
    reason: string | null;
    quality: NasPortMetricQuality;
    scope: string | null;
    calculation_version: string;
}

export interface NasPortMetric {
    port_index: number;
    port_name: string;
    vlan_id: number | null;
    enabled: boolean;
    status: string | null;
    admin_status: string | null;
    speed_bps: number | null;
    throughput_in_mbps: number | null;
    throughput_out_mbps: number | null;
    errors_in: number | null;
    errors_out: number | null;
    discards_in: number | null;
    discards_out: number | null;
    bandwidth_utilization_pct: number | null;
    error_rate_in_pct: number | null;
    error_rate_out_pct: number | null;
    discard_rate_in_pct: number | null;
    discard_rate_out_pct: number | null;
    timestamp: string | null;
    sample_state: NasPortSampleState;
    sample_reason: string | null;
    metric_meta: NasPortMetricMeta | null;
}

export interface NasPortStatsResponse {
    nas_id: number;
    nas_name: string;
    ports: NasPortMetric[];
    total_throughput_mbps: number;
    total_errors: number;
    total_discards: number;
    timestamp: string;
    overall_sample_state: NasPortSampleState;
    metric_calculation_version: string;
}

export interface NasPortAnalyticsDataPoint {
    timestamp: string;
    avg_throughput_in_mbps: number;
    avg_throughput_out_mbps: number;
    total_bytes_in: number;
    total_bytes_out: number;
    peak_utilization_pct: number;
}

export interface NasPortAnalyticsResponse {
    nas_id: number;
    interface_index: number;
    bucket_interval: string;
    time_window: string;
    data: NasPortAnalyticsDataPoint[];
    summary_avg_in_mbps: number;
    summary_avg_out_mbps: number;
    summary_total_bytes_in: number;
    summary_total_bytes_out: number;
}

export interface Nas {
    id: number;
    nasname: string;
    shortname: string | null;
    type: string;
    ports: number | null;
    server: string | null;
    community: string | null;
    snmp_version: string;
    snmp_port: number;
    snmp_security_name: string | null;
    snmp_auth_protocol: string | null;
    snmp_auth_password: string | null;
    snmp_priv_protocol: string | null;
    snmp_priv_password: string | null;
    zabbix_host_id: string | null;
    zabbix_status: string | null; // [2026-05-16] Antigravity — synced from NasRead: Zabbix host status (1=Up, 2=Down)
    is_monitored: boolean;
    is_enabled: boolean;
    description: string | null;
    comment: string | null;
    tags: string[];
    aliases: string[];
    extra_data: Record<string, unknown>;

    // [OPERATIONAL IDENTITY]
    vendor: string | null;
    model: string | null;
    firmware_version: string | null;
    management_mac: string | null;
    interface_info: Record<string, unknown>;

    site_id: number | null;
    rack_id: number | null;
    room_id: number | null;
    rack_position: number | null;
    rack_face: string | null;
    secret: string; // Will be masked '********' from API

    // [GUEST POLICY] Per-NAS guest profile assignment
    guest_radius_profile_id: number | null;

    // [2026-05-16] Antigravity
    // CHANGE  : Synced Nas type with backend NasRead schema — added missing telemetry fields
    // REASON  : cpu_temperature, storage_size_bytes, zabbix_status, interfaces were absent causing
    //           NasRow override to be inconsistent and type-unsafe
    // IMPACT  : All NAS detail components, NasRow type consumers
    // REF     : GAP-4, backend/app/domains/radius/schemas/nas.py:NasRead

    // [2026-05-19] engineer@sistem.id
    // CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen to Nas interface.
    // REASON  : Supporting Solusi B (Model Status Ganda - NOC Grade) to define the new status fields in frontend types.
    // IMPACT  : Nas frontend type, nas components
    // REF     : none
    is_online: boolean;
    is_snmp_active: boolean;
    is_radius_active: boolean;
    last_radius_seen: string | null;
    // [2026-05-26] Codex
    // CHANGE  : Add Rust SNMP poll latency diagnostic to NAS type.
    // REASON  : NAS detail must show SNMP request duration separately from ICMP latency.
    // IMPACT  : NasDetailModal and NAS telemetry contracts.
    // REF     : NAS-RUST-SNMP-STABILITY
    snmp_poll_latency_ms: number | null;
    mac_address: string | null;
    cpu_percent: number | null;
    cpu_temperature: number | null;      // CPU thermal state in Celsius
    memory_percent: number | null;
    storage_percent: number | null;
    storage_size_bytes: number | null;   // Total storage capacity in bytes
    // [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Add resource metric provenance from the backend contract.
    // REASON  : The UI must distinguish discovered values from fallbacks/failures.
    // IMPACT  : NAS API and WebSocket telemetry typing.
    // REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    memory_metric_source?: string | null;
    memory_metric_reason?: string | null;
    storage_metric_source?: string | null;
    storage_metric_reason?: string | null;
    storage_semantics?: string | null;
    snmp_profile_version?: string | null;
    uptime_seconds: number | null;
    uptime_human: string | null;
    active_sessions: number | null;
    traffic_in_bps: number | null;
    traffic_out_bps: number | null;
    telemetry_channels?: NasTelemetryChannels;
    // [DATE: 2026-07-20] [randyhartonosetiawan23@mhs.politala.ac.id]
    // CHANGE  : Align the canonical NAS type with backend freshness metadata.
    // REASON  : NasRead always returns these fields, but the frontend contract omitted them.
    // IMPACT  : NAS list/detail live-state reconciliation and strict type checking.
    // REF     : NAS-FRESHNESS-FRONTEND-CONTRACT-2026-07-20
    overall_freshness_state: string;
    freshness_policy_version: string;

    // [TELEMETRY] Per-port interface granular metrics (from SNMP polling)
    interfaces: Array<{
        name: string;
        index: number;
        status: string;          // e.g. 'up' | 'down' | 'not_present'
        admin_status?: string | null;
        speed_bps: number;       // Physical port max speed
        traffic_in_bps: number;
        traffic_out_bps: number;
        packets_in?: number;
        packets_out?: number;
        observed_at?: string | null;
        sample_state?: NasPortSampleState;
        sample_reason?: string | null;
        errors_in?: number | null;
        errors_out?: number | null;
        discards_in?: number | null;
        discards_out?: number | null;
        bandwidth_utilization_pct?: number | null;
        description?: string;    // Interface description from SNMP ifDescr
        mac_address?: string;    // Per-interface MAC address
    }> | null;

    // Connectivity & SLA
    latency_ms: number | null;
    packet_loss: number | null;
    availability_pct: number | null;

    last_seen: string | null;

    // [ENRICHED] Join data
    site_name: string | null;
    rack_name: string | null;
    has_secret: boolean;

    created_at: string | null;
    created_by: string | null;
}

// [2026-05-19] engineer@sistem.id
// CHANGE  : Added is_snmp_active, is_radius_active, and last_radius_seen to NasCreate Omit list.
// REASON  : Ensures the newly added status fields are correctly excluded from NasCreate payload validation to satisfy strict TypeScript builds.
// IMPACT  : NasCreate frontend type, page forms
// REF     : none
export interface NasCreate extends Omit<Nas,
    'id' | 'created_at' | 'created_by' | 'secret' |
    'is_online' | 'cpu_percent' | 'memory_percent' | 'storage_percent' | 'uptime_seconds' | 'uptime_human' |
    'active_sessions' | 'traffic_in_bps' | 'traffic_out_bps' | 'last_seen' |
    'latency_ms' | 'packet_loss' | 'availability_pct' |
    'vendor' | 'model' | 'firmware_version' | 'management_mac' | 'interface_info' |
    'mac_address' | 'site_name' | 'rack_name' | 'has_secret' |
    'cpu_temperature' | 'storage_size_bytes' | 'zabbix_status' | 'interfaces' |
    'is_snmp_active' | 'is_radius_active' | 'last_radius_seen' | 'snmp_poll_latency_ms' |
    'overall_freshness_state' | 'freshness_policy_version' | 'guest_radius_profile_id' |
    'memory_metric_source' | 'memory_metric_reason' | 'storage_metric_source' |
    'storage_metric_reason' | 'storage_semantics' | 'snmp_profile_version'
> {
    secret: string;
    guest_radius_profile_id?: number | null;
    management_mac?: string | null;
}

export type NasUpdate = Partial<NasCreate>;

export interface NasHealthResult {
    nas_id: number;
    nasname: string;
    shortname: string | null;
    status: 'online' | 'offline' | 'unknown';
    latency_ms: number | null;
    packet_loss: number | null;
    availability_pct: number | null;
    last_check: string;
    error: string | null;
}

// Billing Types
export enum PlanType {
    POSTPAID = 'postpaid',
    PREPAID_QUOTA = 'prepaid_quota',
    PREPAID_TIME = 'prepaid_time'
}

export interface BandwidthProfile {
    id: number;
    name: string;
    description: string | null;
    upload_limit: number;      // bps
    download_limit: number;    // bps
    upload_burst_limit: number | null;
    download_burst_limit: number | null;
    upload_burst_threshold: number | null;
    download_burst_threshold: number | null;
    upload_burst_time: number | null;
    download_burst_time: number | null;
    priority: number;
    upload_min_limit: number | null;
    download_min_limit: number | null;
    max_data_mb: number | null;
    created_at: string;
    updated_at: string | null;
    created_by: string | null;
}

export type BandwidthProfileCreate = Omit<BandwidthProfile, 'id' | 'created_at' | 'updated_at' | 'created_by'>;
export type BandwidthProfileUpdate = Partial<BandwidthProfileCreate>;

export interface InternetPlan {
    id: number;
    name: string;
    slug: string;
    type: PlanType;
    price: number;
    currency: string;
    max_total_octets: number | null;
    max_daily_octets: number | null;
    validity_days: number;
    max_session_seconds: number | null;
    simultaneous_use: number;
    bandwidth_profile_id: number | null;
    is_active: boolean;
    bandwidth_profile: BandwidthProfile | null;
    created_at: string;
    updated_at: string | null;
}

export type InternetPlanCreate = Omit<InternetPlan, 'id' | 'created_at' | 'updated_at' | 'bandwidth_profile'>;
export type InternetPlanUpdate = Partial<InternetPlanCreate>;

// Analytics Types
export interface UsageBySite {
    site_name: string;
    upload_bytes: number;
    download_bytes: number;
    total_bytes: number;
    site_id?: number;
}

export interface UsageTrend {
    time_bucket: string;
    upload_bytes: number;
    download_bytes: number;
    total_bytes: number;
}

export interface TopUser {
    username: string;
    upload_bytes: number;
    download_bytes: number;
    total_bytes: number;
}

// RADIUS Session Types
export interface RadiusSession {
    username: string;
    nas_ip_address: string | null;
    framed_ip_address: string | null;
    acct_session_id: string | null;
    acct_start_time: string | null;
    acct_input_octets: number;
    acct_output_octets: number;
    duration_seconds: number | null;
    mac_address?: string | null;
    vendor?: string | null;
    hostname?: string | null;
    os?: string | null;
    device_type?: string | null;
}

export interface SessionCounts {
    active_sessions: number;
    today_sessions: number;
    unique_users_today: number;
}

export interface AccountingRecord {
    id: number;
    username: string;
    nasipaddress: string | null;
    framedipaddress: string | null;
    acctsessionid: string | null;
    acctstarttime: string | null;
    acctstoptime: string | null;
    acctsessiontime: number | null;
    acctinputoctets: number;
    acctoutputoctets: number;
    acctterminatecause: string | null;
    callingstationid: string | null;
}

export interface PostAuthLog {
    id: number;
    username: string;
    reply: string;        // Raw response (e.g. "Access-Accept")
    authdate: string;
    reply_category: "Access-Accept" | "Access-Reject" | "Challenge" | "other";
    is_success: boolean;
}

export interface UsageSummary {
    username: string;
    total_bytes_in: number;
    total_bytes_out: number;
    total_sessions: number;
    total_duration_seconds: number;
}

export interface DisconnectRequest {
    nas_ip: string;
    nas_secret: string;
    username?: string;
    session_id?: string;
}

// Topology Types
export interface Site {
    id: number;
    name: string;
    code: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
}

export type SiteCreate = Omit<Site, 'id' | 'created_at' | 'updated_at'>;
export type SiteUpdate = Partial<SiteCreate>;

export interface Building {
    id: number;
    site_id: number;
    name: string;
    code: string;
    floors: number;
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
    site?: Site;
}

export type BuildingCreate = Omit<Building, 'id' | 'created_at' | 'updated_at' | 'site'>;
export type BuildingUpdate = Partial<BuildingCreate>;

export interface Room {
    id: number;
    building_id: number;
    name: string;
    code: string;
    floor: number;
    room_type: string;
    capacity: number | null;
    description: string | null;
    created_at: string;
    updated_at: string | null;
    building?: Building;
}

export type RoomCreate = Omit<Room, 'id' | 'created_at' | 'updated_at' | 'building'>;
export type RoomUpdate = Partial<RoomCreate>;

export interface Rack {
    id: number;
    room_id: number;
    name: string;
    total_units: number;
    description: string | null;
    created_at: string;
    updated_at: string | null;
    room?: Room;
}

export type RackCreate = Omit<Rack, 'id' | 'created_at' | 'updated_at' | 'room'>;
export type RackUpdate = Partial<RackCreate>;

// IPAM Types
export interface Vlan {
    id: number;
    vlan_id: number;
    name: string;
    description: string | null;
    site_id: number | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
}

export type VlanCreate = Omit<Vlan, 'id' | 'created_at' | 'updated_at'>;
export type VlanUpdate = Partial<VlanCreate>;

export interface Subnet {
    id: number;
    cidr: string;
    vlan_id: number | null;
    gateway: string | null;
    dns_primary: string | null;
    dns_secondary: string | null;
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
}

export type SubnetCreate = Omit<Subnet, 'id' | 'created_at' | 'updated_at'>;
export type SubnetUpdate = Partial<SubnetCreate>;

// Audit Types
export interface AuditLog {
    id: number;
    timestamp: string;
    user_id: number | null;
    username: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    ip_address: string | null;
    user_agent: string | null;
    details: Record<string, unknown> | null;
    status: 'success' | 'failure';
}

export interface IpAccessRule {
    id: number;
    ip_address: string;
    rule_type: 'allow' | 'deny';
    description: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string | null;
}

export type IpAccessRuleCreate = Omit<IpAccessRule, 'id' | 'created_at' | 'updated_at'>;
export type IpAccessRuleUpdate = Partial<IpAccessRuleCreate>;

// Hotspot Types
export interface Voucher {
    id: number;
    code: string;
    plan_id: number;
    duration_minutes: number;
    bandwidth_limit_mbps?: number;
    is_used: boolean;
    used_by?: string;
    used_at?: string;
    expires_at?: string;
    created_at: string;
}

export interface VoucherBatch {
    id: number;
    name: string;
    plan_id: number;
    quantity: number;
    prefix: string;
    created_at: string;
}

export interface MacBinding {
    id: number;
    mac_address: string;
    user_id?: number;
    username?: string;
    device_name?: string;     // User-assigned name
    discovered_name?: string; // From DHCP telemetry
    vendor?: string;
    os?: {
        family: string | null;
        flavor: string | null;
    };
    device_type?: string;
    icon?: string;
    is_allowed: boolean;
    created_at: string;
}

export interface PortalConfig {
    enable_voucher: boolean;
    enable_guest_access: boolean;
    guest_policy_mode: 'global' | 'per_nas';
    guest_profile_group: string;
    guest_password: string;
    guest_radius_profile_id: number | null;
    enable_guest_cleanup: boolean;
    guest_retention_days: number;
}

export interface HotspotIdentity {
    id: number;
    username: string;
    email?: string;
    provider: 'google' | 'facebook' | 'apple' | 'voucher' | 'manual';
    full_name?: string;
    avatar_url?: string;
    last_login?: string;
    total_sessions: number;
    total_bytes: number;
}

export interface HotspotDevice {
    id: number;
    mac_address: string;
    vendor?: string;
    hostname?: string;
    os?: {
        family: string | null;
        flavor: string | null;
    };
    device_type?: 'access_point' | 'iot' | 'phone' | 'tablet' | 'laptop' | 'pc' | 'printer' | 'camera' | 'unknown';
    is_randomized?: boolean;
    icon?: string;
    identity_id?: number;
    identity_username?: string;
    is_whitelisted: boolean;
    is_blocked: boolean;
    first_seen: string;
    last_seen: string;
    last_nas_ip?: string;
}
// ═══════════════════════════════════════════════════════════════════════════════
// NAS OUTAGE AUDIT & SLA TYPES (Phase 1)
// ═══════════════════════════════════════════════════════════════════════════════
// [2026-07-03] OpenCode
// CHANGE  : Added NAS Outage Audit types for Phase 1.
// REASON  : Enable auditable downtime tracking, SLA calculation, service impact.
// REF     : Phase 1 — NAS Outage Audit & SLA

export type OutageStatus = 'open' | 'closed' | 'acknowledged' | 'maintenance';
export type OutageSeverity = 'critical' | 'major' | 'minor' | 'warning';
export type SignalSource = 'icmp' | 'snmp' | 'radius' | 'flow' | 'dns' | 'zabbix';

export interface NasOutageIncident {
    id: number;
    nas_id: number;
    opened_at: string;
    closed_at: string | null;
    duration_seconds: number | null;
    status: OutageStatus;
    severity: OutageSeverity;
    primary_signal: SignalSource | null;
    estimated_cause: string | null;
    cause_confidence: number | null;
    evidence_json: Record<string, unknown>;
    correlation_id: string | null;
    affected_sessions_count: number | null;
    sla_impact_seconds: number | null;
    maintenance_excluded_seconds: number;
    created_at: string;
    updated_at: string;
}

export interface NasOutageIncidentDetail extends NasOutageIncident {
    annotations: NasOutageAnnotation[];
}

export interface NasSlaPeriodSummary {
    period_label: string;
    period_hours: number;
    total_downtime_seconds: number;
    total_downtime_hours: number;
    uptime_percentage: number;
    sla_target_pct: number;
    sla_met: boolean;
    outage_count: number;
    total_outage_duration_seconds: number;
    mttr_seconds: number | null;
    mtbf_seconds: number | null;
    maintenance_excluded_seconds: number;
}

export interface NasSlaResponse {
    nas_id: number;
    nasname: string;
    sla_target_pct: number;
    periods: NasSlaPeriodSummary[];
}

export interface NasSlaSummaryResponse {
    total_nas: number;
    monitored_nas: number;
    within_sla_24h: number;
    within_sla_7d: number;
    within_sla_30d: number;
    breached_24h: number;
    breached_7d: number;
    breached_30d: number;
    overall_uptime_24h: number;
    overall_uptime_7d: number;
    overall_uptime_30d: number;
    sla_target_pct: number;
}

export interface NasOutageServiceImpact {
    id: number;
    outage_id: number;
    service_id: number;
    service_name: string | null;
    impact_level: string;
    started_at: string;
    ended_at: string | null;
    duration_seconds: number | null;
}

export interface NasOutageAnnotation {
    id: number;
    outage_id: number;
    action: string;
    annotation: string;
    previous_value: string | null;
    new_value: string | null;
    created_by: string;
    created_at: string;
}

export interface NasServiceStatus {
    service_id: number;
    service_name: string;
    service_type: string;
    criticality: string;
    sla_target_pct: number;
    overall_status: 'healthy' | 'degraded' | 'down';
    total_dependencies: number;
    healthy_dependencies: number;
    degraded_dependencies: number;
    down_dependencies: number;
    active_outages: number;
}

export interface ServiceCatalog {
    id: number;
    name: string;
    service_type: string;
    criticality: string;
    sla_target_pct: number;
    description: string | null;
    owner: string | null;
    is_active: boolean;
    created_at: string;
    updated_at: string;
}

export type ServiceCatalogCreate = Omit<ServiceCatalog, 'id' | 'created_at' | 'updated_at'>;
export type ServiceCatalogUpdate = Partial<ServiceCatalogCreate>;

export interface NasOutageAcknowledgeRequest {
    annotation: string;
}

export interface NasOutageResolveRequest {
    annotation: string;
    estimated_cause?: string;
    cause_confidence?: number;
}

export interface NasOutageOverrideRequest {
    annotation: string;
    field: 'estimated_cause' | 'severity';
    new_value: string;
}

export interface NasOutageAnnotateRequest {
    annotation: string;
}

export interface NasOutageOpenResponse {
    has_open_outage: boolean;
    outage: NasOutageIncident | null;
}

export interface NasStatusEvent {
    id: number;
    nas_id: number;
    signal_source: string;
    previous_state: string | null;
    new_state: string;
    observed_at: string | null;
    reason_code: string | null;
    confidence: number | null;
}
