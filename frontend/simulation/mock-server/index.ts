/**
 * CNIAP Mock API Server
 * 
 * Express-based mock server that simulates the entire backend API
 * for frontend development and testing.
 * 
 * Usage:
 *   pnpm dlx ts-node simulation/mock-server/index.ts
 *   # or
 *   pnpm sim:server
 */

import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';

import { simulationConfig } from '../simulation.config';
import type { MockUser, MockRadiusUser, MockNas } from '../utils/data-generators';
import { mockDataStore } from '../utils/data-generators';
import { globalDelaySimulator, SimulatedError } from '../utils/delay-simulator';
import { freeradiusSimulator } from '../simulators/freeradius';
import { zabbixSimulator } from '../simulators/zabbix';
import { networkDeviceSimulator } from '../simulators/network-devices';

const app = express();

// ====================
// Middleware
// ====================

app.use(cors({
  origin: simulationConfig.server.corsOrigins,
  credentials: true,
}));

app.use(express.json());

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  if (simulationConfig.features.enableVerboseLogging) {
    console.info(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// Delay simulation middleware
app.use(async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await globalDelaySimulator.applyDelay();
    next();
  } catch (error) {
    if (error instanceof SimulatedError) {
      res.status(error.statusCode).json({
        error: true,
        message: error.message,
        code: error.type,
      });
    } else {
      next(error);
    }
  }
});

// ====================
// Auth Routes
// ====================

const mockToken = 'mock-jwt-token-for-simulation';
let currentUser: MockUser | null = null;

app.post('/api/v1/auth/login', (req: Request, res: Response) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: true, message: 'Missing credentials' });
  }
  
  const users = mockDataStore.getUsers();
  const user = users.find(u => u.username === username);
  
  if (!user) {
    return res.status(401).json({ error: true, message: 'Invalid credentials' });
  }
  
  currentUser = user;
  
  // Check if MFA is required
  if (user.mfa_enabled) {
    return res.json({
      requires_mfa: true,
      mfa_methods: ['totp'],
      session_token: 'temp-mfa-session',
    });
  }
  
  return res.json({
    access_token: mockToken,
    token_type: 'bearer',
    expires_in: 3600,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      permissions: user.permissions,
      mfa_enabled: user.mfa_enabled,
    },
  });
});

app.post('/api/v1/auth/mfa/verify', (req: Request, res: Response) => {
  const { code } = req.body;
  
  if (code && code.length === 6) {
    return res.json({
      access_token: mockToken,
      token_type: 'bearer',
      expires_in: 3600,
      user: currentUser,
    });
  }
  
  return res.status(401).json({ error: true, message: 'Invalid MFA code' });
});

app.get('/api/v1/auth/me', (_req: Request, res: Response) => {
  if (!currentUser) {
    currentUser = mockDataStore.getUsers()[0];
  }
  return res.json(currentUser);
});

app.get('/api/v1/auth/sessions', (_req: Request, res: Response) => {
  return res.json([
    {
      id: 'session-1',
      device_info: { browser: 'Chrome', os: 'Windows', device_type: 'desktop' },
      ip_address: '192.168.1.100',
      location: 'Jakarta, Indonesia',
      created_at: new Date().toISOString(),
      last_activity: new Date().toISOString(),
      is_current: true,
    },
  ]);
});

// ====================
// Dashboard Routes
// ====================

app.get('/api/v1/dashboard/stats', (_req: Request, res: Response) => {
  const sessions = mockDataStore.getSessions();
  const activeSessions = sessions.filter(s => s.status === 'active');
  const nasDevices = mockDataStore.getNasDevices();
  const onlineDevices = nasDevices.filter(n => n.status === 'online');
  
  return res.json({
    active_sessions: activeSessions.length,
    total_users: mockDataStore.getRadiusUsers().length,
    online_devices: onlineDevices.length,
    total_devices: nasDevices.length,
    bandwidth: {
      in: Math.floor(Math.random() * 10000),
      out: Math.floor(Math.random() * 5000),
      unit: 'Mbps',
    },
    alerts: {
      critical: mockDataStore.getAlerts().filter(a => a.type === 'critical' && !a.resolved).length,
      warning: mockDataStore.getAlerts().filter(a => a.type === 'warning' && !a.resolved).length,
    },
  });
});

// ====================
// RADIUS User Routes
// ====================

app.get('/api/v1/radius/users', (req: Request, res: Response) => {
  let users = mockDataStore.getRadiusUsers();
  
  // Search
  const search = req.query.search as string;
  if (search) {
    users = users.filter(u => 
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.group_name.toLowerCase().includes(search.toLowerCase())
    );
  }
  
  // Filter by status
  const status = req.query.status as string;
  if (status) {
    users = users.filter(u => u.status === status);
  }
  
  // Filter by group
  const group = req.query.group as string;
  if (group) {
    users = users.filter(u => u.group_name === group);
  }
  
  // Pagination
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const start = (page - 1) * limit;
  const paginatedUsers = users.slice(start, start + limit);
  
  return res.json({
    items: paginatedUsers,
    total: users.length,
    page,
    limit,
    pages: Math.ceil(users.length / limit),
  });
});

app.get('/api/v1/radius/users/:username', (req: Request, res: Response) => {
  const user = mockDataStore.getRadiusUsers().find(u => u.username === req.params.username);
  
  if (!user) {
    return res.status(404).json({ error: true, message: 'User not found' });
  }
  
  return res.json(user);
});

app.post('/api/v1/radius/users', (req: Request, res: Response) => {
  const newUser: MockRadiusUser = {
    id: mockDataStore.getRadiusUsers().length + 1,
    ...req.body,
    status: 'active',
    data_used_mb: 0,
    time_used_minutes: 0,
    created_at: new Date().toISOString(),
    last_seen: null,
  };
  
  return res.status(201).json(newUser);
});

app.patch('/api/v1/radius/users/:username', (req: Request, res: Response) => {
  const users = mockDataStore.getRadiusUsers();
  const user = users.find(u => u.username === req.params.username);
  
  if (!user) {
    return res.status(404).json({ error: true, message: 'User not found' });
  }
  
  Object.assign(user, req.body);
  return res.json(user);
});

app.delete('/api/v1/radius/users/:username', (req: Request, res: Response) => {
  return res.status(204).send();
});

// ====================
// Session Routes
// ====================

app.get('/api/v1/radius/sessions', (req: Request, res: Response) => {
  let sessions = freeradiusSimulator.getActiveSessions();
  
  // Filter by username
  const username = req.query.username as string;
  if (username) {
    sessions = sessions.filter(s => s.username.includes(username));
  }
  
  // Filter by NAS
  const nasIp = req.query.nas_ip as string;
  if (nasIp) {
    sessions = sessions.filter(s => s.nas_ip_address === nasIp);
  }
  
  // Pagination
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 50;
  const start = (page - 1) * limit;
  
  return res.json({
    items: sessions.slice(start, start + limit),
    total: sessions.length,
    page,
    limit,
  });
});

app.get('/api/v1/radius/sessions/count', (_req: Request, res: Response) => {
  return res.json({
    active: freeradiusSimulator.getSessionCount(),
    total_today: freeradiusSimulator.getSessionCount() + Math.floor(Math.random() * 500),
  });
});

app.delete('/api/v1/radius/sessions/:sessionId', async (req: Request, res: Response) => {
  const sessionId = Array.isArray(req.params.sessionId) ? req.params.sessionId[0] : req.params.sessionId;
  const success = await freeradiusSimulator.disconnectSession(sessionId, 'Admin-Reboot');
  
  if (success) {
    return res.json({ success: true, message: 'Session disconnected' });
  }
  
  return res.status(404).json({ error: true, message: 'Session not found' });
});

app.post('/api/v1/radius/sessions/disconnect-bulk', async (req: Request, res: Response) => {
  const { session_ids } = req.body;
  
  if (!Array.isArray(session_ids)) {
    return res.status(400).json({ error: true, message: 'session_ids must be an array' });
  }
  
  const results = await Promise.all(
    session_ids.map(id => freeradiusSimulator.disconnectSession(id, 'Admin-Reboot'))
  );
  
  const successful = results.filter(Boolean).length;
  
  return res.json({
    success: true,
    disconnected: successful,
    failed: session_ids.length - successful,
  });
});

// ====================
// NAS Routes
// ====================

app.get('/api/v1/nas', (req: Request, res: Response) => {
  let devices = mockDataStore.getNasDevices();
  
  // Filter by status
  const status = req.query.status as string;
  if (status) {
    devices = devices.filter(d => d.status === status);
  }
  
  // Filter by vendor
  const vendor = req.query.vendor as string;
  if (vendor) {
    devices = devices.filter(d => d.vendor === vendor);
  }
  
  return res.json({
    items: devices,
    total: devices.length,
  });
});

app.get('/api/v1/nas/:id', (req: Request, res: Response) => {
  const nas = mockDataStore.findNas(parseInt(req.params.id as string));
  
  if (!nas) {
    return res.status(404).json({ error: true, message: 'NAS not found' });
  }
  
  return res.json(nas);
});

app.post('/api/v1/nas', (req: Request, res: Response) => {
  const newNas: MockNas = {
    id: mockDataStore.getNasDevices().length + 1,
    ...req.body,
    status: 'online',
    last_seen: new Date().toISOString(),
    uptime_seconds: 0,
  };
  
  return res.status(201).json(newNas);
});

app.patch('/api/v1/nas/:id', (req: Request, res: Response) => {
  const nas = mockDataStore.findNas(parseInt(req.params.id as string));
  
  if (!nas) {
    return res.status(404).json({ error: true, message: 'NAS not found' });
  }
  
  Object.assign(nas, req.body);
  return res.json(nas);
});

app.delete('/api/v1/nas/:id', (req: Request, res: Response) => {
  return res.status(204).send();
});

// ====================
// IPAM Routes
// ====================

app.get('/api/v1/ipam/subnets', (_req: Request, res: Response) => {
  const subnets = mockDataStore.getSubnets();
  return res.json({
    items: subnets,
    total: subnets.length,
  });
});

app.get('/api/v1/ipam/subnets/:id', (req: Request, res: Response) => {
  const subnet = mockDataStore.findSubnet(parseInt(req.params.id as string));
  
  if (!subnet) {
    return res.status(404).json({ error: true, message: 'Subnet not found' });
  }
  
  return res.json(subnet);
});

app.get('/api/v1/ipam/subnets/:id/ips', (req: Request, res: Response) => {
  const subnet = mockDataStore.findSubnet(parseInt(req.params.id as string));
  
  if (!subnet) {
    return res.status(404).json({ error: true, message: 'Subnet not found' });
  }
  
  // Generate IP list
  const ips = [];
  for (let i = 1; i <= Math.min(subnet.total_hosts, 254); i++) {
    const isUsed = i <= subnet.used_hosts;
    ips.push({
      address: `${subnet.network.replace('.0', `.${i}`)}`,
      status: isUsed ? 'used' : 'available',
      hostname: isUsed ? `host-${i}.campus.local` : null,
      mac_address: isUsed ? `00:1A:2B:3C:4D:${i.toString(16).padStart(2, '0')}` : null,
      last_seen: isUsed ? new Date(Date.now() - Math.random() * 86400000).toISOString() : null,
    });
  }
  
  return res.json({
    items: ips,
    total: ips.length,
    subnet,
  });
});

// ====================
// Monitoring Routes
// ====================

app.get('/api/v1/monitoring/infrastructure', (_req: Request, res: Response) => {
  const nasDevices = mockDataStore.getNasDevices();
  
  return res.json({
    total_devices: nasDevices.length,
    online: nasDevices.filter(n => n.status === 'online').length,
    warning: nasDevices.filter(n => n.status === 'warning').length,
    offline: nasDevices.filter(n => n.status === 'offline').length,
    by_vendor: {
      cisco: nasDevices.filter(n => n.vendor === 'cisco').length,
      mikrotik: nasDevices.filter(n => n.vendor === 'mikrotik').length,
      huawei: nasDevices.filter(n => n.vendor === 'huawei').length,
      aruba: nasDevices.filter(n => n.vendor === 'aruba').length,
      juniper: nasDevices.filter(n => n.vendor === 'juniper').length,
    },
  });
});

app.get('/api/v1/monitoring/metrics', (_req: Request, res: Response) => {
  const metrics = mockDataStore.getMetrics();
  return res.json(metrics);
});

// ====================
// Zabbix Proxy Routes
// ====================

app.post('/api/v1/zabbix/proxy', async (req: Request, res: Response) => {
  const response = await zabbixSimulator.handleRequest(req.body);
  return res.json(response);
});

app.get('/api/v1/zabbix/hosts', async (_req: Request, res: Response) => {
  const response = await zabbixSimulator.handleRequest({
    jsonrpc: '2.0',
    method: 'host.get',
    params: { output: 'extend', selectInterfaces: 'extend' },
    id: 1,
    auth: 'mock-token',
  });
  return res.json(response.result);
});

app.get('/api/v1/zabbix/problems', async (_req: Request, res: Response) => {
  const response = await zabbixSimulator.handleRequest({
    jsonrpc: '2.0',
    method: 'problem.get',
    params: { output: 'extend', limit: 50 },
    id: 1,
    auth: 'mock-token',
  });
  return res.json(response.result);
});

app.get('/api/v1/zabbix/health', (_req: Request, res: Response) => {
  return res.json({
    status: 'healthy',
    version: '6.0.0',
    hosts_monitored: networkDeviceSimulator.getAllDevices().length,
    items_active: 500,
    triggers_enabled: 200,
  });
});

// ====================
// Automation Routes
// ====================

app.get('/api/v1/automation/devices', (_req: Request, res: Response) => {
  const devices = networkDeviceSimulator.getAllDevices().map(d => ({
    id: d.info.id,
    name: d.info.shortname,
    ip: d.info.nasname,
    vendor: d.info.vendor,
    model: d.info.model,
    status: d.info.status,
    last_backup: d.config.lastBackup,
  }));
  
  return res.json({ items: devices, total: devices.length });
});

app.post('/api/v1/automation/backup', async (req: Request, res: Response) => {
  const { device_id } = req.body;
  const result = await networkDeviceSimulator.backupConfig(device_id);
  
  if (result.success) {
    return res.json({
      success: true,
      message: 'Backup completed',
      config_size: result.config?.length,
    });
  }
  
  return res.status(400).json({ error: true, message: result.error });
});

app.post('/api/v1/automation/command', async (req: Request, res: Response) => {
  const { device_id, command } = req.body;
  const result = await networkDeviceSimulator.executeCommand(device_id, command);
  
  return res.json({
    success: result.exitCode === 0,
    output: result.output,
    execution_time: result.executionTime,
  });
});

// ====================
// Alert Routes
// ====================

app.get('/api/v1/alerts', (req: Request, res: Response) => {
  let alerts = mockDataStore.getAlerts();
  
  // Filter by type
  const type = req.query.type as string;
  if (type) {
    alerts = alerts.filter(a => a.type === type);
  }
  
  // Filter by resolved
  const resolved = req.query.resolved;
  if (resolved !== undefined) {
    alerts = alerts.filter(a => a.resolved === (resolved === 'true'));
  }
  
  return res.json({
    items: alerts.slice(0, 50),
    total: alerts.length,
  });
});

app.post('/api/v1/alerts/:id/acknowledge', (req: Request, res: Response) => {
  const alert = mockDataStore.acknowledgeAlert(req.params.id as string, 'admin');
  
  if (alert) {
    return res.json({ success: true, alert });
  }
  
  return res.status(404).json({ error: true, message: 'Alert not found' });
});

// ====================
// System Routes
// ====================

app.get('/api/v1/system/settings/general', (_req: Request, res: Response) => {
  return res.json({
    system_name: 'CNIAP',
    organization: 'Campus Network',
    timezone: 'Asia/Jakarta',
    date_format: 'DD/MM/YYYY',
    session_timeout: 1800,
    mfa_required: false,
    password_policy: {
      min_length: 8,
      require_uppercase: true,
      require_numbers: true,
      require_special: true,
    },
  });
});

app.get('/api/v1/features', (_req: Request, res: Response) => {
  return res.json({
    items: [
      { id: 'monitoring', name: 'Network Monitoring', enabled: true, category: 'core' },
      { id: 'radius', name: 'RADIUS Management', enabled: true, category: 'core' },
      { id: 'automation', name: 'Network Automation', enabled: true, category: 'advanced' },
      { id: 'ai', name: 'AI Analytics', enabled: true, category: 'premium' },
      { id: 'topology', name: 'Network Topology', enabled: true, category: 'core' },
      { id: 'ipam', name: 'IP Address Management', enabled: true, category: 'core' },
    ],
  });
});

// ====================
// Error Handler
// ====================

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Error]', err.message);
  
  if (err instanceof SimulatedError) {
    return res.status(err.statusCode).json({
      error: true,
      message: err.message,
      code: err.type,
    });
  }
  
  return res.status(500).json({
    error: true,
    message: 'Internal server error',
    details: simulationConfig.features.enableVerboseLogging ? err.message : undefined,
  });
});

// ====================
// Periodic Updates
// ====================

let tickInterval: NodeJS.Timeout | null = null;

function startTickLoop() {
  tickInterval = setInterval(() => {
    mockDataStore.tick();
    freeradiusSimulator.tick();
    zabbixSimulator.tick();
    networkDeviceSimulator.tick();
  }, 30000);  // Every 30 seconds
}

// ====================
// Server Start
// ====================

export function startMockServer() {
  // Initialize data store
  mockDataStore.initialize();
  
  // Start periodic updates
  startTickLoop();
  
  const server = app.listen(simulationConfig.server.port, () => {
    console.info('╔════════════════════════════════════════════╗');
    console.info('║     CNIAP Mock API Server                  ║');
    console.info('╠════════════════════════════════════════════╣');
    console.info(`║  URL: http://localhost:${simulationConfig.server.port}/api/v1      ║`);
    console.info(`║  Latency: ${simulationConfig.timing.minLatency}-${simulationConfig.timing.maxLatency}ms                        ║`);
    console.info(`║  Error Injection: ${simulationConfig.features.enableErrorInjection ? 'ON' : 'OFF'}                   ║`);
    console.info('╚════════════════════════════════════════════╝');
    console.info('');
    console.info('Data loaded:');
    console.info(`  - ${mockDataStore.getUsers().length} system users`);
    console.info(`  - ${mockDataStore.getRadiusUsers().length} RADIUS users`);
    console.info(`  - ${freeradiusSimulator.getSessionCount()} active sessions`);
    console.info(`  - ${mockDataStore.getNasDevices().length} NAS devices`);
    console.info(`  - ${mockDataStore.getSubnets().length} subnets`);
    console.info(`  - ${mockDataStore.getAlerts().length} alerts`);
    console.info('');
  });
  
  // Graceful shutdown
  process.on('SIGINT', () => {
    console.info('\nShutting down...');
    if (tickInterval) clearInterval(tickInterval);
    server.close();
    process.exit(0);
  });
  
  return server;
}

// Run if executed directly
if (require.main === module) {
  startMockServer();
}

export default app;
