/**
 * CNIAP v2 - Widget Showcase
 */

'use client';

import React, { useMemo, useState } from 'react';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';
import { Activity, AlertTriangle, Gauge, ShieldCheck, TrendingUp, Wifi } from 'lucide-react';
import { Card } from '@/components/ui/Card';

type ShowcaseTab = 'loading' | 'error' | 'empty' | 'skeleton' | 'data';

export default function WidgetShowcasePage() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('loading');

  const loadingVariants = useMemo(() => ([
    { title: 'Default', element: <WidgetStates.Loading message="Syncing widgets" /> },
    { title: 'Spinner', element: <WidgetStates.Loading variant="spinner" message="Connecting" subMessage="Negotiating TLS" /> },
    { title: 'Dots', element: <WidgetStates.Loading variant="dots" message="Fetching metrics" /> },
    { title: 'Pulse', element: <WidgetStates.Loading variant="pulse" message="Preparing charts" /> },
  ]), []);

  const errorVariants = useMemo(() => ([
    { title: 'Network', element: <WidgetStates.Error variant="network" title="Network unreachable" error="Gateway timed out" /> },
    { title: 'Server', element: <WidgetStates.Error variant="server" title="Upstream error" error="Upstream proxy 502" /> },
    { title: 'Permission', element: <WidgetStates.Error variant="permission" title="Access denied" error="Missing scope: dashboards:read" /> },
    { title: 'Default', element: <WidgetStates.Error variant="default" error="Unexpected failure" /> },
  ]), []);

  const emptyVariants = useMemo(() => ([
    { title: 'No Traffic', element: <WidgetStates.NoTraffic /> },
    { title: 'No Alerts', element: <WidgetStates.NoAlerts /> },
    { title: 'No Sessions', element: <WidgetStates.NoSessions /> },
    { title: 'No History', element: <WidgetStates.NoHistory /> },
  ]), []);

  const skeletonVariants = useMemo(() => ([
    { title: 'Summary Card', element: <WidgetStates.SkeletonCard /> },
    { title: 'Chart Area', element: <WidgetStates.SkeletonChart /> },
    { title: 'Event List', element: <WidgetStates.SkeletonList /> },
  ]), []);

  const sampleMetrics = useMemo(() => ([
    { label: 'Throughput', value: '8.4 Gbps', delta: '+4.1%', icon: <Activity className="w-4 h-4" />, tone: 'text-emerald-400', bg: 'bg-[rgba(16,185,129,0.1)]' },
    { label: 'Auth Success', value: '99.2%', delta: '+0.3%', icon: <ShieldCheck className="w-4 h-4" />, tone: 'text-sky-300', bg: 'bg-[rgba(14,165,233,0.1)]' },
    { label: 'AP Online', value: '142', delta: '-2', icon: <Wifi className="w-4 h-4" />, tone: 'text-amber-300', bg: 'bg-amber-500/10' },
    { label: 'Latency', value: '21 ms', delta: '-1.8 ms', icon: <Gauge className="w-4 h-4" />, tone: 'text-purple-300', bg: 'bg-purple-500/10' },
  ]), []);

  const tabs: { id: ShowcaseTab; label: string }[] = [
    { id: 'loading', label: 'Loading States' },
    { id: 'error', label: 'Error States' },
    { id: 'empty', label: 'Empty States' },
    { id: 'skeleton', label: 'Skeletons' },
    { id: 'data', label: 'Data Examples' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Widget Showcase</h1>
        <p className="text-sm text-muted-foreground">Complete gallery of standardized widget states and sample data layouts.</p>
      </div>

      <div className="border-b border-[rgba(255,255,255,0.1)] flex gap-2 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={activeTab === tab.id ? 'px-4 py-2 border-b-2 border-primary text-primary' : 'px-4 py-2 text-muted-foreground hover:text-foreground'}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'loading' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {loadingVariants.map((item) => (
            <Card key={item.title} className="h-64 p-4">
              <div className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">{item.title}</div>
              {item.element}
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'error' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {errorVariants.map((item) => (
            <Card key={item.title} className="h-64 p-4">
              <div className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">{item.title}</div>
              {item.element}
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'empty' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {emptyVariants.map((item) => (
            <Card key={item.title} className="h-64 p-4">
              <div className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">{item.title}</div>
              {item.element}
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'skeleton' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {skeletonVariants.map((item) => (
            <Card key={item.title} className="h-64 p-4">
              <div className="text-xs font-semibold mb-2 text-muted-foreground uppercase tracking-wide">{item.title}</div>
              {item.element}
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'data' && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs uppercase text-muted-foreground tracking-wide">Live Dashboard Snapshot</p>
                <h3 className="text-lg font-semibold">Network Health Overview</h3>
              </div>
              <div className="flex items-center gap-2 text-emerald-400 text-xs">
                <TrendingUp className="w-4 h-4" />
                Healthy
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {sampleMetrics.map((metric) => (
                <div key={metric.label} className="p-3 rounded-xl border border-[rgba(255,255,255,0.05)] bg-[rgba(255,255,255,0.05)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-muted-foreground uppercase tracking-wide">{metric.label}</span>
                    <span className={`text-[11px] px-2 py-1 rounded-full ${metric.bg} ${metric.tone}`}>{metric.delta}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="text-xl font-semibold">{metric.value}</div>
                    <div className="w-8 h-8 rounded-full bg-[rgba(0,0,0,0.3)] flex items-center justify-center">
                      {metric.icon}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[rgba(255,255,255,0.05)] bg-gradient-to-br from-[rgba(16,185,129,0.1)] via-transparent to-transparent">
                <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Traffic Trend
                </div>
                <p className="text-xs text-muted-foreground mb-3">Smoothed mini graph placeholder</p>
                <div className="h-28 rounded-lg bg-[radial-gradient(circle_at_20%_20%,rgba(16,185,129,0.3),transparent),linear-gradient(90deg,rgba(16,185,129,0.2),rgba(59,130,246,0.2))]" />
              </div>
              <div className="p-4 rounded-xl border border-[rgba(255,255,255,0.05)] bg-gradient-to-br from-[rgba(14,165,233,0.1)] via-transparent to-transparent">
                <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  Recent Alerts
                </div>
                <p className="text-xs text-muted-foreground mb-3">Static sample list to validate spacing</p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center justify-between"><span className="text-amber-200">CPU spike on radius-core-2</span><span className="text-xs text-muted-foreground">2m ago</span></li>
                  <li className="flex items-center justify-between"><span className="text-emerald-200">Recovered: redis-ha failover</span><span className="text-xs text-muted-foreground">10m ago</span></li>
                  <li className="flex items-center justify-between"><span className="text-rose-200">SSL error on upstream proxy</span><span className="text-xs text-muted-foreground">23m ago</span></li>
                </ul>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
