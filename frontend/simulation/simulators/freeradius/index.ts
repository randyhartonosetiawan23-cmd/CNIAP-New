/**
 * FreeRADIUS Simulator
 * 
 * Simulates FreeRADIUS server behavior for testing RADIUS operations:
 * - Authentication (Access-Request/Accept/Reject)
 * - Accounting (Start/Interim/Stop)
 * - CoA/Disconnect Messages
 * 
 * This simulator mimics the behavior of a real FreeRADIUS server
 * without requiring actual RADIUS infrastructure.
 */

import type {
  MockRadiusUser,
  MockSession,
} from '../../utils/data-generators';
import {
  generateMockSession,
  mockDataStore,
} from '../../utils/data-generators';
import { simulationConfig } from '../../simulation.config';

// ====================
// RADIUS Protocol Types
// ====================

export type RadiusCode = 
  | 'Access-Request'
  | 'Access-Accept'
  | 'Access-Reject'
  | 'Access-Challenge'
  | 'Accounting-Request'
  | 'Accounting-Response'
  | 'CoA-Request'
  | 'CoA-ACK'
  | 'CoA-NAK'
  | 'Disconnect-Request'
  | 'Disconnect-ACK'
  | 'Disconnect-NAK';

export interface RadiusAttribute {
  type: number;
  name: string;
  value: string | number;
}

export interface RadiusPacket {
  code: RadiusCode;
  identifier: number;
  authenticator?: string;
  attributes: RadiusAttribute[];
}

export interface AuthRequest {
  username: string;
  password?: string;
  nasIpAddress: string;
  nasPortId?: string;
  callingStationId?: string;  // MAC address
  calledStationId?: string;
  serviceType?: string;
}

export interface AuthResponse {
  accepted: boolean;
  rejectReason?: string;
  sessionTimeout?: number;
  idleTimeout?: number;
  framedIpAddress?: string;
  framedIpNetmask?: string;
  downloadBandwidth?: number;
  uploadBandwidth?: number;
  vlanId?: number;
  attributes: RadiusAttribute[];
}

export interface AccountingRequest {
  type: 'Start' | 'Interim-Update' | 'Stop';
  sessionId: string;
  username: string;
  nasIpAddress: string;
  nasPortId?: string;
  framedIpAddress?: string;
  inputOctets?: number;
  outputOctets?: number;
  inputPackets?: number;
  outputPackets?: number;
  sessionTime?: number;
  terminateCause?: string;
}

// ====================
// Simulator Implementation
// ====================

export class FreeRadiusSimulator {
  private activeSessions: Map<string, MockSession> = new Map();
  private authAttempts: Map<string, number> = new Map();  // Track failed attempts
  private macBindings: Map<string, string> = new Map();   // MAC -> Username
  
  constructor() {
    this.loadInitialSessions();
  }
  
  private loadInitialSessions() {
    // Load existing sessions from mock data store
    const sessions = mockDataStore.getSessions().filter((s: MockSession) => s.status === 'active');
    sessions.forEach((s: MockSession) => {
      this.activeSessions.set(s.id, s);
      if (s.calling_station_id) {
        this.macBindings.set(s.calling_station_id, s.username);
      }
    });
  }
  
  // ====================
  // Authentication
  // ====================
  
  async authenticate(request: AuthRequest): Promise<AuthResponse> {
    await this.simulateDelay();
    
    // Find user in database
    const users = mockDataStore.getRadiusUsers();
    const user = users.find((u: MockRadiusUser) => u.username === request.username);
    
    if (!user) {
      this.trackFailedAuth(request.username);
      return this.createRejectResponse('User not found');
    }
    
    // Check user status
    if (user.status === 'suspended') {
      return this.createRejectResponse('Account suspended');
    }
    
    if (user.status === 'expired') {
      return this.createRejectResponse('Account expired');
    }
    
    // Check validity period
    if (user.valid_until) {
      const validUntil = new Date(user.valid_until);
      if (validUntil < new Date()) {
        return this.createRejectResponse('Account validity expired');
      }
    }
    
    // Check MAC binding (if configured)
    if (user.mac_address && request.callingStationId) {
      if (user.mac_address.toLowerCase() !== request.callingStationId.toLowerCase()) {
        return this.createRejectResponse('MAC address mismatch');
      }
    }
    
    // Check simultaneous sessions
    const userSessions = Array.from(this.activeSessions.values())
      .filter(s => s.username === request.username);
    if (userSessions.length >= user.simultaneous_use) {
      return this.createRejectResponse('Maximum sessions exceeded');
    }
    
    // Check quota
    if (user.data_quota_mb && user.data_used_mb >= user.data_quota_mb) {
      return this.createRejectResponse('Data quota exceeded');
    }
    
    if (user.time_quota_minutes && user.time_used_minutes >= user.time_quota_minutes) {
      return this.createRejectResponse('Time quota exceeded');
    }
    
    // Authentication successful
    return this.createAcceptResponse(user, request);
  }
  
  private createRejectResponse(reason: string): AuthResponse {
    return {
      accepted: false,
      rejectReason: reason,
      attributes: [
        { type: 18, name: 'Reply-Message', value: reason },
      ],
    };
  }
  
  private createAcceptResponse(user: MockRadiusUser, request: AuthRequest): AuthResponse {
    const framedIp = this.allocateIpAddress(request.nasIpAddress);
    
    // Determine bandwidth based on group
    const bandwidthProfiles: Record<string, { down: number; up: number }> = {
      students: { down: 10000000, up: 5000000 },    // 10 Mbps / 5 Mbps
      staff: { down: 50000000, up: 25000000 },      // 50 Mbps / 25 Mbps
      faculty: { down: 100000000, up: 50000000 },   // 100 Mbps / 50 Mbps
      guests: { down: 5000000, up: 2000000 },       // 5 Mbps / 2 Mbps
      admin: { down: 1000000000, up: 1000000000 },  // 1 Gbps
    };
    
    const bandwidth = bandwidthProfiles[user.group_name] || bandwidthProfiles.guests;
    
    // Calculate session timeout (remaining quota if applicable)
    let sessionTimeout = 86400; // Default 24 hours
    if (user.time_quota_minutes) {
      const remainingMinutes = user.time_quota_minutes - user.time_used_minutes;
      sessionTimeout = Math.min(sessionTimeout, remainingMinutes * 60);
    }
    
    const attributes: RadiusAttribute[] = [
      { type: 6, name: 'Service-Type', value: 'Framed-User' },
      { type: 8, name: 'Framed-IP-Address', value: framedIp },
      { type: 9, name: 'Framed-IP-Netmask', value: '255.255.255.0' },
      { type: 27, name: 'Session-Timeout', value: sessionTimeout },
      { type: 28, name: 'Idle-Timeout', value: 1800 },
      // Mikrotik rate limit attribute
      { type: 8, name: 'Mikrotik-Rate-Limit', value: `${bandwidth.up}/${bandwidth.down}` },
    ];
    
    // Add VLAN if applicable
    const vlanMap: Record<string, number> = {
      students: 100,
      staff: 200,
      faculty: 300,
      guests: 400,
      admin: 10,
    };
    if (vlanMap[user.group_name]) {
      attributes.push(
        { type: 64, name: 'Tunnel-Type', value: 'VLAN' },
        { type: 65, name: 'Tunnel-Medium-Type', value: 'IEEE-802' },
        { type: 81, name: 'Tunnel-Private-Group-ID', value: vlanMap[user.group_name] }
      );
    }
    
    return {
      accepted: true,
      sessionTimeout,
      idleTimeout: 1800,
      framedIpAddress: framedIp,
      framedIpNetmask: '255.255.255.0',
      downloadBandwidth: bandwidth.down,
      uploadBandwidth: bandwidth.up,
      vlanId: vlanMap[user.group_name],
      attributes,
    };
  }
  
  private allocateIpAddress(nasIp: string): string {
    // Simple IP allocation based on NAS
    const parts = nasIp.split('.');
    const subnet = parts.slice(0, 2).join('.');
    const host = Math.floor(Math.random() * 250) + 2;
    return `${subnet}.${Math.floor(Math.random() * 255)}.${host}`;
  }
  
  private trackFailedAuth(username: string) {
    const attempts = (this.authAttempts.get(username) || 0) + 1;
    this.authAttempts.set(username, attempts);
    
    // Log warning for potential brute force
    if (attempts >= 5) {
      console.warn(`[RADIUS] Multiple failed auth attempts for user: ${username}`);
    }
  }
  
  // ====================
  // Accounting
  // ====================
  
  async processAccounting(request: AccountingRequest): Promise<boolean> {
    await this.simulateDelay();
    
    switch (request.type) {
      case 'Start':
        return this.handleAccountingStart(request);
      case 'Interim-Update':
        return this.handleAccountingInterim(request);
      case 'Stop':
        return this.handleAccountingStop(request);
    }
  }
  
  private handleAccountingStart(request: AccountingRequest): boolean {
    const session: MockSession = {
      id: request.sessionId,
      username: request.username,
      nas_ip_address: request.nasIpAddress,
      nas_port_id: request.nasPortId || 'unknown',
      calling_station_id: '',  // Will be updated
      framed_ip_address: request.framedIpAddress || '',
      session_start: new Date().toISOString(),
      session_duration: 0,
      input_octets: 0,
      output_octets: 0,
      terminate_cause: null,
      status: 'active',
    };
    
    this.activeSessions.set(request.sessionId, session);
    mockDataStore.addSession(session);
    
    console.info(`[RADIUS] Session started: ${request.sessionId} for ${request.username}`);
    return true;
  }
  
  private handleAccountingInterim(request: AccountingRequest): boolean {
    const session = this.activeSessions.get(request.sessionId);
    if (!session) {
      console.warn(`[RADIUS] Interim update for unknown session: ${request.sessionId}`);
      return false;
    }
    
    // Update session data
    session.session_duration = request.sessionTime || session.session_duration;
    session.input_octets = request.inputOctets || session.input_octets;
    session.output_octets = request.outputOctets || session.output_octets;
    
    // Update user quota usage
    const users = mockDataStore.getRadiusUsers();
    const user = users.find((u: MockRadiusUser) => u.username === request.username);
    if (user) {
      user.data_used_mb += Math.round((request.inputOctets || 0) / 1024 / 1024);
      user.time_used_minutes += Math.round((request.sessionTime || 0) / 60);
    }
    
    return true;
  }
  
  private handleAccountingStop(request: AccountingRequest): boolean {
    const session = this.activeSessions.get(request.sessionId);
    if (!session) {
      console.warn(`[RADIUS] Stop for unknown session: ${request.sessionId}`);
      return false;
    }
    
    // Update final session data
    session.status = 'terminated';
    session.session_duration = request.sessionTime || session.session_duration;
    session.input_octets = request.inputOctets || session.input_octets;
    session.output_octets = request.outputOctets || session.output_octets;
    session.terminate_cause = request.terminateCause || 'User-Request';
    
    this.activeSessions.delete(request.sessionId);
    mockDataStore.terminateSession(request.sessionId);
    
    console.info(`[RADIUS] Session stopped: ${request.sessionId} (${request.terminateCause})`);
    return true;
  }
  
  // ====================
  // CoA / Disconnect
  // ====================
  
  async disconnectSession(sessionId: string, reason: string = 'Admin-Reset'): Promise<boolean> {
    await this.simulateDelay();
    
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.warn(`[RADIUS] Disconnect request for unknown session: ${sessionId}`);
      return false;
    }
    
    // Process as accounting stop
    await this.processAccounting({
      type: 'Stop',
      sessionId,
      username: session.username,
      nasIpAddress: session.nas_ip_address,
      sessionTime: session.session_duration,
      inputOctets: session.input_octets,
      outputOctets: session.output_octets,
      terminateCause: reason,
    });
    
    return true;
  }
  
  async changeAuthorization(
    sessionId: string,
    changes: Partial<{ bandwidth: { up: number; down: number }; sessionTimeout: number }>
  ): Promise<boolean> {
    await this.simulateDelay();
    
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      console.warn(`[RADIUS] CoA request for unknown session: ${sessionId}`);
      return false;
    }
    
    console.info(`[RADIUS] CoA applied to session ${sessionId}:`, changes);
    return true;
  }
  
  // ====================
  // Session Queries
  // ====================
  
  getActiveSessions(): MockSession[] {
    return Array.from(this.activeSessions.values());
  }
  
  getSessionCount(): number {
    return this.activeSessions.size;
  }
  
  getUserSessions(username: string): MockSession[] {
    return Array.from(this.activeSessions.values())
      .filter(s => s.username === username);
  }
  
  getSessionByIp(ipAddress: string): MockSession | undefined {
    return Array.from(this.activeSessions.values())
      .find(s => s.framed_ip_address === ipAddress);
  }
  
  // ====================
  // Simulation Helpers
  // ====================
  
  private async simulateDelay(): Promise<void> {
    if (!simulationConfig.freeradius.enabled) return;
    
    const { min, max } = simulationConfig.freeradius.responseDelay;
    const delay = Math.floor(Math.random() * (max - min) + min);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  /**
   * Simulate session activity (call periodically)
   */
  tick() {
    // Update active session counters
    this.activeSessions.forEach((session) => {
      session.session_duration += 30;  // Add 30 seconds
      session.input_octets += Math.floor(Math.random() * 100000);
      session.output_octets += Math.floor(Math.random() * 10000);
    });
    
    // Random session terminations
    const toTerminate: string[] = [];
    this.activeSessions.forEach((session, id) => {
      if (Math.random() < 0.01) {  // 1% chance per tick
        toTerminate.push(id);
      }
    });
    
    toTerminate.forEach(id => {
      this.disconnectSession(id, 'Session-Timeout');
    });
    
    // Random new sessions
    if (Math.random() < 0.05) {  // 5% chance per tick
      const newSession = generateMockSession();
      this.activeSessions.set(newSession.id, newSession);
    }
  }
  
  /**
   * Generate bulk sessions for load testing
   */
  generateBulkSessions(count: number): MockSession[] {
    const sessions: MockSession[] = [];
    for (let i = 0; i < count; i++) {
      const session = generateMockSession();
      this.activeSessions.set(session.id, session);
      sessions.push(session);
    }
    return sessions;
  }
  
  /**
   * Simulate authentication storm
   */
  async simulateAuthStorm(requestsPerSecond: number, durationSeconds: number): Promise<void> {
    const users = mockDataStore.getRadiusUsers();
    const interval = 1000 / requestsPerSecond;
    
    const endTime = Date.now() + (durationSeconds * 1000);
    
    while (Date.now() < endTime) {
      const user = users[Math.floor(Math.random() * users.length)];
      await this.authenticate({
        username: user.username,
        nasIpAddress: `192.168.${Math.floor(Math.random() * 255)}.1`,
      });
      await new Promise(resolve => setTimeout(resolve, interval));
    }
  }
}

// ====================
// Global Instance
// ====================

export const freeradiusSimulator = new FreeRadiusSimulator();
