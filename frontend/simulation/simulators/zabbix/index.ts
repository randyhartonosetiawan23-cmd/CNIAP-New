/**
 * Zabbix API Simulator
 * 
 * Simulates Zabbix server API for testing monitoring features:
 * - Host management
 * - Item data retrieval
 * - Trigger/Problem management
 * - History data
 * 
 * This simulator mimics the Zabbix JSON-RPC API without requiring
 * actual Zabbix infrastructure.
 */

import { simulationConfig } from '../../simulation.config';
import type { MockNas } from '../../utils/data-generators';
import { mockDataStore } from '../../utils/data-generators';

// ====================
// Zabbix Types
// ====================

export interface ZabbixHost {
  hostid: string;
  host: string;
  name: string;
  description: string;
  status: '0' | '1';  // 0 = monitored, 1 = unmonitored
  available: '0' | '1' | '2';  // 0 = unknown, 1 = available, 2 = unavailable
  groups: ZabbixHostGroup[];
  interfaces: ZabbixInterface[];
  inventory: Record<string, string>;
  tags: ZabbixTag[];
}

export interface ZabbixHostGroup {
  groupid: string;
  name: string;
}

export interface ZabbixInterface {
  interfaceid: string;
  type: '1' | '2' | '3' | '4';  // 1 = agent, 2 = SNMP, 3 = IPMI, 4 = JMX
  ip: string;
  dns: string;
  port: string;
  available: '0' | '1' | '2';
}

export interface ZabbixTag {
  tag: string;
  value: string;
}

export interface ZabbixItem {
  itemid: string;
  hostid: string;
  name: string;
  key_: string;
  type: string;
  value_type: '0' | '1' | '2' | '3' | '4';  // 0=float, 1=char, 2=log, 3=uint64, 4=text
  units: string;
  description: string;
  status: '0' | '1';
  lastvalue: string;
  lastclock: string;
  prevvalue?: string;
  state: '0' | '1';  // 0 = normal, 1 = not supported
}

export interface ZabbixTrigger {
  triggerid: string;
  description: string;
  expression: string;
  priority: '0' | '1' | '2' | '3' | '4' | '5';  // 0=not classified to 5=disaster
  status: '0' | '1';  // 0 = enabled, 1 = disabled
  value: '0' | '1';  // 0 = OK, 1 = PROBLEM
  lastchange: string;
  hosts: { hostid: string; host: string }[];
}

export interface ZabbixProblem {
  eventid: string;
  objectid: string;  // triggerid
  name: string;
  severity: string;
  acknowledged: '0' | '1';
  clock: string;
  r_eventid?: string;  // Recovery event
  r_clock?: string;
}

export interface ZabbixHistory {
  itemid: string;
  clock: string;
  value: string;
  ns?: string;
}

export interface ZabbixApiRequest {
  jsonrpc: '2.0';
  method: string;
  params: Record<string, unknown>;
  id: number;
  auth?: string;
}

export interface ZabbixApiResponse<T = unknown> {
  jsonrpc: '2.0';
  result: T;
  id: number;
  error?: {
    code: number;
    message: string;
    data: string;
  };
}

// ====================
// Simulator Implementation
// ====================

export class ZabbixSimulator {
  private hosts: Map<string, ZabbixHost> = new Map();
  private items: Map<string, ZabbixItem> = new Map();
  private triggers: Map<string, ZabbixTrigger> = new Map();
  private problems: Map<string, ZabbixProblem> = new Map();
  private historyData: Map<string, ZabbixHistory[]> = new Map();
  private authToken: string | null = null;
  
  constructor() {
    this.initialize();
  }
  
  private initialize() {
    this.generateHosts();
    this.generateItems();
    this.generateTriggers();
    this.generateProblems();
  }
  
  // ====================
  // Data Generation
  // ====================
  
  private generateHosts() {
    const nasDevices = mockDataStore.getNasDevices();
    
    nasDevices.forEach((nas: MockNas, index: number) => {
      const hostid = String(10000 + index);
      const host: ZabbixHost = {
        hostid,
        host: nas.shortname,
        name: nas.description,
        description: `${nas.vendor} ${nas.model}`,
        status: nas.status === 'offline' ? '1' : '0',
        available: nas.status === 'online' ? '1' : nas.status === 'warning' ? '1' : '2',
        groups: [
          { groupid: '10', name: 'Network Switches' },
          { groupid: String(20 + ['cisco', 'mikrotik', 'huawei', 'aruba', 'juniper'].indexOf(nas.vendor)), name: `Vendor/${nas.vendor}` },
        ],
        interfaces: [
          {
            interfaceid: String(100000 + index),
            type: '2',  // SNMP
            ip: nas.nasname,
            dns: `${nas.shortname.toLowerCase()}.campus.local`,
            port: '161',
            available: nas.status === 'online' ? '1' : '2',
          },
        ],
        inventory: {
          vendor: nas.vendor,
          model: nas.model,
          serialno_a: `SN${String(Math.random()).slice(2, 14)}`,
          os: nas.firmware_version,
          location: nas.description.split(' - ')[1] || 'Unknown',
        },
        tags: [
          { tag: 'vendor', value: nas.vendor },
          { tag: 'type', value: 'switch' },
        ],
      };
      
      this.hosts.set(hostid, host);
    });
    
    // Add some servers
    const servers = [
      { name: 'radius-server', ip: '10.0.0.10', description: 'FreeRADIUS Server' },
      { name: 'db-server', ip: '10.0.0.11', description: 'PostgreSQL Database' },
      { name: 'web-server', ip: '10.0.0.12', description: 'Web Application Server' },
      { name: 'monitor-server', ip: '10.0.0.13', description: 'Monitoring Server' },
    ];
    
    servers.forEach((server, index) => {
      const hostid = String(20000 + index);
      const host: ZabbixHost = {
        hostid,
        host: server.name,
        name: server.description,
        description: server.description,
        status: '0',
        available: '1',
        groups: [{ groupid: '30', name: 'Servers' }],
        interfaces: [
          {
            interfaceid: String(200000 + index),
            type: '1',  // Agent
            ip: server.ip,
            dns: `${server.name}.campus.local`,
            port: '10050',
            available: '1',
          },
        ],
        inventory: {
          type: 'Server',
          os: 'Linux',
        },
        tags: [
          { tag: 'type', value: 'server' },
          { tag: 'role', value: server.name.split('-')[0] },
        ],
      };
      
      this.hosts.set(hostid, host);
    });
  }
  
  private generateItems() {
    // Standard items for each host
    const standardItems = [
      { key: 'system.cpu.util', name: 'CPU utilization', units: '%', type: '0' },
      { key: 'vm.memory.util', name: 'Memory utilization', units: '%', type: '0' },
      { key: 'system.uptime', name: 'System uptime', units: 's', type: '3' },
      { key: 'icmpping', name: 'ICMP ping', units: '', type: '3' },
      { key: 'icmppingsec', name: 'ICMP response time', units: 's', type: '0' },
    ];
    
    // Network interface items
    const interfaceItems = [
      { key: 'net.if.in[eth0]', name: 'Incoming network traffic on eth0', units: 'Bps', type: '3' },
      { key: 'net.if.out[eth0]', name: 'Outgoing network traffic on eth0', units: 'Bps', type: '3' },
      { key: 'net.if.in[eth1]', name: 'Incoming network traffic on eth1', units: 'Bps', type: '3' },
      { key: 'net.if.out[eth1]', name: 'Outgoing network traffic on eth1', units: 'Bps', type: '3' },
    ];
    
    let itemIdCounter = 100000;
    
    this.hosts.forEach((host) => {
      const allItems = host.groups.some(g => g.name === 'Servers')
        ? [...standardItems, ...interfaceItems]
        : standardItems;
      
      allItems.forEach((itemDef) => {
        const itemid = String(itemIdCounter++);
        const item: ZabbixItem = {
          itemid,
          hostid: host.hostid,
          name: itemDef.name,
          key_: itemDef.key,
          type: '0',  // Zabbix agent
          value_type: itemDef.type as ZabbixItem['value_type'],
          units: itemDef.units,
          description: '',
          status: '0',
          lastvalue: this.generateItemValue(itemDef.key),
          lastclock: String(Math.floor(Date.now() / 1000)),
          state: '0',
        };
        
        this.items.set(itemid, item);
        
        // Generate history for this item
        this.generateItemHistory(itemid, itemDef.key);
      });
    });
  }
  
  private generateItemValue(key: string): string {
    switch (key) {
      case 'system.cpu.util':
        return String(Math.random() * 60 + 10);
      case 'vm.memory.util':
        return String(Math.random() * 40 + 40);
      case 'system.uptime':
        return String(Math.floor(Math.random() * 31536000));
      case 'icmpping':
        return Math.random() > 0.02 ? '1' : '0';
      case 'icmppingsec':
        return String(Math.random() * 0.05 + 0.001);
      case 'net.if.in[eth0]':
      case 'net.if.in[eth1]':
        return String(Math.floor(Math.random() * 100000000));
      case 'net.if.out[eth0]':
      case 'net.if.out[eth1]':
        return String(Math.floor(Math.random() * 50000000));
      default:
        return '0';
    }
  }
  
  private generateItemHistory(itemid: string, key: string) {
    const history: ZabbixHistory[] = [];
    const now = Math.floor(Date.now() / 1000);
    
    for (let i = 0; i < 100; i++) {
      history.push({
        itemid,
        clock: String(now - i * 300),  // 5-minute intervals
        value: this.generateItemValue(key),
      });
    }
    
    this.historyData.set(itemid, history);
  }
  
  private generateTriggers() {
    const triggerDefs = [
      { desc: 'High CPU utilization (>{$CPU.PUSED.MAX.WARN}%)', priority: '2', itemKey: 'system.cpu.util' },
      { desc: 'High memory utilization (>{$MEMORY.UTIL.MAX}%)', priority: '2', itemKey: 'vm.memory.util' },
      { desc: 'Host is unreachable by ICMP', priority: '4', itemKey: 'icmpping' },
      { desc: 'Host has been restarted', priority: '2', itemKey: 'system.uptime' },
    ];
    
    let triggerIdCounter = 50000;
    
    this.hosts.forEach((host) => {
      triggerDefs.forEach((triggerDef) => {
        const triggerid = String(triggerIdCounter++);
        const isProblematic = Math.random() < 0.1;  // 10% chance of problem
        
        const trigger: ZabbixTrigger = {
          triggerid,
          description: triggerDef.desc,
          expression: `{${host.host}:${triggerDef.itemKey}.last()}>80`,
          priority: triggerDef.priority as ZabbixTrigger['priority'],
          status: '0',
          value: isProblematic ? '1' : '0',
          lastchange: String(Math.floor(Date.now() / 1000) - Math.floor(Math.random() * 86400)),
          hosts: [{ hostid: host.hostid, host: host.host }],
        };
        
        this.triggers.set(triggerid, trigger);
      });
    });
  }
  
  private generateProblems() {
    let eventIdCounter = 1000000;
    
    this.triggers.forEach((trigger) => {
      if (trigger.value === '1') {
        const eventid = String(eventIdCounter++);
        const problem: ZabbixProblem = {
          eventid,
          objectid: trigger.triggerid,
          name: trigger.description,
          severity: trigger.priority,
          acknowledged: Math.random() < 0.3 ? '1' : '0',
          clock: trigger.lastchange,
        };
        
        this.problems.set(eventid, problem);
      }
    });
  }
  
  // ====================
  // API Methods
  // ====================
  
  async handleRequest(request: ZabbixApiRequest): Promise<ZabbixApiResponse> {
    await this.simulateDelay();
    
    // Authentication check
    if (request.method !== 'user.login' && request.method !== 'apiinfo.version') {
      if (!request.auth || request.auth !== this.authToken) {
        return this.errorResponse(request.id, -32602, 'Not authorized');
      }
    }
    
    try {
      const result = await this.processMethod(request.method, request.params);
      return { jsonrpc: '2.0', result, id: request.id };
    } catch (error) {
      return this.errorResponse(request.id, -32600, String(error));
    }
  }
  
  private async processMethod(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'user.login':
        return this.userLogin(params);
      case 'user.logout':
        return this.userLogout();
      case 'apiinfo.version':
        return '6.0.0';
      case 'host.get':
        return this.hostGet(params);
      case 'item.get':
        return this.itemGet(params);
      case 'trigger.get':
        return this.triggerGet(params);
      case 'problem.get':
        return this.problemGet(params);
      case 'history.get':
        return this.historyGet(params);
      case 'hostgroup.get':
        return this.hostGroupGet();
      case 'event.acknowledge':
        return this.eventAcknowledge(params);
      default:
        throw new Error(`Unknown method: ${method}`);
    }
  }
  
  private userLogin(_params: Record<string, unknown>): string {
    this.authToken = `mock-auth-${Date.now()}`;
    return this.authToken;
  }
  
  private userLogout(): boolean {
    this.authToken = null;
    return true;
  }
  
  private hostGet(params: Record<string, unknown>): ZabbixHost[] {
    let result = Array.from(this.hosts.values());
    
    // Filter by hostids
    if (params.hostids) {
      const ids = Array.isArray(params.hostids) ? params.hostids : [params.hostids];
      result = result.filter(h => ids.includes(h.hostid));
    }
    
    // Filter by groupids
    if (params.groupids) {
      const groupIds = Array.isArray(params.groupids) ? params.groupids : [params.groupids];
      result = result.filter(h => h.groups.some(g => groupIds.includes(g.groupid)));
    }
    
    // Filter by search
    if (params.search && typeof params.search === 'object') {
      const search = params.search as Record<string, string>;
      if (search.host) {
        result = result.filter(h => h.host.toLowerCase().includes(search.host.toLowerCase()));
      }
      if (search.name) {
        result = result.filter(h => h.name.toLowerCase().includes(search.name.toLowerCase()));
      }
    }
    
    // Limit
    if (params.limit && typeof params.limit === 'number') {
      result = result.slice(0, params.limit);
    }
    
    return result;
  }
  
  private itemGet(params: Record<string, unknown>): ZabbixItem[] {
    let result = Array.from(this.items.values());
    
    // Filter by hostids
    if (params.hostids) {
      const ids = Array.isArray(params.hostids) ? params.hostids : [params.hostids];
      result = result.filter(i => ids.includes(i.hostid));
    }
    
    // Filter by itemids
    if (params.itemids) {
      const ids = Array.isArray(params.itemids) ? params.itemids : [params.itemids];
      result = result.filter(i => ids.includes(i.itemid));
    }
    
    // Filter by search
    if (params.search && typeof params.search === 'object') {
      const search = params.search as Record<string, string>;
      if (search.key_) {
        result = result.filter(i => i.key_.includes(search.key_));
      }
      if (search.name) {
        result = result.filter(i => i.name.toLowerCase().includes(search.name.toLowerCase()));
      }
    }
    
    // Limit
    if (params.limit && typeof params.limit === 'number') {
      result = result.slice(0, params.limit);
    }
    
    return result;
  }
  
  private triggerGet(params: Record<string, unknown>): ZabbixTrigger[] {
    let result = Array.from(this.triggers.values());
    
    // Filter by value (only problems)
    if (params.only_true === true) {
      result = result.filter(t => t.value === '1');
    }
    
    // Filter by priority
    if (params.min_severity !== undefined) {
      const minSev = String(params.min_severity);
      result = result.filter(t => Number(t.priority) >= Number(minSev));
    }
    
    // Filter by hostids
    if (params.hostids) {
      const ids = Array.isArray(params.hostids) ? params.hostids : [params.hostids];
      result = result.filter(t => t.hosts.some(h => ids.includes(h.hostid)));
    }
    
    return result;
  }
  
  private problemGet(params: Record<string, unknown>): ZabbixProblem[] {
    let result = Array.from(this.problems.values());
    
    // Filter by severity
    if (params.severities) {
      const severities = Array.isArray(params.severities) ? params.severities : [params.severities];
      result = result.filter(p => severities.includes(p.severity));
    }
    
    // Filter by acknowledged
    if (params.acknowledged !== undefined) {
      result = result.filter(p => p.acknowledged === (params.acknowledged ? '1' : '0'));
    }
    
    // Time filter
    if (params.time_from) {
      result = result.filter(p => Number(p.clock) >= Number(params.time_from));
    }
    
    // Limit
    if (params.limit && typeof params.limit === 'number') {
      result = result.slice(0, params.limit);
    }
    
    return result;
  }
  
  private historyGet(params: Record<string, unknown>): ZabbixHistory[] {
    const itemids = Array.isArray(params.itemids) ? params.itemids : [params.itemids];
    let result: ZabbixHistory[] = [];
    
    itemids.forEach((itemid: string) => {
      const history = this.historyData.get(itemid) || [];
      result = result.concat(history);
    });
    
    // Time filter
    if (params.time_from) {
      result = result.filter(h => Number(h.clock) >= Number(params.time_from));
    }
    if (params.time_till) {
      result = result.filter(h => Number(h.clock) <= Number(params.time_till));
    }
    
    // Limit
    if (params.limit && typeof params.limit === 'number') {
      result = result.slice(0, params.limit);
    }
    
    return result;
  }
  
  private hostGroupGet(): ZabbixHostGroup[] {
    return [
      { groupid: '10', name: 'Network Switches' },
      { groupid: '20', name: 'Vendor/cisco' },
      { groupid: '21', name: 'Vendor/mikrotik' },
      { groupid: '22', name: 'Vendor/huawei' },
      { groupid: '23', name: 'Vendor/aruba' },
      { groupid: '24', name: 'Vendor/juniper' },
      { groupid: '30', name: 'Servers' },
    ];
  }
  
  private eventAcknowledge(params: Record<string, unknown>): boolean {
    const eventids = Array.isArray(params.eventids) ? params.eventids : [params.eventids];
    
    eventids.forEach((eventid: string) => {
      const problem = this.problems.get(eventid);
      if (problem) {
        problem.acknowledged = '1';
      }
    });
    
    return true;
  }
  
  private errorResponse(id: number, code: number, message: string): ZabbixApiResponse {
    return {
      jsonrpc: '2.0',
      result: null,
      id,
      error: { code, message, data: message },
    };
  }
  
  private async simulateDelay(): Promise<void> {
    if (!simulationConfig.zabbix.enabled) return;
    
    const delay = Math.floor(Math.random() * 50 + 10);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  // ====================
  // Simulation Updates
  // ====================
  
  tick() {
    const now = Math.floor(Date.now() / 1000);
    
    // Update item values
    this.items.forEach((item) => {
      item.prevvalue = item.lastvalue;
      item.lastvalue = this.generateItemValue(item.key_);
      item.lastclock = String(now);
      
      // Add to history
      const history = this.historyData.get(item.itemid) || [];
      history.unshift({ itemid: item.itemid, clock: String(now), value: item.lastvalue });
      if (history.length > 100) history.pop();
      this.historyData.set(item.itemid, history);
    });
    
    // Random trigger state changes
    this.triggers.forEach((trigger) => {
      if (Math.random() < 0.02) {  // 2% chance to toggle
        const wasOk = trigger.value === '0';
        trigger.value = wasOk ? '1' : '0';
        trigger.lastchange = String(now);
        
        if (wasOk) {
          // Create new problem
          const eventid = String(1000000 + this.problems.size);
          this.problems.set(eventid, {
            eventid,
            objectid: trigger.triggerid,
            name: trigger.description,
            severity: trigger.priority,
            acknowledged: '0',
            clock: String(now),
          });
        } else {
          // Resolve problem
          this.problems.forEach((problem, _eventid) => {
            if (problem.objectid === trigger.triggerid && !problem.r_eventid) {
              problem.r_eventid = String(1000000 + this.problems.size + 1);
              problem.r_clock = String(now);
            }
          });
        }
      }
    });
    
    // Random host availability changes
    this.hosts.forEach((host) => {
      if (Math.random() < 0.005) {  // 0.5% chance
        host.available = host.available === '1' ? '2' : '1';
        host.interfaces.forEach(iface => {
          iface.available = host.available;
        });
      }
    });
  }
}

// ====================
// Global Instance
// ====================

export const zabbixSimulator = new ZabbixSimulator();
