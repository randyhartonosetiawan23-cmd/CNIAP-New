import { describe, expect, it } from 'vitest';
import { formatAccountRate, formatOperationalBytes, formatOperationalDate, latestDeviceObservation, readQuotaNumber, workspaceSync } from './radius-operations.utils';
import { alignedBandwidth, interfaceUnit, sourceRate } from './bandwidth-series.utils';
import type { UserDevice } from '@/services/radius-api';

describe('Operational data truth and units', () => {
  it('uses decimal kbps-to-Mbps and preserves configured zero instead of declaring no limit', () => {
    expect(formatAccountRate(10000)).toBe('10 Mbps'); expect(formatAccountRate(0)).toBe('0 Mbps'); expect(formatAccountRate(null)).toBe('Not set on account');
  });
  it('distinguishes missing observations from zero and formats invalid timestamps safely', () => {
    expect(formatOperationalBytes(0)).toBe('0 B'); expect(formatOperationalBytes(undefined)).toBe('—');
    expect(readQuotaNumber({}, 'daily_time_seconds')).toBeNull(); expect(readQuotaNumber({ daily_time_seconds:0 },'daily_time_seconds')).toBe(0);
    expect(readQuotaNumber({'Usage-Time-Daily':'60'},'daily_time_seconds','Usage-Time-Daily')).toBe(60); expect(formatOperationalDate('broken')).toBe('Not recorded');
  });
  it('uses actual device observation timestamps and marks partial synchronization', () => {
    expect(latestDeviceObservation([{last_seen:'2026-10-09T01:00:00Z'},{last_seen:'2026-10-10T01:00:00Z'}] as UserDevice[])).toBe('2026-10-10T01:00:00Z');
    expect(workspaceSync([{isError:false,isFetching:false,dataUpdatedAt:5},{isError:false,isFetching:true,dataUpdatedAt:0}]).healthy).toBeNull();
    expect(workspaceSync([{isError:true,isFetching:false,dataUpdatedAt:5}]).healthy).toBe(false);
  });
  it('retains sparse interface directions as null and interprets units only from metadata', () => {
    expect(alignedBandwidth({name:'ether1',in:[{timestamp:2,value:0}],out:[{timestamp:1,value:8}]})).toEqual([{time:1,input:null,output:8},{time:2,input:0,output:null}]);
    expect(interfaceUnit('ether1',[{name:'Interface ether1: Bits received',key_:'net.if.in[ether1]',units:'bps'}])).toBe('bps');
    expect(sourceRate(1000000,'bps')).toBe('1 Mbps'); expect(sourceRate(1048576,'Bps')).toBe('1 MiB/s'); expect(sourceRate(10)).toBe('10 source units');
    expect(interfaceUnit('ether1',[{name:'Interface ether1: Input',key_:'net.if.in[ether1]',units:'bps'},{name:'Interface ether1: Output',key_:'net.if.out[ether1]',units:'Bps'}])).toBeNull();
  });
});
