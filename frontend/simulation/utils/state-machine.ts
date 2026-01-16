/**
 * State Machine Simulator
 * 
 * Simulates complex state transitions for devices, sessions, and services.
 * Useful for testing UI responses to rapid state changes.
 */

export type StateType = 'device' | 'session' | 'service' | 'job';

export interface StateTransition {
  from: string;
  to: string;
  probability: number;
  minDuration: number;  // ms
  maxDuration: number;  // ms
}

export interface StateDefinition {
  name: string;
  isTerminal: boolean;
  transitions: StateTransition[];
}

export interface StateMachineConfig {
  type: StateType;
  initialState: string;
  states: StateDefinition[];
}

// ====================
// Predefined State Machines
// ====================

export const DEVICE_STATE_MACHINE: StateMachineConfig = {
  type: 'device',
  initialState: 'online',
  states: [
    {
      name: 'online',
      isTerminal: false,
      transitions: [
        { from: 'online', to: 'warning', probability: 0.05, minDuration: 30000, maxDuration: 300000 },
        { from: 'online', to: 'offline', probability: 0.01, minDuration: 5000, maxDuration: 60000 },
        { from: 'online', to: 'rebooting', probability: 0.005, minDuration: 60000, maxDuration: 180000 },
      ],
    },
    {
      name: 'warning',
      isTerminal: false,
      transitions: [
        { from: 'warning', to: 'online', probability: 0.6, minDuration: 10000, maxDuration: 120000 },
        { from: 'warning', to: 'critical', probability: 0.2, minDuration: 30000, maxDuration: 180000 },
        { from: 'warning', to: 'offline', probability: 0.1, minDuration: 5000, maxDuration: 30000 },
      ],
    },
    {
      name: 'critical',
      isTerminal: false,
      transitions: [
        { from: 'critical', to: 'warning', probability: 0.4, minDuration: 60000, maxDuration: 300000 },
        { from: 'critical', to: 'offline', probability: 0.3, minDuration: 10000, maxDuration: 60000 },
        { from: 'critical', to: 'online', probability: 0.2, minDuration: 120000, maxDuration: 600000 },
      ],
    },
    {
      name: 'offline',
      isTerminal: false,
      transitions: [
        { from: 'offline', to: 'online', probability: 0.7, minDuration: 30000, maxDuration: 600000 },
        { from: 'offline', to: 'maintenance', probability: 0.2, minDuration: 300000, maxDuration: 3600000 },
      ],
    },
    {
      name: 'rebooting',
      isTerminal: false,
      transitions: [
        { from: 'rebooting', to: 'online', probability: 0.95, minDuration: 60000, maxDuration: 300000 },
        { from: 'rebooting', to: 'offline', probability: 0.05, minDuration: 30000, maxDuration: 120000 },
      ],
    },
    {
      name: 'maintenance',
      isTerminal: false,
      transitions: [
        { from: 'maintenance', to: 'online', probability: 1.0, minDuration: 1800000, maxDuration: 14400000 },
      ],
    },
  ],
};

export const SESSION_STATE_MACHINE: StateMachineConfig = {
  type: 'session',
  initialState: 'authenticating',
  states: [
    {
      name: 'authenticating',
      isTerminal: false,
      transitions: [
        { from: 'authenticating', to: 'active', probability: 0.95, minDuration: 100, maxDuration: 2000 },
        { from: 'authenticating', to: 'rejected', probability: 0.05, minDuration: 50, maxDuration: 500 },
      ],
    },
    {
      name: 'active',
      isTerminal: false,
      transitions: [
        { from: 'active', to: 'idle', probability: 0.3, minDuration: 300000, maxDuration: 1800000 },
        { from: 'active', to: 'terminated', probability: 0.1, minDuration: 60000, maxDuration: 86400000 },
      ],
    },
    {
      name: 'idle',
      isTerminal: false,
      transitions: [
        { from: 'idle', to: 'active', probability: 0.7, minDuration: 10000, maxDuration: 60000 },
        { from: 'idle', to: 'terminated', probability: 0.3, minDuration: 300000, maxDuration: 900000 },
      ],
    },
    {
      name: 'terminated',
      isTerminal: true,
      transitions: [],
    },
    {
      name: 'rejected',
      isTerminal: true,
      transitions: [],
    },
  ],
};

export const JOB_STATE_MACHINE: StateMachineConfig = {
  type: 'job',
  initialState: 'pending',
  states: [
    {
      name: 'pending',
      isTerminal: false,
      transitions: [
        { from: 'pending', to: 'running', probability: 1.0, minDuration: 500, maxDuration: 5000 },
      ],
    },
    {
      name: 'running',
      isTerminal: false,
      transitions: [
        { from: 'running', to: 'successful', probability: 0.85, minDuration: 5000, maxDuration: 300000 },
        { from: 'running', to: 'failed', probability: 0.1, minDuration: 1000, maxDuration: 60000 },
        { from: 'running', to: 'canceled', probability: 0.05, minDuration: 1000, maxDuration: 30000 },
      ],
    },
    {
      name: 'successful',
      isTerminal: true,
      transitions: [],
    },
    {
      name: 'failed',
      isTerminal: true,
      transitions: [],
    },
    {
      name: 'canceled',
      isTerminal: true,
      transitions: [],
    },
  ],
};

// ====================
// State Machine Implementation
// ====================

export type StateChangeCallback = (entityId: string, oldState: string, newState: string) => void;

export class StateMachine {
  private config: StateMachineConfig;
  private entities: Map<string, { state: string; timer: NodeJS.Timeout | null }> = new Map();
  private onStateChange: StateChangeCallback | null = null;
  
  constructor(config: StateMachineConfig) {
    this.config = config;
  }
  
  setOnStateChange(callback: StateChangeCallback) {
    this.onStateChange = callback;
  }
  
  addEntity(entityId: string, initialState?: string): string {
    const state = initialState || this.config.initialState;
    this.entities.set(entityId, { state, timer: null });
    this.scheduleTransition(entityId);
    return state;
  }
  
  removeEntity(entityId: string) {
    const entity = this.entities.get(entityId);
    if (entity?.timer) {
      clearTimeout(entity.timer);
    }
    this.entities.delete(entityId);
  }
  
  getState(entityId: string): string | undefined {
    return this.entities.get(entityId)?.state;
  }
  
  getAllStates(): Map<string, string> {
    const states = new Map<string, string>();
    this.entities.forEach((value, key) => {
      states.set(key, value.state);
    });
    return states;
  }
  
  forceTransition(entityId: string, newState: string) {
    const entity = this.entities.get(entityId);
    if (entity) {
      const oldState = entity.state;
      entity.state = newState;
      
      // Clear existing timer
      if (entity.timer) {
        clearTimeout(entity.timer);
        entity.timer = null;
      }
      
      // Notify callback
      if (this.onStateChange) {
        this.onStateChange(entityId, oldState, newState);
      }
      
      // Schedule next transition if not terminal
      this.scheduleTransition(entityId);
    }
  }
  
  private scheduleTransition(entityId: string) {
    const entity = this.entities.get(entityId);
    if (!entity) return;
    
    const stateDef = this.config.states.find(s => s.name === entity.state);
    if (!stateDef || stateDef.isTerminal || stateDef.transitions.length === 0) {
      return;
    }
    
    // Select random transition based on probability
    const rand = Math.random();
    let cumulative = 0;
    let selectedTransition: StateTransition | null = null;
    
    for (const transition of stateDef.transitions) {
      cumulative += transition.probability;
      if (rand <= cumulative) {
        selectedTransition = transition;
        break;
      }
    }
    
    if (!selectedTransition) {
      selectedTransition = stateDef.transitions[stateDef.transitions.length - 1];
    }
    
    // Calculate delay
    const delay = Math.floor(
      Math.random() * (selectedTransition.maxDuration - selectedTransition.minDuration) +
      selectedTransition.minDuration
    );
    
    // Schedule transition
    entity.timer = setTimeout(() => {
      this.executeTransition(entityId, selectedTransition!.to);
    }, delay);
  }
  
  private executeTransition(entityId: string, newState: string) {
    const entity = this.entities.get(entityId);
    if (!entity) return;
    
    const oldState = entity.state;
    entity.state = newState;
    entity.timer = null;
    
    // Notify callback
    if (this.onStateChange) {
      this.onStateChange(entityId, oldState, newState);
    }
    
    // Schedule next transition
    this.scheduleTransition(entityId);
  }
  
  stop() {
    this.entities.forEach((entity) => {
      if (entity.timer) {
        clearTimeout(entity.timer);
      }
    });
    this.entities.clear();
  }
}

// ====================
// Factory Functions
// ====================

export function createDeviceStateMachine(): StateMachine {
  return new StateMachine(DEVICE_STATE_MACHINE);
}

export function createSessionStateMachine(): StateMachine {
  return new StateMachine(SESSION_STATE_MACHINE);
}

export function createJobStateMachine(): StateMachine {
  return new StateMachine(JOB_STATE_MACHINE);
}

// ====================
// Scenario Runner
// ====================

export interface SimulationScenario {
  name: string;
  description: string;
  duration: number;  // ms
  entityCount: number;
  stateMachine: StateMachineConfig;
  onUpdate?: (states: Map<string, string>) => void;
}

export class ScenarioRunner {
  private scenario: SimulationScenario | null = null;
  private stateMachine: StateMachine | null = null;
  private updateInterval: NodeJS.Timeout | null = null;
  private endTimeout: NodeJS.Timeout | null = null;
  
  async run(scenario: SimulationScenario): Promise<Map<string, string[]>> {
    this.scenario = scenario;
    this.stateMachine = new StateMachine(scenario.stateMachine);
    
    const history: Map<string, string[]> = new Map();
    
    // Track state changes
    this.stateMachine.setOnStateChange((entityId, oldState, newState) => {
      if (!history.has(entityId)) {
        history.set(entityId, [oldState]);
      }
      history.get(entityId)!.push(newState);
    });
    
    // Add entities
    for (let i = 0; i < scenario.entityCount; i++) {
      this.stateMachine.addEntity(`entity-${i}`);
    }
    
    // Set up periodic updates
    if (scenario.onUpdate) {
      this.updateInterval = setInterval(() => {
        scenario.onUpdate!(this.stateMachine!.getAllStates());
      }, 1000);
    }
    
    // Wait for scenario duration
    return new Promise((resolve) => {
      this.endTimeout = setTimeout(() => {
        this.stop();
        resolve(history);
      }, scenario.duration);
    });
  }
  
  stop() {
    if (this.stateMachine) {
      this.stateMachine.stop();
    }
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
    }
    if (this.endTimeout) {
      clearTimeout(this.endTimeout);
    }
  }
}
