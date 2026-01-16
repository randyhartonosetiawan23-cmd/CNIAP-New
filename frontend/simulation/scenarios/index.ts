/**
 * End-to-End Test Scenarios
 * 
 * Comprehensive test scenarios for CNIAP frontend validation.
 * Each scenario tests specific features and edge cases.
 */

export interface TestScenario {
  id: string;
  name: string;
  description: string;
  category: 'auth' | 'monitoring' | 'radius' | 'automation' | 'edge-cases';
  steps: TestStep[];
  expectedResults: string[];
  timeout: number;
}

export interface TestStep {
  action: 'navigate' | 'click' | 'type' | 'wait' | 'assert' | 'api-call';
  target?: string;
  value?: string;
  timeout?: number;
}

// ====================
// Authentication Scenarios
// ====================

export const AUTH_SCENARIOS: TestScenario[] = [
  {
    id: 'auth-001',
    name: 'Normal Login Flow',
    description: 'Test standard username/password authentication',
    category: 'auth',
    timeout: 30000,
    steps: [
      { action: 'navigate', target: '/login' },
      { action: 'type', target: '[name="username"]', value: 'admin' },
      { action: 'type', target: '[name="password"]', value: 'password123' },
      { action: 'click', target: '[type="submit"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: 'url', value: '/dashboard' },
    ],
    expectedResults: [
      'Login form is displayed',
      'Credentials are submitted',
      'User is redirected to dashboard',
      'User information is stored in context',
    ],
  },
  {
    id: 'auth-002',
    name: 'MFA Authentication',
    description: 'Test two-factor authentication flow',
    category: 'auth',
    timeout: 45000,
    steps: [
      { action: 'navigate', target: '/login' },
      { action: 'type', target: '[name="username"]', value: 'mfa-user' },
      { action: 'type', target: '[name="password"]', value: 'password123' },
      { action: 'click', target: '[type="submit"]' },
      { action: 'wait', timeout: 1000 },
      { action: 'assert', target: '[data-testid="mfa-modal"]', value: 'visible' },
      { action: 'type', target: '[name="mfa-code"]', value: '123456' },
      { action: 'click', target: '[data-testid="verify-mfa"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: 'url', value: '/dashboard' },
    ],
    expectedResults: [
      'MFA modal appears after initial login',
      '6-digit code input is available',
      'Valid code allows access',
      'Invalid code shows error',
    ],
  },
  {
    id: 'auth-003',
    name: 'Session Expiry Handling',
    description: 'Test UI response when session expires',
    category: 'auth',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/dashboard' },
      { action: 'api-call', target: 'expire-session' },
      { action: 'click', target: '[data-testid="refresh-button"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: 'url', value: '/login' },
      { action: 'assert', target: '[data-testid="session-expired-message"]', value: 'visible' },
    ],
    expectedResults: [
      'Session expiry is detected',
      'User is redirected to login',
      'Appropriate message is displayed',
      'Previous location is saved for redirect',
    ],
  },
  {
    id: 'auth-004',
    name: 'Failed Login Attempts',
    description: 'Test rate limiting on failed login attempts',
    category: 'auth',
    timeout: 30000,
    steps: [
      { action: 'navigate', target: '/login' },
      { action: 'type', target: '[name="username"]', value: 'admin' },
      { action: 'type', target: '[name="password"]', value: 'wrong' },
      { action: 'click', target: '[type="submit"]' },
      { action: 'wait', timeout: 500 },
      { action: 'assert', target: '[data-testid="error-message"]', value: 'visible' },
    ],
    expectedResults: [
      'Error message appears on failed login',
      'Rate limiting kicks in after multiple failures',
      'Lockout message is displayed',
    ],
  },
];

// ====================
// Monitoring Scenarios
// ====================

export const MONITORING_SCENARIOS: TestScenario[] = [
  {
    id: 'mon-001',
    name: 'Dashboard Load',
    description: 'Test dashboard loading and data display',
    category: 'monitoring',
    timeout: 30000,
    steps: [
      { action: 'navigate', target: '/dashboard' },
      { action: 'wait', timeout: 3000 },
      { action: 'assert', target: '[data-testid="active-sessions-widget"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="device-status-widget"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="bandwidth-chart"]', value: 'visible' },
    ],
    expectedResults: [
      'All widgets load successfully',
      'Data is displayed correctly',
      'Auto-refresh is active',
      'Loading states are handled',
    ],
  },
  {
    id: 'mon-002',
    name: 'Real-time Updates',
    description: 'Test real-time data refresh',
    category: 'monitoring',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/dashboard' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="last-updated"]', value: 'updated' },
      { action: 'wait', timeout: 35000 },  // Wait for auto-refresh
      { action: 'assert', target: '[data-testid="last-updated"]', value: 'changed' },
    ],
    expectedResults: [
      'Data refreshes automatically',
      'Timestamp updates',
      'UI remains responsive during refresh',
    ],
  },
  {
    id: 'mon-003',
    name: 'Device Status Changes',
    description: 'Test UI response to device status changes',
    category: 'monitoring',
    timeout: 45000,
    steps: [
      { action: 'navigate', target: '/monitoring' },
      { action: 'wait', timeout: 2000 },
      { action: 'api-call', target: 'simulate-device-down', value: 'device-1' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="device-1-status"]', value: 'offline' },
      { action: 'assert', target: '[data-testid="alert-notification"]', value: 'visible' },
    ],
    expectedResults: [
      'Device status change is reflected',
      'Alert notification appears',
      'Status color changes appropriately',
    ],
  },
  {
    id: 'mon-004',
    name: 'High Load Handling',
    description: 'Test performance under high data load',
    category: 'monitoring',
    timeout: 120000,
    steps: [
      { action: 'api-call', target: 'generate-sessions', value: '5000' },
      { action: 'navigate', target: '/sessions' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="session-table"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="pagination"]', value: 'visible' },
    ],
    expectedResults: [
      'Large dataset loads successfully',
      'Pagination works correctly',
      'UI remains responsive',
      'Virtual scrolling activates',
    ],
  },
];

// ====================
// RADIUS Scenarios
// ====================

export const RADIUS_SCENARIOS: TestScenario[] = [
  {
    id: 'rad-001',
    name: 'User CRUD Operations',
    description: 'Test create, read, update, delete for RADIUS users',
    category: 'radius',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/radius-users' },
      { action: 'click', target: '[data-testid="add-user-button"]' },
      { action: 'wait', timeout: 500 },
      { action: 'type', target: '[name="username"]', value: 'testuser001' },
      { action: 'type', target: '[name="password"]', value: 'TestPass123!' },
      { action: 'click', target: '[data-testid="group-select"]' },
      { action: 'click', target: '[data-value="students"]' },
      { action: 'click', target: '[data-testid="submit-button"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: '[data-testid="success-toast"]', value: 'visible' },
    ],
    expectedResults: [
      'Add user modal opens',
      'Form validation works',
      'User is created successfully',
      'Table refreshes with new user',
    ],
  },
  {
    id: 'rad-002',
    name: 'Session Management',
    description: 'Test session disconnect functionality',
    category: 'radius',
    timeout: 45000,
    steps: [
      { action: 'navigate', target: '/sessions' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="session-row-1"] [data-testid="disconnect-button"]' },
      { action: 'wait', timeout: 500 },
      { action: 'assert', target: '[data-testid="confirm-modal"]', value: 'visible' },
      { action: 'click', target: '[data-testid="confirm-button"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: '[data-testid="success-toast"]', value: 'visible' },
    ],
    expectedResults: [
      'Disconnect button is available',
      'Confirmation modal appears',
      'Session is disconnected',
      'Table updates',
    ],
  },
  {
    id: 'rad-003',
    name: 'Bulk Operations',
    description: 'Test bulk session disconnect',
    category: 'radius',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/sessions' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="select-all-checkbox"]' },
      { action: 'click', target: '[data-testid="bulk-disconnect-button"]' },
      { action: 'wait', timeout: 500 },
      { action: 'type', target: '[data-testid="confirm-input"]', value: 'DISCONNECT' },
      { action: 'click', target: '[data-testid="confirm-button"]' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="success-toast"]', value: 'visible' },
    ],
    expectedResults: [
      'Multiple sessions can be selected',
      'Bulk action requires confirmation',
      'All selected sessions are disconnected',
      'Progress is shown',
    ],
  },
  {
    id: 'rad-004',
    name: 'User Detail View',
    description: 'Test user detail page with session history',
    category: 'radius',
    timeout: 30000,
    steps: [
      { action: 'navigate', target: '/radius-users' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="user-row-1"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: '[data-testid="user-detail-card"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="session-history"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="usage-stats"]', value: 'visible' },
    ],
    expectedResults: [
      'User detail page loads',
      'Session history is displayed',
      'Usage statistics are shown',
      'Edit/Delete actions available',
    ],
  },
];

// ====================
// Automation Scenarios
// ====================

export const AUTOMATION_SCENARIOS: TestScenario[] = [
  {
    id: 'auto-001',
    name: 'Device Backup',
    description: 'Test configuration backup functionality',
    category: 'automation',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/automation' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="device-select"]' },
      { action: 'click', target: '[data-value="device-1"]' },
      { action: 'click', target: '[data-testid="backup-button"]' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="backup-success"]', value: 'visible' },
    ],
    expectedResults: [
      'Device can be selected',
      'Backup initiates',
      'Progress is shown',
      'Success message appears',
    ],
  },
  {
    id: 'auto-002',
    name: 'Command Execution',
    description: 'Test remote command execution',
    category: 'automation',
    timeout: 45000,
    steps: [
      { action: 'navigate', target: '/automation' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="device-select"]' },
      { action: 'click', target: '[data-value="device-1"]' },
      { action: 'type', target: '[data-testid="command-input"]', value: 'show version' },
      { action: 'click', target: '[data-testid="execute-button"]' },
      { action: 'wait', timeout: 3000 },
      { action: 'assert', target: '[data-testid="command-output"]', value: 'visible' },
    ],
    expectedResults: [
      'Command input accepts text',
      'Execute button works',
      'Output is displayed',
      'Errors are handled',
    ],
  },
  {
    id: 'auto-003',
    name: 'Ansible Playbook',
    description: 'Test Ansible playbook execution',
    category: 'automation',
    timeout: 120000,
    steps: [
      { action: 'navigate', target: '/automation/ansible' },
      { action: 'wait', timeout: 2000 },
      { action: 'click', target: '[data-testid="playbook-select"]' },
      { action: 'click', target: '[data-value="network-backup"]' },
      { action: 'click', target: '[data-testid="run-button"]' },
      { action: 'wait', timeout: 5000 },
      { action: 'assert', target: '[data-testid="job-status"]', value: 'running' },
      { action: 'wait', timeout: 30000 },
      { action: 'assert', target: '[data-testid="job-status"]', value: 'completed' },
    ],
    expectedResults: [
      'Playbook can be selected',
      'Job starts successfully',
      'Status updates in real-time',
      'Output is streamed',
    ],
  },
];

// ====================
// Edge Case Scenarios
// ====================

export const EDGE_CASE_SCENARIOS: TestScenario[] = [
  {
    id: 'edge-001',
    name: 'Backend Timeout',
    description: 'Test UI handling of backend timeout',
    category: 'edge-cases',
    timeout: 60000,
    steps: [
      { action: 'api-call', target: 'enable-timeout-simulation' },
      { action: 'navigate', target: '/dashboard' },
      { action: 'wait', timeout: 10000 },
      { action: 'assert', target: '[data-testid="error-state"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="retry-button"]', value: 'visible' },
    ],
    expectedResults: [
      'Timeout is detected',
      'Error state is shown',
      'Retry option is available',
      'UI remains responsive',
    ],
  },
  {
    id: 'edge-002',
    name: 'Partial Data Response',
    description: 'Test handling of incomplete API response',
    category: 'edge-cases',
    timeout: 30000,
    steps: [
      { action: 'api-call', target: 'enable-partial-data' },
      { action: 'navigate', target: '/radius-users/testuser' },
      { action: 'wait', timeout: 3000 },
      { action: 'assert', target: '[data-testid="user-info"]', value: 'visible' },
      { action: 'assert', target: '[data-testid="missing-data-indicator"]', value: 'visible' },
    ],
    expectedResults: [
      'Page loads despite missing data',
      'Missing fields show placeholder',
      'No JavaScript errors',
    ],
  },
  {
    id: 'edge-003',
    name: 'Rate Limiting',
    description: 'Test UI handling of rate limiting (429)',
    category: 'edge-cases',
    timeout: 45000,
    steps: [
      { action: 'api-call', target: 'enable-rate-limit' },
      { action: 'navigate', target: '/sessions' },
      { action: 'click', target: '[data-testid="refresh-button"]' },
      { action: 'click', target: '[data-testid="refresh-button"]' },
      { action: 'click', target: '[data-testid="refresh-button"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: '[data-testid="rate-limit-message"]', value: 'visible' },
    ],
    expectedResults: [
      'Rate limit response is detected',
      'User-friendly message is shown',
      'Automatic retry after delay',
    ],
  },
  {
    id: 'edge-004',
    name: 'Stale Data Detection',
    description: 'Test handling of stale data',
    category: 'edge-cases',
    timeout: 60000,
    steps: [
      { action: 'navigate', target: '/dashboard' },
      { action: 'wait', timeout: 5000 },
      { action: 'api-call', target: 'pause-updates' },
      { action: 'wait', timeout: 60000 },
      { action: 'assert', target: '[data-testid="stale-data-warning"]', value: 'visible' },
    ],
    expectedResults: [
      'Stale data is detected',
      'Warning indicator appears',
      'Manual refresh option available',
    ],
  },
  {
    id: 'edge-005',
    name: 'Concurrent Session Edit',
    description: 'Test optimistic locking / conflict handling',
    category: 'edge-cases',
    timeout: 45000,
    steps: [
      { action: 'navigate', target: '/radius-users/testuser' },
      { action: 'click', target: '[data-testid="edit-button"]' },
      { action: 'api-call', target: 'simulate-external-update', value: 'testuser' },
      { action: 'type', target: '[name="email"]', value: 'new@email.com' },
      { action: 'click', target: '[data-testid="save-button"]' },
      { action: 'wait', timeout: 2000 },
      { action: 'assert', target: '[data-testid="conflict-modal"]', value: 'visible' },
    ],
    expectedResults: [
      'Conflict is detected',
      'User is notified',
      'Options to overwrite or cancel',
    ],
  },
  {
    id: 'edge-006',
    name: 'Network Offline',
    description: 'Test offline mode handling',
    category: 'edge-cases',
    timeout: 30000,
    steps: [
      { action: 'navigate', target: '/dashboard' },
      { action: 'wait', timeout: 2000 },
      { action: 'api-call', target: 'simulate-offline' },
      { action: 'click', target: '[data-testid="refresh-button"]' },
      { action: 'wait', timeout: 3000 },
      { action: 'assert', target: '[data-testid="offline-indicator"]', value: 'visible' },
    ],
    expectedResults: [
      'Offline state is detected',
      'Cached data remains visible',
      'Offline indicator shown',
      'Automatic reconnection attempted',
    ],
  },
];

// ====================
// Export All Scenarios
// ====================

export const ALL_SCENARIOS: TestScenario[] = [
  ...AUTH_SCENARIOS,
  ...MONITORING_SCENARIOS,
  ...RADIUS_SCENARIOS,
  ...AUTOMATION_SCENARIOS,
  ...EDGE_CASE_SCENARIOS,
];

export function getScenariosByCategory(category: TestScenario['category']): TestScenario[] {
  return ALL_SCENARIOS.filter(s => s.category === category);
}

export function getScenarioById(id: string): TestScenario | undefined {
  return ALL_SCENARIOS.find(s => s.id === id);
}
