/**
 * CNIAP Simulation Configuration
 * 
 * Central configuration for all simulation scenarios and mock servers.
 */

export const simulationConfig = {
  // Server settings
  server: {
    port: 4000,
    baseUrl: 'http://localhost:4000/api/v1',
    corsOrigins: ['http://localhost:3000'] as string[],
  },
  
  // Timing settings (milliseconds)
  timing: {
    minLatency: 50,
    maxLatency: 200,
    timeoutThreshold: 5000,
    healthCheckInterval: 10000,
    sessionRefreshInterval: 30000,
  },
  
  // Data volume defaults
  dataVolume: {
    users: 100,
    devices: 50,
    sessions: 500,
    nasDevices: 20,
    subnets: 30,
    auditLogs: 1000,
    alerts: 50,
  },
  
  // Feature flags
  features: {
    enableLatencySimulation: true,
    enableErrorInjection: true,
    enableRateLimiting: true,
    enableMetricsCollection: true,
    enableVerboseLogging: false,
  },
  
  // Error injection rates (0-1)
  errorInjection: {
    serverError: 0.01,      // 1% chance of 500
    timeout: 0.005,         // 0.5% chance of timeout
    badGateway: 0.002,      // 0.2% chance of 502
    rateLimit: 0.01,        // 1% chance of 429
  },
  
  // Rate limiting
  rateLimiting: {
    windowMs: 60000,        // 1 minute window
    maxRequests: 100,       // Max requests per window
  },
  
  // FreeRADIUS simulation
  freeradius: {
    enabled: true,
    port: 1812,
    authPort: 1812,
    acctPort: 1813,
    secret: 'testing123',
    responseDelay: { min: 10, max: 100 },
  },
  
  // Zabbix simulation
  zabbix: {
    enabled: true,
    port: 10051,
    apiUrl: '/api_jsonrpc.php',
    authToken: 'mock-zabbix-token',
    hostCount: 50,
    itemCount: 500,
  },
  
  // Network device simulation
  networkDevices: {
    enabled: true,
    vendors: ['cisco', 'mikrotik', 'huawei', 'aruba', 'juniper'],
    deviceCount: 50,
    interfaceCountPerDevice: { min: 4, max: 48 },
    snmpCommunity: 'public',
  },
} as const;

export type SimulationConfig = typeof simulationConfig;
