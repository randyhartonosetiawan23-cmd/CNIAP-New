/**
 * Dashboard Showcase - CNIAP v2
 * 
 * Navigation hub and widget demonstrations
 */

'use client';

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'framer-motion';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import {
  Activity,
  Users,
  Server,
  Database,
  Zap,
  Globe,
  Gauge,
  Sparkles,
  LayoutDashboard,
  ArrowRight,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

// Enhanced components
import { EnhancedKPICard, KPIGrid, type KPIMetric } from '@/components/widgets/enhanced/EnhancedKPICard';
import { LineChart, BarChart, PieChart, GaugeChart } from '@/components/charts/EnhancedCharts';
import { HeatmapChart, CalendarHeatmap } from '@/components/charts/HeatmapChart';
import { WidgetSkeleton } from '@/components/widgets/base/WidgetSkeleton';
import { WidgetStates } from '@/components/widgets/states/WidgetStates';

export default function WidgetShowcasePage() {
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('kpi');
  const { showSuccess } = useToast();

  const getSeededValue = (seed: number, max = 100) => {
    const value = Math.abs(Math.sin(seed) * 1000) % max;
    return Math.round(value);
  };

  // Sample KPI metrics
  const sampleMetrics: KPIMetric[] = [
    {
      label: 'Active Sessions',
      value: 1247,
      previousValue: 1156,
      unit: 'users',
      icon: Users,
      color: 'blue',
      sparklineData: [1050, 1120, 1180, 1150, 1200, 1180, 1247],
    },
    {
      label: 'Network Bandwidth',
      value: 8.4,
      previousValue: 7.2,
      unit: 'Gbps',
      format: 'number',
      icon: Activity,
      color: 'green',
      status: 'success',
      sparklineData: [6.8, 7.1, 7.5, 7.2, 7.8, 8.1, 8.4],
      target: 10,
    },
    {
      label: 'Server Load',
      value: 68.5,
      previousValue: 72.1,
      unit: '%',
      format: 'percentage',
      icon: Server,
      color: 'amber',
      status: 'warning',
      sparklineData: [75, 72, 71, 69, 70, 69, 68.5],
    },
    {
      label: 'Database Queries',
      value: 45600,
      previousValue: 42300,
      icon: Database,
      color: 'purple',
      sparklineData: [40000, 41000, 42000, 43000, 44000, 44500, 45600],
    },
    {
      label: 'API Response Time',
      value: 45,
      previousValue: 52,
      unit: 'ms',
      icon: Zap,
      color: 'cyan',
      status: 'success',
      sparklineData: [55, 52, 50, 48, 47, 46, 45],
    },
    {
      label: 'Uptime',
      value: 99.98,
      previousValue: 99.95,
      unit: '%',
      format: 'percentage',
      icon: Globe,
      color: 'green',
      status: 'success',
      sparklineData: [99.90, 99.92, 99.95, 99.96, 99.97, 99.98, 99.98],
    },
  ];

  // Sample chart data
  const lineChartData = [
    {
      name: 'Upload',
      data: [120, 132, 101, 134, 90, 230, 210],
      smooth: true,
      areaStyle: true,
    },
    {
      name: 'Download',
      data: [220, 182, 191, 234, 290, 330, 310],
      smooth: true,
      areaStyle: true,
    },
  ];

  const barChartData = [
    {
      name: 'Active',
      data: [320, 302, 301, 334, 390, 330, 320],
      stack: 'total',
    },
    {
      name: 'Inactive',
      data: [120, 132, 101, 134, 90, 230, 210],
      stack: 'total',
    },
  ];

  const pieChartData = [
    { name: 'Faculty', value: 1048 },
    { name: 'Students', value: 735 },
    { name: 'Guests', value: 580 },
    { name: 'Staff', value: 484 },
    { name: 'External', value: 300 },
  ];

  const heatmapData = useMemo(
    () =>
      Array.from({ length: 24 }, (_, hour) =>
        Array.from({ length: 7 }, (_, day) => ({
          x: hour,
          y: day,
          value: getSeededValue(hour * 31 + day * 17),
        }))
      ).flat(),
    []
  );

  const calendarData = useMemo(() => {
    const data: Array<[string, number]> = [];
    const startDate = new Date(2026, 0, 1);
    for (let i = 0; i < 365; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      data.push([
        date.toISOString().split('T')[0],
        getSeededValue(i * 13 + date.getMonth() * 19),
      ]);
    }
    return data;
  }, []);

  return (
    <div className="space-y-6 pb-20">
      {/* Enhanced Dashboard CTA */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-blue-500/10 to-[rgba(6,182,212,0.1)] rounded-lg border border-blue-500/20 p-6"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              <h2 className="text-xl font-bold text-white">Enhanced Dashboard Available</h2>
            </div>
            <p className="text-slate-400">
              Complete integration with Command Palette (Cmd+K), Templates, Persistence & Mobile Support
            </p>
          </div>
          <Link to="/dashboard/showcase/enhanced">
            <Button className="gap-2 bg-blue-500 hover:bg-blue-600">
              <LayoutDashboard className="w-4 h-4" />
              Launch Enhanced
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </motion.div>

      <PageHeader
        title="Widget Showcase"
        subtitle="Interactive demonstration of enhanced dashboard components"
        icon={Sparkles}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Widget Showcase' },
        ]}
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 2000);
              }}
            >
              {loading ? 'Loading…' : 'Test Loading'}
            </Button>
          </div>
        }
      />

      <Tabs
        tabs={[
          { id: 'kpi', label: 'KPI Metrics' },
          { id: 'charts', label: 'Charts' },
          { id: 'heatmaps', label: 'Heatmaps' },
          { id: 'states', label: 'States' },
          { id: 'themes', label: 'Themes' },
        ]}
        defaultTab="kpi"
        onChange={setActiveTab}
      />

      <div className="space-y-6">
        {/* KPI METRICS */}
        <TabPanel value="kpi" activeTab={activeTab}>
          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Compact Variant</h3>
            <KPIGrid
              metrics={sampleMetrics}
              columns={3}
              variant="compact"
              showSparklines={false}
            />
          </Card>

          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Default Variant</h3>
            <KPIGrid
              metrics={sampleMetrics}
              columns={3}
              variant="default"
            />
          </Card>

          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Detailed Variant</h3>
            <KPIGrid
              metrics={sampleMetrics.slice(0, 3)}
              columns={3}
              variant="detailed"
            />
          </Card>
        </TabPanel>

        {/* CHARTS */}
        <TabPanel value="charts" activeTab={activeTab}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Line Chart with Area</h3>
              <LineChart
                data={lineChartData}
                xAxis={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
                title="Network Traffic"
                subtitle="Last 7 days"
                height={300}
                showDataZoom
              />
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Stacked Bar Chart</h3>
              <BarChart
                data={barChartData}
                xAxis={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
                title="User Status"
                subtitle="Active vs Inactive"
                height={300}
              />
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Donut Chart</h3>
              <PieChart
                data={pieChartData}
                title="User Distribution"
                subtitle="By Category"
                height={300}
                donut
              />
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Gauge Chart</h3>
              <div className="flex justify-center">
                <GaugeChart
                  value={68.5}
                  max={100}
                  title="CPU Usage"
                  height={300}
                />
              </div>
            </Card>
          </div>
        </TabPanel>

        {/* HEATMAPS */}
        <TabPanel value="heatmaps" activeTab={activeTab}>
          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Matrix Heatmap</h3>
            <HeatmapChart
              data={heatmapData}
              xAxis={Array.from({ length: 24 }, (_, i) => `${i}:00`)}
              yAxis={['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']}
              title="Network Activity"
              subtitle="Hourly distribution by day"
              height={400}
              colorScheme="blue"
            />
          </Card>

          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Calendar Heatmap</h3>
            <CalendarHeatmap
              data={calendarData}
              year={2026}
              title="Activity Calendar"
              height={200}
              colorScheme="green"
            />
          </Card>
        </TabPanel>

        {/* STATES */}
        <TabPanel value="states" activeTab={activeTab}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Loading States</h3>
              <div className="space-y-4">
                <div className="border border-[rgba(255,255,255,0.1)] rounded-lg overflow-hidden">
                  <WidgetSkeleton variant="kpi" />
                </div>
                <div className="border border-[rgba(255,255,255,0.1)] rounded-lg overflow-hidden">
                  <WidgetSkeleton variant="chart" />
                </div>
                <div className="border border-[rgba(255,255,255,0.1)] rounded-lg overflow-hidden">
                  <WidgetSkeleton variant="list" />
                </div>
              </div>
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold mb-4">Empty States</h3>
              <div className="space-y-4">
                <div className="border border-[rgba(255,255,255,0.1)] rounded-lg">
                  <WidgetStates.Empty
                    title="No data"
                    message="Waiting for data to arrive"
                    action={
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => showSuccess('Demo Refresh', 'Demonstrating widget refresh state...')}
                      >
                        Refresh Data
                      </Button>
                    }
                  />
                </div>
                <div className="border border-[rgba(255,255,255,0.1)] rounded-lg">
                  <WidgetStates.Error
                    title="Data error"
                    error="Failed to load data"
                    retry={() => showSuccess('Demo Retry', 'Demonstrating widget retry state...')}
                    help="Check connectivity or report if the issue persists."
                  />
                </div>
              </div>
            </Card>
          </div>
        </TabPanel>

        {/* THEMES */}
        <TabPanel value="themes" activeTab={activeTab}>
          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Color Variants</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {(['blue', 'green', 'red', 'amber', 'purple', 'cyan'] as const).map(
                (color) => (
                  <EnhancedKPICard
                    key={color}
                    metric={{
                      label: color.charAt(0).toUpperCase() + color.slice(1),
                      value: 1234,
                      icon: Gauge,
                      color,
                      sparklineData: [1000, 1050, 1100, 1150, 1200, 1220, 1234],
                    }}
                    variant="compact"
                  />
                )
              )}
            </div>
          </Card>

          <Card className="p-6">
            <h3 className="text-lg font-semibold mb-4">Status Indicators</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['success', 'warning', 'error'] as const).map((status) => (
                <EnhancedKPICard
                  key={status}
                  metric={{
                    label: status.charAt(0).toUpperCase() + status.slice(1),
                    value: 85,
                    unit: '%',
                    format: 'percentage',
                    icon: Activity,
                    status,
                    sparklineData: [75, 78, 80, 82, 83, 84, 85],
                  }}
                  variant="default"
                />
              ))}
            </div>
          </Card>
        </TabPanel>
      </div>
    </div>
  );
}
