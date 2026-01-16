/**
 * Network Device Simulator
 * 
 * Simulates network devices (switches, routers, access points) for testing:
 * - Device status and metrics
 * - Interface statistics
 * - Configuration backup/restore
 * - Command execution
 * 
 * Supports multiple vendors: Cisco, MikroTik, Huawei, Aruba, Juniper
 */

import type { MockNas } from '../../utils/data-generators';
import { mockDataStore } from '../../utils/data-generators';
import { simulationConfig } from '../../simulation.config';

// ====================
// Types
// ====================

export interface DeviceInterface {
  name: string;
  description: string;
  type: 'ethernet' | 'vlan' | 'loopback' | 'tunnel';
  speed: number;  // Mbps
  mtu: number;
  macAddress: string;
  ipAddress?: string;
  status: 'up' | 'down' | 'admin-down';
  duplex: 'full' | 'half' | 'auto';
  statistics: InterfaceStats;
}

export interface InterfaceStats {
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrors: number;
  txErrors: number;
  rxDropped: number;
  txDropped: number;
  collisions: number;
  lastUpdate: string;
}

export interface DeviceMetrics {
  cpuPercent: number;
  memoryPercent: number;
  temperature: number;
  fanStatus: 'ok' | 'warning' | 'critical';
  powerStatus: 'ok' | 'warning' | 'critical';
  uptime: number;  // seconds
}

export interface DeviceConfig {
  hostname: string;
  version: string;
  config: string;
  lastBackup?: string;
  lastChange?: string;
}

export interface CommandResult {
  command: string;
  output: string;
  exitCode: number;
  executionTime: number;  // ms
}

export interface SimulatedDevice {
  info: MockNas;
  interfaces: DeviceInterface[];
  metrics: DeviceMetrics;
  config: DeviceConfig;
}

// ====================
// Command Templates
// ====================

const COMMAND_OUTPUTS: Record<string, Record<string, string>> = {
  cisco: {
    'show version': `Cisco IOS Software, C3560 Software (C3560-IPBASE-M), Version 15.0(2)SE7
ROM: Bootstrap program is C3560 boot loader
Switch uptime is {uptime}
System image file is "flash:c3560-ipbasek9-mz.150-2.SE7.bin"
{hostname} processor (revision G0) with 65536K bytes of memory.
Model number                    : WS-C3560-24PS-S
System serial number            : {serial}`,
    
    'show interfaces': `GigabitEthernet0/1 is {status}, line protocol is {status}
  Hardware is Gigabit Ethernet, address is {mac}
  Internet address is {ip}
  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec
  Full-duplex, 1000Mb/s, media type is 10/100/1000BaseTX
     {rx_packets} packets input, {rx_bytes} bytes
     {tx_packets} packets output, {tx_bytes} bytes`,
     
    'show running-config': `Building configuration...
Current configuration : {config_size} bytes
!
version 15.0
service timestamps debug datetime msec
hostname {hostname}
!
interface GigabitEthernet0/1
 description Uplink
 switchport mode trunk
!
end`,
  },
  
  mikrotik: {
    'system resource print': `uptime: {uptime}
version: {version}
build-time: Jul/02/2023 11:07:41
factory-software: 7.10
free-memory: {free_mem}MiB
total-memory: {total_mem}MiB
cpu: ARM
cpu-count: 4
cpu-frequency: 1400MHz
cpu-load: {cpu}%
free-hdd-space: {free_disk}MiB
total-hdd-space: {total_disk}MiB
architecture-name: arm64
board-name: {model}
platform: MikroTik`,

    'interface print': `Flags: D - dynamic, X - disabled, R - running, S - slave
 #     NAME                  TYPE       MTU L2MTU
 0  R  ether1                ether     1500  1592  {mac}
 1  R  ether2                ether     1500  1592  {mac2}
 2  R  ether3                ether     1500  1592  {mac3}`,
    
    'export': `/system identity
set name={hostname}
/interface ethernet
set [ find default-name=ether1 ] name=ether1-WAN
/ip address
add address={ip}/24 interface=ether1-WAN`,
  },
  
  huawei: {
    'display version': `Huawei Versatile Routing Platform Software
VRP (R) software, Version 8.180 (S5735 V200R019C10)
{hostname} uptime is {uptime}
HUAWEI S5735-L48T4X-A
{serial}`,
    
    'display interface brief': `Interface            PHY   Protocol InUti OutUti   inBand   outBand
GE0/0/1              up    up       0.01%  0.01%    {in_rate}    {out_rate}
GE0/0/2              up    up       0.01%  0.01%    {in_rate}    {out_rate}`,
    
    'display current-configuration': `#
sysname {hostname}
#
interface GigabitEthernet0/0/1
 description Uplink
 port link-type trunk
#
return`,
  },
  
  aruba: {
    'show system': `System Status
-------------
System Name: {hostname}
System Contact: admin@campus.local
System Location: Building {location}
System Uptime: {uptime}
System Model: {model}
System Serial Number: {serial}`,
    
    'show interface': `Interface {interface_name}
  Admin state is enabled, link state is up
  Address: {mac}
  MTU 1500
  Speed: 1000 Mbps, Duplex: Full
  In: {rx_bytes} bytes, {rx_packets} packets
  Out: {tx_bytes} bytes, {tx_packets} packets`,
    
    'show running-config': `hostname {hostname}
!
vlan 1
  name "DEFAULT_VLAN"
!
interface gigabitethernet 0/0/1
  description "Uplink"
!
end`,
  },
  
  juniper: {
    'show version': `Hostname: {hostname}
Model: {model}
Junos: {version}
JUNOS Base OS boot [20.4R3-S2.6]
Uptime: {uptime}`,
    
    'show interfaces terse': `Interface               Admin Link Proto    Local
ge-0/0/0                up    up
ge-0/0/0.0              up    up   inet     {ip}
ge-0/0/1                up    up`,
    
    'show configuration': `system {
    host-name {hostname};
}
interfaces {
    ge-0/0/0 {
        description "Uplink";
        unit 0 {
            family inet {
                address {ip}/24;
            }
        }
    }
}`,
  },
};

// ====================
// Simulator Implementation
// ====================

export class NetworkDeviceSimulator {
  private devices: Map<number, SimulatedDevice> = new Map();
  
  constructor() {
    this.initialize();
  }
  
  private initialize() {
    const nasDevices = mockDataStore.getNasDevices();
    
    nasDevices.forEach((nas: MockNas) => {
      const device: SimulatedDevice = {
        info: nas,
        interfaces: this.generateInterfaces(nas),
        metrics: this.generateMetrics(nas),
        config: this.generateConfig(nas),
      };
      
      this.devices.set(nas.id, device);
    });
  }
  
  private generateInterfaces(nas: MockNas): DeviceInterface[] {
    const { min, max } = simulationConfig.networkDevices.interfaceCountPerDevice;
    const count = Math.floor(Math.random() * (max - min) + min);
    const interfaces: DeviceInterface[] = [];
    
    for (let i = 0; i < count; i++) {
      const isUp = Math.random() > 0.1;
      const speed = [100, 1000, 10000][Math.floor(Math.random() * 3)];
      
      interfaces.push({
        name: this.getInterfaceName(nas.vendor, i),
        description: i === 0 ? 'Uplink' : `Port ${i}`,
        type: 'ethernet',
        speed,
        mtu: 1500,
        macAddress: this.generateMac(nas.id, i),
        ipAddress: i === 0 ? nas.nasname : undefined,
        status: isUp ? 'up' : Math.random() > 0.5 ? 'down' : 'admin-down',
        duplex: 'full',
        statistics: {
          rxBytes: Math.floor(Math.random() * 1000000000000),
          txBytes: Math.floor(Math.random() * 500000000000),
          rxPackets: Math.floor(Math.random() * 1000000000),
          txPackets: Math.floor(Math.random() * 500000000),
          rxErrors: Math.floor(Math.random() * 1000),
          txErrors: Math.floor(Math.random() * 500),
          rxDropped: Math.floor(Math.random() * 100),
          txDropped: Math.floor(Math.random() * 50),
          collisions: Math.floor(Math.random() * 10),
          lastUpdate: new Date().toISOString(),
        },
      });
    }
    
    return interfaces;
  }
  
  private getInterfaceName(vendor: string, index: number): string {
    const names: Record<string, (i: number) => string> = {
      cisco: (i) => `GigabitEthernet0/${i + 1}`,
      mikrotik: (i) => `ether${i + 1}`,
      huawei: (i) => `GE0/0/${i + 1}`,
      aruba: (i) => `1/1/${i + 1}`,
      juniper: (i) => `ge-0/0/${i}`,
    };
    return (names[vendor] || names.cisco)(index);
  }
  
  private generateMac(deviceId: number, interfaceIndex: number): string {
    const prefix = '00:1A:2B';
    const d1 = ((deviceId >> 8) & 0xFF).toString(16).padStart(2, '0');
    const d2 = (deviceId & 0xFF).toString(16).padStart(2, '0');
    const d3 = interfaceIndex.toString(16).padStart(2, '0');
    return `${prefix}:${d1}:${d2}:${d3}`.toUpperCase();
  }
  
  private generateMetrics(nas: MockNas): DeviceMetrics {
    const baseLoad = nas.status === 'online' ? 30 : nas.status === 'warning' ? 70 : 0;
    
    return {
      cpuPercent: baseLoad + Math.random() * 20,
      memoryPercent: 40 + Math.random() * 30,
      temperature: 35 + Math.random() * 20,
      fanStatus: Math.random() > 0.95 ? 'warning' : 'ok',
      powerStatus: Math.random() > 0.98 ? 'warning' : 'ok',
      uptime: nas.uptime_seconds,
    };
  }
  
  private generateConfig(nas: MockNas): DeviceConfig {
    return {
      hostname: nas.shortname,
      version: nas.firmware_version,
      config: this.generateConfigText(nas),
      lastBackup: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
      lastChange: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
  }
  
  private generateConfigText(nas: MockNas): string {
    const templates: Record<string, string> = {
      cisco: `!
version 15.0
hostname ${nas.shortname}
!
interface GigabitEthernet0/1
 description Uplink
 switchport mode trunk
!
radius-server host ${nas.nasname}
 key ${nas.secret}
!
end`,
      mikrotik: `/system identity
set name=${nas.shortname}
/radius
add address=${nas.nasname} secret=${nas.secret}
/interface ethernet
set [ find default-name=ether1 ] name=ether1-uplink`,
      huawei: `#
sysname ${nas.shortname}
#
radius-server template radius
 radius-server authentication ${nas.nasname} 1812
 radius-server shared-key cipher ${nas.secret}
#`,
      aruba: `hostname ${nas.shortname}
!
radius-server host ${nas.nasname}
 key ${nas.secret}
!`,
      juniper: `system {
    host-name ${nas.shortname};
}
access {
    radius-server {
        ${nas.nasname} {
            secret "${nas.secret}";
        }
    }
}`,
    };
    
    return templates[nas.vendor] || templates.cisco;
  }
  
  // ====================
  // Public API
  // ====================
  
  getDevice(deviceId: number): SimulatedDevice | undefined {
    return this.devices.get(deviceId);
  }
  
  getAllDevices(): SimulatedDevice[] {
    return Array.from(this.devices.values());
  }
  
  getDevicesByVendor(vendor: string): SimulatedDevice[] {
    return Array.from(this.devices.values())
      .filter(d => d.info.vendor === vendor);
  }
  
  getDevicesByStatus(status: MockNas['status']): SimulatedDevice[] {
    return Array.from(this.devices.values())
      .filter(d => d.info.status === status);
  }
  
  getInterfaces(deviceId: number): DeviceInterface[] {
    return this.devices.get(deviceId)?.interfaces || [];
  }
  
  getMetrics(deviceId: number): DeviceMetrics | undefined {
    return this.devices.get(deviceId)?.metrics;
  }
  
  getConfig(deviceId: number): DeviceConfig | undefined {
    return this.devices.get(deviceId)?.config;
  }
  
  async executeCommand(deviceId: number, command: string): Promise<CommandResult> {
    await this.simulateDelay();
    
    const device = this.devices.get(deviceId);
    if (!device) {
      return {
        command,
        output: 'Device not found',
        exitCode: 1,
        executionTime: 0,
      };
    }
    
    if (device.info.status === 'offline') {
      return {
        command,
        output: 'Connection timed out',
        exitCode: 2,
        executionTime: 5000,
      };
    }
    
    const startTime = Date.now();
    const output = this.processCommand(device, command);
    
    return {
      command,
      output,
      exitCode: output.includes('Unknown command') ? 1 : 0,
      executionTime: Date.now() - startTime,
    };
  }
  
  private processCommand(device: SimulatedDevice, command: string): string {
    const vendorCommands = COMMAND_OUTPUTS[device.info.vendor] || COMMAND_OUTPUTS.cisco;
    
    // Find matching command template
    const normalizedCmd = command.toLowerCase().trim();
    let template: string | undefined;
    
    for (const [key, value] of Object.entries(vendorCommands)) {
      if (normalizedCmd.includes(key) || key.includes(normalizedCmd)) {
        template = value;
        break;
      }
    }
    
    if (!template) {
      return `% Unknown command: ${command}`;
    }
    
    // Replace placeholders
    return this.interpolateTemplate(template, device);
  }
  
  private interpolateTemplate(template: string, device: SimulatedDevice): string {
    const days = Math.floor(device.metrics.uptime / 86400);
    const hours = Math.floor((device.metrics.uptime % 86400) / 3600);
    const minutes = Math.floor((device.metrics.uptime % 3600) / 60);
    
    const replacements: Record<string, string> = {
      '{hostname}': device.info.shortname,
      '{uptime}': `${days} days, ${hours} hours, ${minutes} minutes`,
      '{serial}': `SN${String(device.info.id).padStart(10, '0')}`,
      '{mac}': device.interfaces[0]?.macAddress || '00:00:00:00:00:00',
      '{mac2}': device.interfaces[1]?.macAddress || '00:00:00:00:00:01',
      '{mac3}': device.interfaces[2]?.macAddress || '00:00:00:00:00:02',
      '{ip}': device.info.nasname,
      '{status}': device.interfaces[0]?.status || 'down',
      '{rx_bytes}': String(device.interfaces[0]?.statistics.rxBytes || 0),
      '{tx_bytes}': String(device.interfaces[0]?.statistics.txBytes || 0),
      '{rx_packets}': String(device.interfaces[0]?.statistics.rxPackets || 0),
      '{tx_packets}': String(device.interfaces[0]?.statistics.txPackets || 0),
      '{cpu}': String(Math.round(device.metrics.cpuPercent)),
      '{version}': device.info.firmware_version,
      '{model}': device.info.model,
      '{config_size}': String(device.config.config.length),
      '{location}': device.info.description.split(' - ')[1] || 'Unknown',
      '{interface_name}': device.interfaces[0]?.name || 'GigabitEthernet0/1',
      '{free_mem}': String(Math.round(1024 * (1 - device.metrics.memoryPercent / 100))),
      '{total_mem}': '1024',
      '{free_disk}': '256',
      '{total_disk}': '512',
      '{in_rate}': `${Math.round(Math.random() * 100)}Mbps`,
      '{out_rate}': `${Math.round(Math.random() * 50)}Mbps`,
    };
    
    let result = template;
    for (const [key, value] of Object.entries(replacements)) {
      result = result.replace(new RegExp(key.replace(/[{}]/g, '\\$&'), 'g'), value);
    }
    
    return result;
  }
  
  async backupConfig(deviceId: number): Promise<{ success: boolean; config?: string; error?: string }> {
    await this.simulateDelay();
    
    const device = this.devices.get(deviceId);
    if (!device) {
      return { success: false, error: 'Device not found' };
    }
    
    if (device.info.status === 'offline') {
      return { success: false, error: 'Device is offline' };
    }
    
    device.config.lastBackup = new Date().toISOString();
    
    return {
      success: true,
      config: device.config.config,
    };
  }
  
  async restoreConfig(deviceId: number, config: string): Promise<{ success: boolean; error?: string }> {
    await this.simulateDelay();
    
    const device = this.devices.get(deviceId);
    if (!device) {
      return { success: false, error: 'Device not found' };
    }
    
    if (device.info.status === 'offline') {
      return { success: false, error: 'Device is offline' };
    }
    
    // Simulate config validation
    if (config.length < 10) {
      return { success: false, error: 'Invalid configuration' };
    }
    
    device.config.config = config;
    device.config.lastChange = new Date().toISOString();
    
    return { success: true };
  }
  
  // ====================
  // Simulation Updates
  // ====================
  
  tick() {
    this.devices.forEach((device) => {
      // Update metrics
      device.metrics.cpuPercent = Math.max(0, Math.min(100,
        device.metrics.cpuPercent + (Math.random() - 0.5) * 10
      ));
      device.metrics.memoryPercent = Math.max(0, Math.min(100,
        device.metrics.memoryPercent + (Math.random() - 0.5) * 2
      ));
      device.metrics.uptime += 30;  // 30 second tick
      
      // Update interface stats
      device.interfaces.forEach((iface) => {
        if (iface.status === 'up') {
          iface.statistics.rxBytes += Math.floor(Math.random() * 10000000);
          iface.statistics.txBytes += Math.floor(Math.random() * 5000000);
          iface.statistics.rxPackets += Math.floor(Math.random() * 10000);
          iface.statistics.txPackets += Math.floor(Math.random() * 5000);
          
          // Occasional errors
          if (Math.random() < 0.01) {
            iface.statistics.rxErrors += 1;
          }
          if (Math.random() < 0.005) {
            iface.statistics.txErrors += 1;
          }
          
          iface.statistics.lastUpdate = new Date().toISOString();
        }
      });
      
      // Random status changes
      if (Math.random() < 0.005) {  // 0.5% chance
        const currentStatus = device.info.status;
        if (currentStatus === 'online') {
          device.info.status = Math.random() < 0.5 ? 'warning' : 'offline';
        } else if (currentStatus === 'warning') {
          device.info.status = Math.random() < 0.7 ? 'online' : 'offline';
        } else {
          device.info.status = 'online';
        }
      }
    });
  }
  
  private async simulateDelay(): Promise<void> {
    if (!simulationConfig.networkDevices.enabled) return;
    
    const delay = Math.floor(Math.random() * 200 + 50);
    await new Promise(resolve => setTimeout(resolve, delay));
  }
}

// ====================
// Global Instance
// ====================

export const networkDeviceSimulator = new NetworkDeviceSimulator();
