/**
 * CNIAP Mock Data Generators
 * 
 * Generates realistic mock data for simulation and testing purposes.
 * All data is designed to mimic production characteristics.
 */

import { simulationConfig } from '../simulation.config';

// ====================
// Type Definitions
// ====================

export interface MockUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_admin: boolean;
  role: string;
  permissions: string[];
  mfa_enabled: boolean;
  created_at: string;
  last_login: string | null;
}

export interface MockRadiusUser {
  id: number;
  username: string;
  group_name: string;
  status: 'active' | 'suspended' | 'expired';
  profile_name: string;
  mac_address: string | null;
  simultaneous_use: number;
  data_quota_mb: number | null;
  data_used_mb: number;
  time_quota_minutes: number | null;
  time_used_minutes: number;
  valid_until: string | null;
  created_at: string;
  last_seen: string | null;
}

export interface MockSession {
  id: string;
  username: string;
  nas_ip_address: string;
  nas_port_id: string;
  calling_station_id: string;  // MAC
  framed_ip_address: string;
  session_start: string;
  session_duration: number;  // seconds
  input_octets: number;
  output_octets: number;
  terminate_cause: string | null;
  status: 'active' | 'terminated';
}

export interface MockNas {
  id: number;
  nasname: string;
  shortname: string;
  type: string;
  secret: string;
  server: string | null;
  ports: number;
  community: string | null;
  description: string;
  status: 'online' | 'offline' | 'warning';
  vendor: string;
  model: string;
  firmware_version: string;
  last_seen: string;
  uptime_seconds: number;
}

export interface MockSubnet {
  id: number;
  network: string;
  prefix_length: number;
  description: string;
  vlan_id: number | null;
  gateway: string;
  dns_primary: string;
  dns_secondary: string | null;
  total_hosts: number;
  used_hosts: number;
  utilization_percent: number;
  status: 'active' | 'reserved' | 'deprecated';
}

export interface MockAlert {
  id: string;
  type: 'critical' | 'warning' | 'info';
  source: string;
  message: string;
  timestamp: string;
  acknowledged: boolean;
  acknowledged_by: string | null;
  resolved: boolean;
  resolved_at: string | null;
}

export interface MockMetrics {
  timestamp: string;
  cpu_percent: number;
  memory_percent: number;
  disk_percent: number;
  network_in_mbps: number;
  network_out_mbps: number;
  active_sessions: number;
  requests_per_second: number;
}

// ====================
// Helper Functions
// ====================

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number, decimals: number = 2): number {
  return parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
}

function randomChoice<T>(items: readonly T[]): T {
  return items[randomInt(0, items.length - 1)];
}

function randomMac(): string {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    parts.push(randomInt(0, 255).toString(16).padStart(2, '0'));
  }
  return parts.join(':').toUpperCase();
}

function randomIp(base: string = '10.0'): string {
  return `${base}.${randomInt(0, 255)}.${randomInt(1, 254)}`;
}

function randomUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function pastDate(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return date.toISOString();
}

function randomPastDate(maxDaysAgo: number): string {
  return pastDate(randomInt(0, maxDaysAgo));
}

// ====================
// Data Generators
// ====================

const FIRST_NAMES = [
  'Ahmad', 'Budi', 'Citra', 'Dian', 'Eko', 'Fitri', 'Gita', 'Hendra',
  'Indra', 'Joko', 'Kartika', 'Lukman', 'Maya', 'Nanda', 'Oka', 'Putri',
  'Qori', 'Rini', 'Surya', 'Tina', 'Udin', 'Vina', 'Wawan', 'Yani', 'Zahra'
];

const LAST_NAMES = [
  'Pratama', 'Wijaya', 'Susanto', 'Permana', 'Hidayat', 'Santoso', 'Rahman',
  'Siregar', 'Harahap', 'Nasution', 'Lubis', 'Pardede', 'Siahaan', 'Simanjuntak'
];

const DEVICE_VENDORS = ['cisco', 'mikrotik', 'huawei', 'aruba', 'juniper'] as const;

const RADIUS_GROUPS = ['students', 'staff', 'faculty', 'guests', 'admin'] as const;

const ALERT_MESSAGES = [
  'High CPU utilization detected on device',
  'Interface down on switch port',
  'RADIUS authentication failure spike',
  'Memory usage exceeds threshold',
  'Backup job failed',
  'Certificate expiring soon',
  'Unusual traffic pattern detected',
  'Database connection pool exhausted',
  'Disk space running low',
  'BGP peer session down',
];

export function generateMockUser(id: number): MockUser {
  const firstName = randomChoice(FIRST_NAMES);
  const lastName = randomChoice(LAST_NAMES);
  const username = `${firstName.toLowerCase()}.${lastName.toLowerCase()}`;
  const isAdmin = randomFloat(0, 1) < 0.1;
  
  return {
    id,
    username,
    email: `${username}@campus.edu`,
    full_name: `${firstName} ${lastName}`,
    is_active: randomFloat(0, 1) > 0.05,
    is_admin: isAdmin,
    role: isAdmin ? 'admin' : randomChoice(['operator', 'viewer', 'helpdesk']),
    permissions: isAdmin 
      ? ['all:read', 'all:write', 'all:delete', 'admin:manage']
      : ['dashboard:read', 'users:read', 'sessions:read'],
    mfa_enabled: randomFloat(0, 1) < 0.3,
    created_at: randomPastDate(365),
    last_login: randomFloat(0, 1) > 0.1 ? randomPastDate(7) : null,
  };
}

export function generateMockRadiusUser(id: number): MockRadiusUser {
  const firstName = randomChoice(FIRST_NAMES);
  const lastName = randomChoice(LAST_NAMES);
  const group = randomChoice(RADIUS_GROUPS);
  const username = `${firstName.toLowerCase()}.${lastName.toLowerCase()}`;
  const statusOptions: MockRadiusUser['status'][] = ['active', 'suspended', 'expired'];
  const statusWeights = [0.85, 0.1, 0.05];
  
  let status: MockRadiusUser['status'] = 'active';
  const r = Math.random();
  let cumulative = 0;
  for (let i = 0; i < statusOptions.length; i++) {
    cumulative += statusWeights[i];
    if (r < cumulative) {
      status = statusOptions[i];
      break;
    }
  }
  
  const dataQuota = group === 'students' ? randomInt(5000, 20000) : null;
  const timeQuota = group === 'guests' ? randomInt(60, 480) : null;
  
  return {
    id,
    username,
    group_name: group,
    status,
    profile_name: `${group}_default`,
    mac_address: randomFloat(0, 1) < 0.3 ? randomMac() : null,
    simultaneous_use: group === 'guests' ? 1 : randomInt(1, 5),
    data_quota_mb: dataQuota,
    data_used_mb: dataQuota ? randomInt(0, dataQuota) : randomInt(0, 50000),
    time_quota_minutes: timeQuota,
    time_used_minutes: timeQuota ? randomInt(0, timeQuota) : randomInt(0, 10000),
    valid_until: status === 'expired' ? randomPastDate(30) : 
      group === 'guests' ? pastDate(-randomInt(1, 30)) : null,
    created_at: randomPastDate(180),
    last_seen: status === 'active' ? randomPastDate(7) : randomPastDate(30),
  };
}

export function generateMockSession(username?: string): MockSession {
  const isActive = randomFloat(0, 1) < 0.7;
  const duration = isActive ? randomInt(60, 28800) : randomInt(60, 86400);
  const bytesMultiplier = duration / 3600;
  
  return {
    id: randomUuid(),
    username: username || `user${randomInt(1000, 9999)}`,
    nas_ip_address: randomIp('192.168'),
    nas_port_id: `GigabitEthernet0/${randomInt(1, 48)}`,
    calling_station_id: randomMac(),
    framed_ip_address: randomIp('10.10'),
    session_start: pastDate(isActive ? 0 : randomInt(1, 7)),
    session_duration: duration,
    input_octets: Math.floor(randomFloat(100, 5000) * bytesMultiplier * 1024 * 1024),
    output_octets: Math.floor(randomFloat(10, 500) * bytesMultiplier * 1024 * 1024),
    terminate_cause: isActive ? null : randomChoice([
      'User-Request', 'Session-Timeout', 'Admin-Reboot', 'Port-Error', 'NAS-Request'
    ]),
    status: isActive ? 'active' : 'terminated',
  };
}

export function generateMockNas(id: number): MockNas {
  const vendor = randomChoice(DEVICE_VENDORS);
  const models: Record<typeof vendor, string[]> = {
    cisco: ['C9200-48P', 'C9300-24T', 'C3850-24S', 'ISR4331'],
    mikrotik: ['CCR1036-8G-2S+', 'RB4011iGS+', 'CRS326-24G-2S+', 'hAP ac3'],
    huawei: ['S5735-L48T4X', 'S6720-30C-EI', 'AR6280', 'CloudEngine 6800'],
    aruba: ['CX6300-48P', 'CX6400-48G', 'AP-515', '7210'],
    juniper: ['EX4300-48P', 'QFX5120-48Y', 'SRX345', 'MX204'],
  };
  
  const statusOptions: MockNas['status'][] = ['online', 'offline', 'warning'];
  const statusWeights = [0.85, 0.05, 0.1];
  let status: MockNas['status'] = 'online';
  const r = Math.random();
  let cumulative = 0;
  for (let i = 0; i < statusOptions.length; i++) {
    cumulative += statusWeights[i];
    if (r < cumulative) {
      status = statusOptions[i];
      break;
    }
  }
  
  return {
    id,
    nasname: randomIp('192.168'),
    shortname: `${vendor.toUpperCase()}-SW-${String(id).padStart(3, '0')}`,
    type: vendor === 'mikrotik' ? 'mikrotik' : vendor === 'cisco' ? 'cisco' : 'other',
    secret: 'radiussecret123',
    server: null,
    ports: randomInt(24, 48),
    community: 'public',
    description: `${vendor.charAt(0).toUpperCase() + vendor.slice(1)} ${randomChoice(models[vendor])} - Building ${randomChoice(['A', 'B', 'C', 'D', 'E'])}`,
    status,
    vendor,
    model: randomChoice(models[vendor]),
    firmware_version: `${randomInt(15, 17)}.${randomInt(1, 9)}.${randomInt(1, 5)}`,
    last_seen: status === 'online' ? new Date().toISOString() : randomPastDate(status === 'warning' ? 1 : 7),
    uptime_seconds: status === 'online' ? randomInt(86400, 31536000) : 0,
  };
}

export function generateMockSubnet(id: number): MockSubnet {
  const prefixLengths = [24, 25, 26, 27, 28];
  const prefixLength = randomChoice(prefixLengths);
  const totalHosts = Math.pow(2, 32 - prefixLength) - 2;
  const utilization = randomFloat(0.1, 0.95);
  const usedHosts = Math.floor(totalHosts * utilization);
  
  const vlanId = randomFloat(0, 1) < 0.9 ? randomInt(10, 500) : null;
  const purposes = ['Management', 'Users', 'Servers', 'IoT', 'Guest', 'VoIP', 'CCTV'];
  
  return {
    id,
    network: `${randomIp('10')}.0`,
    prefix_length: prefixLength,
    description: `${randomChoice(purposes)} Network - Building ${randomChoice(['A', 'B', 'C', 'Main', 'Data Center'])}`,
    vlan_id: vlanId,
    gateway: `${randomIp('10')}.1`,
    dns_primary: '8.8.8.8',
    dns_secondary: randomFloat(0, 1) < 0.7 ? '8.8.4.4' : null,
    total_hosts: totalHosts,
    used_hosts: usedHosts,
    utilization_percent: Math.round(utilization * 100),
    status: randomChoice(['active', 'active', 'active', 'reserved', 'deprecated']),
  };
}

export function generateMockAlert(): MockAlert {
  const type = randomChoice(['critical', 'warning', 'info'] as const);
  const acknowledged = randomFloat(0, 1) < 0.3;
  const resolved = acknowledged && randomFloat(0, 1) < 0.5;
  
  return {
    id: randomUuid(),
    type,
    source: randomChoice(['Zabbix', 'System', 'RADIUS', 'Network', 'Security']),
    message: randomChoice(ALERT_MESSAGES),
    timestamp: randomPastDate(7),
    acknowledged,
    acknowledged_by: acknowledged ? `admin${randomInt(1, 5)}` : null,
    resolved,
    resolved_at: resolved ? randomPastDate(3) : null,
  };
}

export function generateMockMetrics(count: number = 24): MockMetrics[] {
  const metrics: MockMetrics[] = [];
  const baseDate = new Date();
  
  let cpuBase = randomFloat(20, 40);
  let memBase = randomFloat(50, 70);
  
  for (let i = count - 1; i >= 0; i--) {
    const timestamp = new Date(baseDate.getTime() - i * 3600 * 1000);
    
    // Add some variation and occasional spikes
    const cpuSpike = randomFloat(0, 1) < 0.05 ? randomFloat(20, 40) : 0;
    const memSpike = randomFloat(0, 1) < 0.03 ? randomFloat(10, 20) : 0;
    
    metrics.push({
      timestamp: timestamp.toISOString(),
      cpu_percent: Math.min(100, cpuBase + randomFloat(-5, 5) + cpuSpike),
      memory_percent: Math.min(100, memBase + randomFloat(-3, 3) + memSpike),
      disk_percent: randomFloat(45, 65),
      network_in_mbps: randomFloat(100, 800),
      network_out_mbps: randomFloat(50, 400),
      active_sessions: randomInt(200, 500),
      requests_per_second: randomFloat(50, 200),
    });
    
    // Drift the base slightly
    cpuBase = Math.max(10, Math.min(60, cpuBase + randomFloat(-2, 2)));
    memBase = Math.max(40, Math.min(80, memBase + randomFloat(-1, 1)));
  }
  
  return metrics;
}

// ====================
// Bulk Generators
// ====================

export function generateMockUsers(count: number = simulationConfig.dataVolume.users): MockUser[] {
  return Array.from({ length: count }, (_, i) => generateMockUser(i + 1));
}

export function generateMockRadiusUsers(count: number = simulationConfig.dataVolume.users): MockRadiusUser[] {
  return Array.from({ length: count }, (_, i) => generateMockRadiusUser(i + 1));
}

export function generateMockSessions(count: number = simulationConfig.dataVolume.sessions): MockSession[] {
  return Array.from({ length: count }, () => generateMockSession());
}

export function generateMockNasDevices(count: number = simulationConfig.dataVolume.nasDevices): MockNas[] {
  return Array.from({ length: count }, (_, i) => generateMockNas(i + 1));
}

export function generateMockSubnets(count: number = simulationConfig.dataVolume.subnets): MockSubnet[] {
  return Array.from({ length: count }, (_, i) => generateMockSubnet(i + 1));
}

export function generateMockAlerts(count: number = simulationConfig.dataVolume.alerts): MockAlert[] {
  return Array.from({ length: count }, () => generateMockAlert());
}

// ====================
// Data Store (Stateful)
// ====================

export class MockDataStore {
  private users: MockUser[] = [];
  private radiusUsers: MockRadiusUser[] = [];
  private sessions: MockSession[] = [];
  private nasDevices: MockNas[] = [];
  private subnets: MockSubnet[] = [];
  private alerts: MockAlert[] = [];
  private metrics: MockMetrics[] = [];
  
  initialize() {
    this.users = generateMockUsers();
    this.radiusUsers = generateMockRadiusUsers();
    this.sessions = generateMockSessions();
    this.nasDevices = generateMockNasDevices();
    this.subnets = generateMockSubnets();
    this.alerts = generateMockAlerts();
    this.metrics = generateMockMetrics(48);
    
    console.info(`[MockDataStore] Initialized with:`);
    console.info(`  - ${this.users.length} users`);
    console.info(`  - ${this.radiusUsers.length} RADIUS users`);
    console.info(`  - ${this.sessions.length} sessions`);
    console.info(`  - ${this.nasDevices.length} NAS devices`);
    console.info(`  - ${this.subnets.length} subnets`);
    console.info(`  - ${this.alerts.length} alerts`);
  }
  
  getUsers() { return this.users; }
  getRadiusUsers() { return this.radiusUsers; }
  getSessions() { return this.sessions; }
  getNasDevices() { return this.nasDevices; }
  getSubnets() { return this.subnets; }
  getAlerts() { return this.alerts; }
  getMetrics() { return this.metrics; }
  
  findUser(id: number) { return this.users.find(u => u.id === id); }
  findRadiusUser(id: number) { return this.radiusUsers.find(u => u.id === id); }
  findNas(id: number) { return this.nasDevices.find(n => n.id === id); }
  findSubnet(id: number) { return this.subnets.find(s => s.id === id); }
  
  addSession(session: MockSession) {
    this.sessions.push(session);
  }
  
  terminateSession(sessionId: string) {
    const session = this.sessions.find(s => s.id === sessionId);
    if (session && session.status === 'active') {
      session.status = 'terminated';
      session.terminate_cause = 'Admin-Reboot';
    }
    return session;
  }
  
  addAlert(alert: MockAlert) {
    this.alerts.unshift(alert);
  }
  
  acknowledgeAlert(alertId: string, username: string) {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledged_by = username;
    }
    return alert;
  }
  
  // Simulate real-time updates
  tick() {
    // Add new session occasionally
    if (Math.random() < 0.1) {
      const newSession = generateMockSession();
      newSession.status = 'active';
      this.addSession(newSession);
    }
    
    // Terminate some sessions
    const activeSessions = this.sessions.filter(s => s.status === 'active');
    activeSessions.forEach(session => {
      if (Math.random() < 0.01) {
        session.status = 'terminated';
        session.terminate_cause = randomChoice(['User-Request', 'Session-Timeout', 'Idle-Timeout']);
      } else {
        // Update counters
        session.session_duration += 30;
        session.input_octets += randomInt(1000, 100000);
        session.output_octets += randomInt(100, 10000);
      }
    });
    
    // Generate new alert occasionally
    if (Math.random() < 0.05) {
      this.addAlert(generateMockAlert());
    }
    
    // Update metrics
    this.metrics.push(generateMockMetrics(1)[0]);
    if (this.metrics.length > 48) {
      this.metrics.shift();
    }
  }
}

export const mockDataStore = new MockDataStore();
