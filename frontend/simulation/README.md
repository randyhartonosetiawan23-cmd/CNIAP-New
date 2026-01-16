# CNIAP Frontend Simulation Suite

Simulation environment untuk validasi dan testing frontend CNIAP dalam kondisi yang menyerupai lingkungan production.

## 📁 Struktur Folder

```
simulation/
├── README.md                    # Dokumentasi ini
├── mock-server/                 # Mock API server dengan Express
│   ├── index.ts                 # Entry point server
│   ├── routes/                  # Route handlers per domain
│   └── data/                    # Mock data generators
├── scenarios/                   # Test scenarios end-to-end
│   ├── auth/                    # Autentikasi & MFA
│   ├── monitoring/              # Network monitoring
│   ├── radius/                  # RADIUS operations
│   ├── automation/              # Ansible/AWX automation
│   └── edge-cases/              # Edge case handling
├── simulators/                  # Service simulators
│   ├── freeradius/              # FreeRADIUS simulator
│   ├── zabbix/                  # Zabbix API simulator
│   └── network-devices/         # Network device simulator
└── utils/                       # Shared utilities
    ├── data-generators.ts       # Realistic data generation
    ├── state-machine.ts         # State transition simulation
    └── delay-simulator.ts       # Network latency simulation
```

## 🎯 Tujuan

1. **Validasi UI** - Memastikan semua komponen menampilkan data dengan benar
2. **Error Handling** - Menguji respons UI terhadap berbagai error
3. **Performance** - Mengukur performa dengan data volume tinggi
4. **Edge Cases** - Menguji skenario tidak normal (timeout, partial failure, dll)
5. **Integration** - Validasi end-to-end flow

## 🚀 Quick Start

```bash
# Install dependencies
pnpm install

# Run mock server
pnpm sim:server

# Run specific scenario
pnpm sim:scenario auth/login

# Run all scenarios
pnpm sim:all
```

## 🧪 Scenarios Tersedia

### Auth Scenarios
- `auth/login` - Normal login flow
- `auth/mfa` - Multi-factor authentication
- `auth/session-expire` - Session expiry handling
- `auth/concurrent-sessions` - Multiple active sessions

### Monitoring Scenarios
- `monitoring/normal` - Normal network state
- `monitoring/high-load` - High traffic condition
- `monitoring/device-down` - Device failure
- `monitoring/rapid-changes` - Rapid status changes

### RADIUS Scenarios
- `radius/user-crud` - User management operations
- `radius/session-surge` - Session spike handling
- `radius/bulk-disconnect` - Mass disconnection

### Automation Scenarios
- `automation/playbook-run` - Ansible playbook execution
- `automation/awx-job` - AWX job lifecycle
- `automation/rollback` - Configuration rollback

### Edge Cases
- `edge/backend-timeout` - Backend timeout handling
- `edge/partial-data` - Incomplete API response
- `edge/rate-limit` - Rate limiting behavior
- `edge/stale-data` - Stale data detection

## 📊 Mock Data Characteristics

Semua mock data dirancang untuk menyerupai kondisi production:

- **Realistic Values** - Nilai yang realistis (IP, MAC, bandwidth, timestamps)
- **Temporal Consistency** - Timestamps yang konsisten dan berurutan
- **Statistical Distribution** - Distribusi data yang menyerupai production
- **Referential Integrity** - Relasi antar data yang valid

## 🔧 Konfigurasi

File `simulation.config.ts`:

```typescript
export const simulationConfig = {
  // Server settings
  port: 4000,
  baseUrl: 'http://localhost:4000/api/v1',
  
  // Timing settings
  minLatency: 50,
  maxLatency: 200,
  timeoutThreshold: 5000,
  
  // Data volume
  defaultUserCount: 100,
  defaultDeviceCount: 50,
  defaultSessionCount: 500,
  
  // Feature flags
  enableLatencySimulation: true,
  enableErrorInjection: true,
  enableRateLimiting: true,
};
```

## 🛡️ Security Note

Simulation ini **TIDAK** boleh dijalankan di production environment. Data yang digunakan adalah mock data untuk testing saja.
