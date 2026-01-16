/**
 * Network Delay and Error Simulator
 * 
 * Simulates realistic network conditions including:
 * - Variable latency
 * - Packet loss
 * - Timeouts
 * - Rate limiting
 * - Backend errors
 */

import { simulationConfig } from '../simulation.config';

export interface LatencyProfile {
  name: string;
  minMs: number;
  maxMs: number;
  jitterMs: number;
}

export interface ErrorProfile {
  name: string;
  errorRate: number;       // 0-1
  timeoutRate: number;     // 0-1
  rateLimitRate: number;   // 0-1
}

// ====================
// Predefined Profiles
// ====================

export const LATENCY_PROFILES: Record<string, LatencyProfile> = {
  local: {
    name: 'Local Development',
    minMs: 5,
    maxMs: 20,
    jitterMs: 5,
  },
  lan: {
    name: 'Local Network',
    minMs: 10,
    maxMs: 50,
    jitterMs: 10,
  },
  wan: {
    name: 'Wide Area Network',
    minMs: 50,
    maxMs: 200,
    jitterMs: 30,
  },
  cellular: {
    name: 'Cellular Network',
    minMs: 100,
    maxMs: 500,
    jitterMs: 100,
  },
  satellite: {
    name: 'Satellite Connection',
    minMs: 500,
    maxMs: 800,
    jitterMs: 50,
  },
  degraded: {
    name: 'Degraded Network',
    minMs: 200,
    maxMs: 2000,
    jitterMs: 500,
  },
};

export const ERROR_PROFILES: Record<string, ErrorProfile> = {
  stable: {
    name: 'Stable Environment',
    errorRate: 0.001,
    timeoutRate: 0.0005,
    rateLimitRate: 0.0001,
  },
  normal: {
    name: 'Normal Production',
    errorRate: 0.01,
    timeoutRate: 0.005,
    rateLimitRate: 0.001,
  },
  stressed: {
    name: 'Under Load',
    errorRate: 0.05,
    timeoutRate: 0.02,
    rateLimitRate: 0.01,
  },
  chaotic: {
    name: 'Chaos Testing',
    errorRate: 0.15,
    timeoutRate: 0.1,
    rateLimitRate: 0.05,
  },
};

// ====================
// Simulator Class
// ====================

export type ErrorType = 'none' | 'server_error' | 'timeout' | 'rate_limit' | 'bad_gateway' | 'service_unavailable';

export interface SimulationResult {
  delayed: boolean;
  delayMs: number;
  error: ErrorType;
  shouldRetry: boolean;
}

export class DelaySimulator {
  private latencyProfile: LatencyProfile;
  private errorProfile: ErrorProfile;
  private requestCount: number = 0;
  private errorCount: number = 0;
  private totalLatency: number = 0;
  
  constructor(
    latencyProfile: LatencyProfile = LATENCY_PROFILES.lan,
    errorProfile: ErrorProfile = ERROR_PROFILES.normal
  ) {
    this.latencyProfile = latencyProfile;
    this.errorProfile = errorProfile;
  }
  
  setLatencyProfile(profile: LatencyProfile | string) {
    if (typeof profile === 'string') {
      this.latencyProfile = LATENCY_PROFILES[profile] || LATENCY_PROFILES.lan;
    } else {
      this.latencyProfile = profile;
    }
  }
  
  setErrorProfile(profile: ErrorProfile | string) {
    if (typeof profile === 'string') {
      this.errorProfile = ERROR_PROFILES[profile] || ERROR_PROFILES.normal;
    } else {
      this.errorProfile = profile;
    }
  }
  
  /**
   * Calculate simulated delay and potential error
   */
  simulate(): SimulationResult {
    this.requestCount++;
    
    // Check for errors first
    const errorType = this.checkForError();
    if (errorType !== 'none') {
      this.errorCount++;
      return {
        delayed: false,
        delayMs: 0,
        error: errorType,
        shouldRetry: errorType === 'rate_limit' || errorType === 'service_unavailable',
      };
    }
    
    // Calculate delay
    const baseDelay = Math.random() * (this.latencyProfile.maxMs - this.latencyProfile.minMs) + this.latencyProfile.minMs;
    const jitter = (Math.random() - 0.5) * 2 * this.latencyProfile.jitterMs;
    const finalDelay = Math.max(0, Math.round(baseDelay + jitter));
    
    this.totalLatency += finalDelay;
    
    return {
      delayed: simulationConfig.features.enableLatencySimulation,
      delayMs: finalDelay,
      error: 'none',
      shouldRetry: false,
    };
  }
  
  private checkForError(): ErrorType {
    if (!simulationConfig.features.enableErrorInjection) {
      return 'none';
    }
    
    const rand = Math.random();
    
    // Check rate limiting first (most common transient error)
    if (rand < this.errorProfile.rateLimitRate) {
      return 'rate_limit';
    }
    
    // Check timeout
    if (rand < this.errorProfile.timeoutRate) {
      return 'timeout';
    }
    
    // Check server errors
    if (rand < this.errorProfile.errorRate) {
      const errorTypes: ErrorType[] = ['server_error', 'bad_gateway', 'service_unavailable'];
      return errorTypes[Math.floor(Math.random() * errorTypes.length)];
    }
    
    return 'none';
  }
  
  /**
   * Apply simulated delay (async)
   */
  async applyDelay(): Promise<SimulationResult> {
    const result = this.simulate();
    
    if (result.error === 'timeout') {
      await this.sleep(simulationConfig.timing.timeoutThreshold);
      throw new Error('Request timeout');
    }
    
    if (result.error !== 'none') {
      throw new SimulatedError(result.error);
    }
    
    if (result.delayed && result.delayMs > 0) {
      await this.sleep(result.delayMs);
    }
    
    return result;
  }
  
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  // Statistics
  getStats() {
    return {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      errorRate: this.requestCount > 0 ? this.errorCount / this.requestCount : 0,
      averageLatency: this.requestCount > 0 ? this.totalLatency / this.requestCount : 0,
    };
  }
  
  resetStats() {
    this.requestCount = 0;
    this.errorCount = 0;
    this.totalLatency = 0;
  }
}

// ====================
// Custom Error Class
// ====================

export class SimulatedError extends Error {
  type: ErrorType;
  statusCode: number;
  
  constructor(type: ErrorType) {
    const messages: Record<ErrorType, string> = {
      none: 'No error',
      server_error: 'Internal Server Error',
      timeout: 'Request Timeout',
      rate_limit: 'Rate Limit Exceeded',
      bad_gateway: 'Bad Gateway',
      service_unavailable: 'Service Unavailable',
    };
    
    const codes: Record<ErrorType, number> = {
      none: 200,
      server_error: 500,
      timeout: 408,
      rate_limit: 429,
      bad_gateway: 502,
      service_unavailable: 503,
    };
    
    super(messages[type]);
    this.type = type;
    this.statusCode = codes[type];
    this.name = 'SimulatedError';
  }
}

// ====================
// Middleware Factory
// ====================

export function createDelayMiddleware(simulator: DelaySimulator) {
  return async function delayMiddleware(
    _req: unknown,
    _res: unknown,
    next: () => void
  ) {
    try {
      await simulator.applyDelay();
      next();
    } catch (error) {
      if (error instanceof SimulatedError) {
        // Re-throw to be handled by error middleware
        throw error;
      }
      next();
    }
  };
}

// ====================
// Scenario Presets
// ====================

export const NETWORK_SCENARIOS = {
  /**
   * Simulate network partition (complete outage)
   */
  networkPartition: () => {
    const simulator = new DelaySimulator(
      { name: 'Partition', minMs: 0, maxMs: 0, jitterMs: 0 },
      { name: 'Partition', errorRate: 1.0, timeoutRate: 0, rateLimitRate: 0 }
    );
    return simulator;
  },
  
  /**
   * Simulate slow network with high latency
   */
  slowNetwork: () => {
    return new DelaySimulator(LATENCY_PROFILES.degraded, ERROR_PROFILES.normal);
  },
  
  /**
   * Simulate rate limiting during traffic spike
   */
  rateLimitSpike: () => {
    return new DelaySimulator(
      LATENCY_PROFILES.lan,
      { name: 'RateLimit', errorRate: 0.01, timeoutRate: 0.01, rateLimitRate: 0.3 }
    );
  },
  
  /**
   * Simulate backend under heavy load
   */
  backendOverload: () => {
    return new DelaySimulator(
      { name: 'Overload', minMs: 500, maxMs: 3000, jitterMs: 500 },
      { name: 'Overload', errorRate: 0.1, timeoutRate: 0.15, rateLimitRate: 0.05 }
    );
  },
  
  /**
   * Simulate intermittent connectivity
   */
  intermittent: () => {
    return new DelaySimulator(
      { name: 'Intermittent', minMs: 100, maxMs: 1000, jitterMs: 400 },
      { name: 'Intermittent', errorRate: 0.2, timeoutRate: 0.1, rateLimitRate: 0 }
    );
  },
  
  /**
   * Ideal conditions for baseline testing
   */
  ideal: () => {
    return new DelaySimulator(LATENCY_PROFILES.local, ERROR_PROFILES.stable);
  },
};

// ====================
// Global Instance
// ====================

export const globalDelaySimulator = new DelaySimulator();
