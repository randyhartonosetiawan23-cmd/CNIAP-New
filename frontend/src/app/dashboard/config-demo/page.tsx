/**
 * Widget Configuration Demo Page - CNIAP v2
 * 
 * Interactive demonstration of widget configuration capabilities
 */

'use client';

import React, { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Settings, Activity, BarChart3, Users } from 'lucide-react';
import { ConfigurableWidget } from '@/components/widgets/config/ConfigurableWidget';
import { LineChart, BarChart, PieChart } from '@/components/charts/EnhancedCharts';
import { EnhancedKPICard, type KPIMetric } from '@/components/widgets/enhanced/EnhancedKPICard';
import type { WidgetState } from '@/types/widget-base';

export default function ConfigDemoPage() {
  // Widget states
  const [chartState, setChartState] = useState<WidgetState>({
    status: 'idle',
    lastUpdated: new Date(),
  });

  const [kpiState, setKpiState] = useState<WidgetState>({
    status: 'idle',
    lastUpdated: new Date(),
  });

  // Sample data
  const [lineData, setLineData] = useState([
    {
      name: 'Bandwidth',
      data: [120, 132, 101, 134, 90, 230, 210, 180, 200, 220],
      smooth: true,
      areaStyle: true,
    },
  ]);

  const [barData] = useState([
    { name: 'Active', data: [320, 302, 301, 334, 390, 330, 320] },
    { name: 'Inactive', data: [120, 132, 101, 134, 90, 230, 210] },
  ]);

  const [pieData] = useState([
    { name: 'Faculty', value: 1048 },
    { name: 'Students', value: 735 },
    { name: 'Guests', value: 580 },
    { name: 'Staff', value: 484 },
  ]);

  const [kpiMetric, setKpiMetric] = useState<KPIMetric>({
    label: 'Active Sessions',
    value: 1247,
    previousValue: 1156,
    unit: 'users',
    icon: Users,
    color: 'blue',
    sparklineData: [1050, 1120, 1180, 1150, 1200, 1180, 1247],
  });

  // Simulate data refresh
  const handleRefreshLineChart = () => {
    setChartState({ status: 'loading', lastUpdated: new Date() });

    setTimeout(() => {
      setLineData([
        {
          name: 'Bandwidth',
          data: Array.from({ length: 10 }, () => Math.floor(Math.random() * 200) + 50),
          smooth: true,
          areaStyle: true,
        },
      ]);
      setChartState({ status: 'idle', lastUpdated: new Date() });
    }, 1000);
  };

  const handleRefreshKPI = () => {
    setKpiState({ status: 'loading', lastUpdated: new Date() });

    setTimeout(() => {
      const newValue = Math.floor(Math.random() * 500) + 1000;
      setKpiMetric({
        ...kpiMetric,
        value: newValue,
        previousValue: kpiMetric.value,
        sparklineData: [...(kpiMetric.sparklineData || []).slice(1), newValue],
      });
      setKpiState({ status: 'idle', lastUpdated: new Date() });
    }, 1000);
  };

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="Widget Configuration"
        subtitle="Interactive demo of configurable widgets with persistent settings"
        icon={Settings}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Configuration Demo' },
        ]}
      />

      {/* Info Card */}
      <Card className="p-6 bg-gradient-to-br from-[rgba(6,182,212,0.1)] to-[rgba(6,182,212,0.05)] border-[rgba(6,182,212,0.2)]">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-[rgba(6,182,212,0.2)]">
            <Settings className="w-6 h-6 text-primary" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-2">Configurable Widgets</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Each widget below has a configuration panel accessible via the settings icon (⚙️).
              Try configuring:
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Time ranges (5m to 30d)
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Auto-refresh intervals
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Data sources
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Chart types & colors
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Display options
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                Advanced parameters
              </li>
            </ul>
            <div className="mt-4 p-3 rounded-lg bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)]">
              <p className="text-xs text-muted-foreground">
                💡 <strong>Settings are persisted</strong> in localStorage. Refresh the page to see your configurations restored!
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Configurable Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart Widget */}
        <ConfigurableWidget
          id="demo-line-chart"
          widgetId="demo-line-chart"
          widgetType="chart"
          title="Network Traffic"
          state={chartState}
          onRefresh={handleRefreshLineChart}
          defaultConfig={{
            timeRange: { label: 'Last 1 hour', value: '1h', duration: 3600 },
            refreshInterval: 30,
            dataSource: { id: 'internal', name: 'Internal Database', provider: 'internal', params: { id: 'internal', name: 'Internal Database' } },
            chartType: { id: 'line', name: 'Line Chart', icon: BarChart3 },
            colorScheme: 'blue',
            showLegend: true,
            showGrid: true,
            height: 300,
          }}
        >
          {(config) => (
            <div className="p-4">
              <LineChart
                data={lineData.map((series) => ({
                  ...series,
                  color: config.colorScheme ? `var(--color-${config.colorScheme})` : undefined,
                }))}
                xAxis={Array.from({ length: lineData[0].data.length }, (_, i) =>
                  `T${i}`
                )}
                height={config.height || 300}
                showLegend={config.showLegend}
                showGrid={config.showGrid}
              />
            </div>
          )}
        </ConfigurableWidget>

        {/* Bar Chart Widget */}
        <ConfigurableWidget
          id="demo-bar-chart"
          widgetId="demo-bar-chart"
          widgetType="chart"
          title="User Status"
          state={{ status: 'idle', lastUpdated: new Date() }}
          onRefresh={() => console.info('Refreshing bar chart...')}
          defaultConfig={{
            timeRange: { label: 'Last 24 hours', value: '24h', duration: 86400 },
            refreshInterval: 60,
            chartType: { id: 'bar', name: 'Bar Chart', icon: BarChart3 },
            colorScheme: 'green',
            showLegend: true,
            showGrid: true,
          }}
        >
          {(config) => (
            <div className="p-4">
              <BarChart
                data={barData}
                xAxis={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
                height={config.height || 300}
                showLegend={config.showLegend}
                showGrid={config.showGrid}
              />
            </div>
          )}
        </ConfigurableWidget>

        {/* Pie Chart Widget */}
        <ConfigurableWidget
          id="demo-pie-chart"
          widgetId="demo-pie-chart"
          widgetType="chart"
          title="User Distribution"
          state={{ status: 'idle', lastUpdated: new Date() }}
          onRefresh={() => console.info('Refreshing pie chart...')}
          defaultConfig={{
            chartType: { id: 'pie', name: 'Pie Chart', icon: BarChart3 },
            colorScheme: 'purple',
            showLegend: true,
          }}
        >
          {(config) => (
            <div className="p-4">
              <PieChart
                data={pieData}
                height={config.height || 300}
                donut
                showLegend={config.showLegend}
              />
            </div>
          )}
        </ConfigurableWidget>

        {/* KPI Widget */}
        <ConfigurableWidget
          id="demo-kpi-widget"
          widgetId="demo-kpi-widget"
          widgetType="kpi"
          title="Active Sessions KPI"
          state={kpiState}
          onRefresh={handleRefreshKPI}
          defaultConfig={{
            refreshInterval: 10,
            colorScheme: 'blue',
          }}
        >
          {(config) => (
            <div className="p-4">
              <EnhancedKPICard
                metric={{
                  ...kpiMetric,
                  color: (['blue', 'green', 'red', 'amber', 'purple', 'cyan'] as const).includes(
                    (config.colorScheme || 'blue') as Exclude<KPIMetric['color'], undefined>
                  )
                    ? ((config.colorScheme || 'blue') as KPIMetric['color'])
                    : 'blue',
                }}
                variant="detailed"
                showSparkline
                showTrend
              />
            </div>
          )}
        </ConfigurableWidget>
      </div>

      {/* Instructions Card */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          How to Use
        </h3>
        <div className="space-y-3 text-sm text-muted-foreground">
          <div className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[rgba(6,182,212,0.2)] text-primary flex items-center justify-center text-xs font-bold">
              1
            </span>
            <p>
              Click the <strong>⚙️ settings icon</strong> in any widget header to open the configuration panel
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[rgba(6,182,212,0.2)] text-primary flex items-center justify-center text-xs font-bold">
              2
            </span>
            <p>
              Use the <strong>tabs</strong> to navigate between Time & Refresh, Data Source, Display, and Advanced settings
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[rgba(6,182,212,0.2)] text-primary flex items-center justify-center text-xs font-bold">
              3
            </span>
            <p>
              Make your changes and click <strong>&quot;Save Changes&quot;</strong> to persist the configuration
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[rgba(6,182,212,0.2)] text-primary flex items-center justify-center text-xs font-bold">
              4
            </span>
            <p>
              Try setting an auto-refresh interval and watch the widget update automatically!
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[rgba(6,182,212,0.2)] text-primary flex items-center justify-center text-xs font-bold">
              5
            </span>
            <p>
              <strong>Refresh the page</strong> - your settings will be restored from localStorage
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
