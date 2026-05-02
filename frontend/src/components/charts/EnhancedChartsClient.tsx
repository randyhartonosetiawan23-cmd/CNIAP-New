/**
 * Advanced Chart Library - CNIAP v2
 * 
 * Reusable, production-ready chart components built on ECharts
 * with responsive design, themes, and enterprise features
 * Optimized with React.memo for performance
 */

import React, { useRef, useEffect, useMemo, memo } from 'react';
import * as echarts from 'echarts/core';
import {
  LineChart as EchartsLineChart,
  BarChart as EchartsBarChart,
  PieChart as EchartsPieChart,
  GaugeChart as EchartsGaugeChart
} from 'echarts/charts';
import {
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';
import type { EChartsType } from 'echarts/core';

// Register echarts components
echarts.use([
  TitleComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  EchartsLineChart,
  EchartsBarChart,
  EchartsPieChart,
  EchartsGaugeChart,
  CanvasRenderer
]);
import { WidgetTheme } from '@/styles/widget-themes';
import { cn } from '@/lib/utils';

// === BASE CHART COMPONENT ===

interface BaseChartProps {
  option: EChartsOption;
  className?: string;
  theme?: 'dark' | 'light';
  loading?: boolean;
  onChartReady?: (chart: EChartsType) => void;
  height?: string | number;
}

export const BaseChart = memo(function BaseChart({
  option,
  className,
  theme = 'dark',
  loading = false,
  onChartReady,
  height = '100%',
}: BaseChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<EChartsType | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;

    // Initialize chart
    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, theme) as EChartsType;
      onChartReady?.(chartInstance.current);
    }

    // Update option
    if (chartInstance.current) {
      chartInstance.current.setOption(option, { notMerge: true });

      // Handle loading state
      if (loading) {
        chartInstance.current.showLoading('default', {
          text: 'Loading...',
          color: WidgetTheme.colors.brand.primary[500],
          textColor: '#94a3b8',
          maskColor: 'rgba(0, 0, 0, 0.3)',
        });
      } else {
        chartInstance.current.hideLoading();
      }
    }

    // Handle resize
    const handleResize = () => {
      chartInstance.current?.resize();
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [option, loading, theme, onChartReady]);

  useEffect(() => {
    return () => {
      chartInstance.current?.dispose();
      chartInstance.current = null;
    };
  }, []);

  return (
    <div
      ref={chartRef}
      className={cn('w-full', className)}
      style={{ height: typeof height === 'number' ? `${height}px` : height }}
    />
  );
});

// === LINE / AREA CHART ===

export interface LineChartData {
  name: string;
  data: number[];
  smooth?: boolean;
  areaStyle?: boolean;
  color?: string;
}

interface LineChartProps {
  data: LineChartData[];
  xAxis: string[];
  title?: string;
  subtitle?: string;
  height?: number;
  showLegend?: boolean;
  showGrid?: boolean;
  showDataZoom?: boolean;
  valueFormatter?: (val: number) => string;
  className?: string;
}

export function LineChart({
  data,
  xAxis,
  title,
  subtitle,
  height = 300,
  showLegend = true,
  showGrid = true,
  showDataZoom = false,
  valueFormatter,
  className,
}: LineChartProps) {
  const option: EChartsOption = useMemo(
    () => ({
      title: title
        ? {
          text: title,
          subtext: subtitle,
          left: 'center',
          textStyle: {
            color: '#e2e8f0',
            fontSize: 16,
            fontWeight: 600,
          },
          subtextStyle: {
            color: '#94a3b8',
            fontSize: 12,
          },
        }
        : undefined,
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        textStyle: {
          color: '#e2e8f0',
        },
        valueFormatter: valueFormatter ? (val) => valueFormatter(Number(val)) : undefined,
        axisPointer: {
          type: 'cross',
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.3)',
          },
        },
      },
      legend: showLegend
        ? {
          data: data.map((d) => d.name),
          top: title ? 40 : 10,
          textStyle: {
            color: '#94a3b8',
          },
        }
        : undefined,
      grid: {
        left: '3%',
        right: '4%',
        bottom: showDataZoom ? '15%' : '3%',
        top: showLegend ? (title ? 70 : 40) : title ? 50 : 20,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: xAxis,
        axisLine: {
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.2)',
          },
        },
        axisLabel: {
          color: '#94a3b8',
        },
        splitLine: showGrid
          ? {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.1)',
            },
          }
          : undefined,
      },
      yAxis: {
        type: 'value',
        axisLine: {
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.2)',
          },
        },
        axisLabel: {
          color: '#94a3b8',
          formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
        },
        splitLine: showGrid
          ? {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.1)',
            },
          }
          : undefined,
      },
      dataZoom: showDataZoom
        ? [
          {
            type: 'inside',
            start: 0,
            end: 100,
          },
          {
            start: 0,
            end: 100,
            backgroundColor: 'rgba(15, 23, 42, 0.5)',
            borderColor: 'rgba(148, 163, 184, 0.2)',
            fillerColor: 'rgba(59, 130, 246, 0.2)',
            handleStyle: {
              color: '#3b82f6',
            },
            textStyle: {
              color: '#94a3b8',
            },
          },
        ]
        : undefined,
      series: data.map((series, index) => ({
        name: series.name,
        type: 'line',
        smooth: series.smooth ?? true,
        data: series.data,
        lineStyle: {
          width: 2,
          color: series.color || WidgetTheme.colors.charts.categorical[index],
        },
        itemStyle: {
          color: series.color || WidgetTheme.colors.charts.categorical[index],
        },
        areaStyle: series.areaStyle
          ? {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              {
                offset: 0,
                color: series.color
                  ? `${series.color}40`
                  : `${WidgetTheme.colors.charts.categorical[index]}40`,
              },
              {
                offset: 1,
                color: series.color
                  ? `${series.color}10`
                  : `${WidgetTheme.colors.charts.categorical[index]}10`,
              },
            ]),
          }
          : undefined,
        emphasis: {
          focus: 'series',
        },
      })),
    }),
    [data, xAxis, title, subtitle, showLegend, showGrid, showDataZoom, valueFormatter]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

// === BAR / COLUMN CHART ===

export interface BarChartData {
  name: string;
  data: number[];
  color?: string;
  stack?: string;
}

interface BarChartProps {
  data: BarChartData[];
  xAxis: string[];
  title?: string;
  subtitle?: string;
  height?: number;
  horizontal?: boolean;
  showLegend?: boolean;
  showGrid?: boolean;
  valueFormatter?: (val: number) => string;
  className?: string;
}

export function BarChart({
  data,
  xAxis,
  title,
  subtitle,
  height = 300,
  horizontal = false,
  showLegend = true,
  showGrid = true,
  valueFormatter,
  className,
}: BarChartProps) {
  const option: EChartsOption = useMemo(
    () => ({
      title: title
        ? {
          text: title,
          subtext: subtitle,
          left: 'center',
          textStyle: {
            color: '#e2e8f0',
            fontSize: 16,
            fontWeight: 600,
          },
          subtextStyle: {
            color: '#94a3b8',
            fontSize: 12,
          },
        }
        : undefined,
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        textStyle: {
          color: '#e2e8f0',
        },
        valueFormatter: valueFormatter ? (val) => valueFormatter(Number(val)) : undefined,
        axisPointer: {
          type: 'shadow',
        },
      },
      legend: showLegend
        ? {
          data: data.map((d) => d.name),
          top: title ? 40 : 10,
          textStyle: {
            color: '#94a3b8',
          },
        }
        : undefined,
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        top: showLegend ? (title ? 70 : 40) : title ? 50 : 20,
        containLabel: true,
      },
      xAxis: horizontal
        ? {
          type: 'value',
          axisLine: {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.2)',
            },
          },
          axisLabel: {
            color: '#94a3b8',
            formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
          },
          splitLine: showGrid
            ? {
              lineStyle: {
                color: 'rgba(148, 163, 184, 0.1)',
              },
            }
            : undefined,
        }
        : {
          type: 'category',
          data: xAxis,
          axisLine: {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.2)',
            },
          },
          axisLabel: {
            color: '#94a3b8',
            rotate: xAxis.length > 8 ? 45 : 0,
          },
        },
      yAxis: horizontal
        ? {
          type: 'category',
          data: xAxis,
          axisLine: {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.2)',
            },
          },
          axisLabel: {
            color: '#94a3b8',
          },
        }
        : {
          type: 'value',
          axisLine: {
            lineStyle: {
              color: 'rgba(148, 163, 184, 0.2)',
            },
          },
          axisLabel: {
            color: '#94a3b8',
            formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
          },
          splitLine: showGrid
            ? {
              lineStyle: {
                color: 'rgba(148, 163, 184, 0.1)',
              },
            }
            : undefined,
        },
      series: data.map((series, index) => ({
        name: series.name,
        type: 'bar',
        data: series.data,
        stack: series.stack,
        itemStyle: {
          color: series.color || WidgetTheme.colors.charts.categorical[index],
          borderRadius: [4, 4, 0, 0],
        },
        emphasis: {
          focus: 'series',
        },
      })),
    }),
    [data, xAxis, title, subtitle, horizontal, showLegend, showGrid, valueFormatter]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

// === PIE / DONUT CHART ===

export interface PieChartData {
  name: string;
  value: number;
  color?: string;
}

interface PieChartProps {
  data: PieChartData[];
  title?: string;
  subtitle?: string;
  height?: number;
  donut?: boolean;
  showLegend?: boolean;
  className?: string;
}

export function PieChart({
  data,
  title,
  subtitle,
  height = 300,
  donut = false,
  showLegend = true,
  className,
}: PieChartProps) {
  const option: EChartsOption = useMemo(
    () => ({
      title: title
        ? {
          text: title,
          subtext: subtitle,
          left: 'center',
          top: 10,
          textStyle: {
            color: '#e2e8f0',
            fontSize: 16,
            fontWeight: 600,
          },
          subtextStyle: {
            color: '#94a3b8',
            fontSize: 12,
          },
        }
        : undefined,
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        textStyle: {
          color: '#e2e8f0',
        },
        formatter: '{a} <br/>{b}: {c} ({d}%)',
      },
      legend: showLegend
        ? {
          orient: 'vertical',
          right: 10,
          top: 'center',
          textStyle: {
            color: '#94a3b8',
          },
        }
        : undefined,
      series: [
        {
          name: title || 'Data',
          type: 'pie',
          radius: donut ? ['40%', '70%'] : '70%',
          center: ['40%', '50%'],
          data: data.map((item, index) => ({
            value: item.value,
            name: item.name,
            itemStyle: {
              color: item.color || WidgetTheme.colors.charts.categorical[index],
            },
          })),
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowOffsetX: 0,
              shadowColor: 'rgba(0, 0, 0, 0.5)',
            },
          },
          label: {
            color: '#94a3b8',
            formatter: '{b}: {d}%',
          },
        },
      ],
    }),
    [data, title, subtitle, donut, showLegend]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

// === GAUGE CHART ===

interface GaugeChartProps {
  value: number;
  max?: number;
  title?: string;
  height?: number;
  color?: string | echarts.graphic.LinearGradient;
  className?: string;
}

export function GaugeChart({
  value,
  max = 100,
  title,
  height = 250,
  color,
  className,
}: GaugeChartProps) {
  const option: EChartsOption = useMemo(
    () => {
      const gaugeColor: string | echarts.graphic.LinearGradient =
        color ??
        new echarts.graphic.LinearGradient(0, 0, 1, 0, [
          { offset: 0, color: WidgetTheme.colors.status.success.primary },
          { offset: 0.5, color: WidgetTheme.colors.status.warning.primary },
          { offset: 1, color: WidgetTheme.colors.status.error.primary },
        ]);

      return {
        series: [
          {
            type: 'gauge',
            startAngle: 200,
            endAngle: -20,
            min: 0,
            max,
            splitNumber: 10,
            itemStyle: {
              color: gaugeColor,
            },
            progress: {
              show: true,
              width: 18,
            },
            pointer: {
              show: false,
            },
            axisLine: {
              lineStyle: {
                width: 18,
                color: [[1, 'rgba(148, 163, 184, 0.1)']],
              },
            },
            axisTick: {
              distance: -30,
              splitNumber: 5,
              lineStyle: {
                width: 2,
                color: '#94a3b8',
              },
            },
            splitLine: {
              distance: -35,
              length: 8,
              lineStyle: {
                width: 3,
                color: '#94a3b8',
              },
            },
            axisLabel: {
              distance: -50,
              color: '#94a3b8',
              fontSize: 12,
            },
            anchor: {
              show: false,
            },
            title: {
              show: !!title,
              offsetCenter: [0, '70%'],
              fontSize: 14,
              color: '#94a3b8',
            },
            detail: {
              valueAnimation: true,
              width: '60%',
              lineHeight: 40,
              borderRadius: 8,
              offsetCenter: [0, '0%'],
              fontSize: 32,
              fontWeight: 'bolder',
              formatter: '{value}',
              color: '#e2e8f0',
            },
            data: [
              {
                value,
                name: title,
              },
            ],
          },
        ],
      };
    },
    [value, max, title, color]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

// Export all chart types
export const Charts = {
  Line: LineChart,
  Bar: BarChart,
  Pie: PieChart,
  Gauge: GaugeChart,
  Base: BaseChart,
};
