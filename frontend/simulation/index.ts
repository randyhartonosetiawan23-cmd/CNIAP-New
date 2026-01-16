/**
 * CNIAP Simulation Suite - Main Entry Point
 * 
 * Exports all simulation utilities, mock services, and test scenarios.
 */

// Configuration
export { simulationConfig } from './simulation.config';

// Utilities
export {
  // Data generators
  MockDataStore,
  mockDataStore,
  generateMockUser,
  generateMockRadiusUser,
  generateMockSession,
  generateMockNas,
  generateMockSubnet,
  generateMockAlert,
  generateMockMetrics,
  generateMockUsers,
  generateMockRadiusUsers,
  generateMockSessions,
  generateMockNasDevices,
  generateMockSubnets,
  generateMockAlerts,
  // State machine
  StateMachine,
  ScenarioRunner,
  createDeviceStateMachine,
  createSessionStateMachine,
  createJobStateMachine,
  DEVICE_STATE_MACHINE,
  SESSION_STATE_MACHINE,
  JOB_STATE_MACHINE,
  // Delay simulator
  DelaySimulator,
  SimulatedError,
  globalDelaySimulator,
  LATENCY_PROFILES,
  ERROR_PROFILES,
  NETWORK_SCENARIOS,
  createDelayMiddleware,
} from './utils';

// Simulators
export {
  freeradiusSimulator,
  FreeRadiusSimulator,
  zabbixSimulator,
  ZabbixSimulator,
  networkDeviceSimulator,
  NetworkDeviceSimulator,
} from './simulators';

// Scenarios
export {
  ALL_SCENARIOS,
  AUTH_SCENARIOS,
  MONITORING_SCENARIOS,
  RADIUS_SCENARIOS,
  AUTOMATION_SCENARIOS,
  EDGE_CASE_SCENARIOS,
  getScenariosByCategory,
  getScenarioById,
} from './scenarios';

// Mock Server (lazy export to avoid auto-starting)
export { startMockServer } from './mock-server';

// Type exports
export type {
  MockUser,
  MockRadiusUser,
  MockSession,
  MockNas,
  MockSubnet,
  MockAlert,
  MockMetrics,
} from './utils/data-generators';

export type {
  StateType,
  StateTransition,
  StateDefinition,
  StateMachineConfig,
  StateChangeCallback,
  SimulationScenario,
} from './utils/state-machine';

export type {
  LatencyProfile,
  ErrorProfile,
  ErrorType,
  SimulationResult,
} from './utils/delay-simulator';

export type {
  TestScenario,
  TestStep,
} from './scenarios';
