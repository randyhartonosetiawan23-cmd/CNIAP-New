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
      // [2026-05-16] engineer@sistem.id
      // CHANGE  : Explicitly pass { renderer: 'canvas' } to ECharts init.
      // REASON  : Optimize rendering by forcing GPU-accelerated canvas rendering natively across all base charts.
      // IMPACT  : Global ECharts client instances
      // REF     : none
      chartInstance.current = echarts.init(chartRef.current, theme, {
        renderer: 'canvas',
      }) as EChartsType;
      onChartReady?.(chartInstance.current);
    }

    // Update option
    if (chartInstance.current) {
      chartInstance.current.setOption(option, { notMerge: true });

      // Handle loading state
      if (loading) {
        chartInstance.current.showLoading('default', {
          text: 'ANALYZING...',
          color: '#e4e4e7',
          textColor: '#a1a1aa',
          maskColor: 'rgba(9, 9, 11, 0.8)',
          fontSize: 12,
          fontWeight: 600,
          spinnerRadius: 10,
          lineWidth: 2,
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
  data: (number | null)[];
  smooth?: boolean;
  areaStyle?: boolean;
  color?: string;
}

interface LineChartProps {
  data: LineChartData[];
  xAxis: string[];
  type?: 'line' | 'bar';
  title?: string;
  subtitle?: string;
  height?: number | string;
  showLegend?: boolean;
  showGrid?: boolean;
  showDataZoom?: boolean;
  valueFormatter?: (val: number) => string;
  className?: string;
}

export const LineChart = memo(function LineChart({
  data,
  xAxis,
  type = 'line',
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
            color: '#fafafa',
            fontSize: 14,
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            letterSpacing: 0.5,
          },
          subtextStyle: {
            color: '#a1a1aa',
            fontSize: 12,
            fontFamily: 'Inter, sans-serif',
          },
        }
        : undefined,
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#09090b',
        borderColor: '#27272a',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: {
          color: '#fafafa',
          fontFamily: 'Inter, sans-serif',
          fontSize: 12,
          fontWeight: 500,
        },
        valueFormatter: valueFormatter ? (val) => valueFormatter(Number(val)) : undefined,
        axisPointer: {
          type: type === 'bar' ? 'shadow' : 'line',
          lineStyle: {
            color: '#3f3f46',
            type: 'dashed',
          },
        },
      },
      legend: showLegend
        ? {
          data: data.map((d) => d.name),
          top: title ? 40 : 5,
          textStyle: {
            color: '#d4d4d8',
            fontFamily: 'Inter, sans-serif',
            fontSize: 12,
            fontWeight: 600,
          },
          itemWidth: 12,
          itemHeight: 4,
          icon: 'rect',
        }
        : undefined,
      grid: {
        left: 15,
        right: 25,
        bottom: showDataZoom ? 65 : 45,
        top: showLegend ? (title ? 95 : 65) : (title ? 75 : 35),
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: xAxis,
        axisLine: {
          lineStyle: {
            color: '#27272a',
          },
        },
        axisLabel: {
          show: true,
          color: '#d4d4d8',
          fontFamily: 'Inter, sans-serif',
          fontSize: 11,
          margin: 12,
          hideOverlap: true,
        },
        splitLine: showGrid
          ? {
            show: true,
            lineStyle: {
              color: '#27272a',
              type: 'dashed',
            },
          }
          : undefined,
      },
      yAxis: {
        type: 'value',
        axisLine: {
          show: false,
        },
        axisTick: {
          show: false,
        },
        axisLabel: {
          color: '#d4d4d8',
          fontFamily: 'Inter, sans-serif',
          fontSize: 11,
          margin: 12,
          formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
        },
        splitLine: showGrid
          ? {
            show: true,
            lineStyle: {
              color: '#27272a',
              type: 'dashed',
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
            backgroundColor: 'rgba(9, 9, 11, 0.5)',
            borderColor: '#27272a',
            fillerColor: 'rgba(63, 63, 70, 0.3)',
            handleStyle: {
              color: '#a1a1aa',
            },
            textStyle: {
              color: '#a1a1aa',
              fontFamily: 'Inter, sans-serif',
            },
            bottom: 5,
            height: 24,
          },
        ]
        : undefined,
      series: data.map((series, index) => ({
        name: series.name,
        type: type,
        data: series.data,
        symbol: 'circle',
        symbolSize: type === 'bar' ? 0 : 4,
        showSymbol: type === 'line',
        smooth: type === 'line' ? 0.4 : false,
        lineStyle: {
          width: 2.5,
          color: series.color || WidgetTheme.colors.charts.categorical[index],
        },
        itemStyle: {
          color: series.color || WidgetTheme.colors.charts.categorical[index],
          borderRadius: type === 'bar' ? [2, 2, 0, 0] : 0,
          borderWidth: type === 'bar' ? 0 : 2,
          borderColor: '#09090b',
        },
        areaStyle: type === 'line' ? {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            {
              offset: 0,
              color: series.color ? `${series.color}33` : `${WidgetTheme.colors.charts.categorical[index]}33`
            },
            {
              offset: 1,
              color: 'transparent'
            },
          ]),
        } : undefined,
        emphasis: {
          focus: 'series',
          lineStyle: {
            width: 3,
          },
        },
      })),
    }),
    [data, xAxis, title, subtitle, showLegend, showGrid, showDataZoom, valueFormatter, type]
  );

  return <BaseChart option={option} height={height} className={className} />;
});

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
            color: '#fafafa',
            fontSize: 14,
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            letterSpacing: 0.5,
          },
          subtextStyle: {
            color: '#a1a1aa',
            fontSize: 12,
            fontFamily: 'Inter, sans-serif',
          },
        }
        : undefined,
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#09090b',
        borderColor: '#27272a',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: {
          color: '#fafafa',
          fontFamily: 'Inter, sans-serif',
          fontSize: 12,
          fontWeight: 500,
        },
        valueFormatter: valueFormatter ? (val) => valueFormatter(Number(val)) : undefined,
        axisPointer: {
          type: 'shadow',
          shadowStyle: {
            color: 'rgba(39, 39, 42, 0.2)',
          },
        },
      },
      legend: showLegend
        ? {
          data: data.map((d) => d.name),
          top: title ? 40 : 5,
          textStyle: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 12,
            fontWeight: 500,
          },
          itemWidth: 12,
          itemHeight: 12,
          icon: 'rect',
        }
        : undefined,
      grid: {
        left: 10,
        right: 15,
        bottom: 35,
        top: showLegend ? (title ? 80 : 50) : (title ? 60 : 25),
        containLabel: true,
      },
      xAxis: horizontal
        ? {
          type: 'value',
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 11,
            margin: 12,
            formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
          },
          splitLine: showGrid
            ? {
              show: true,
              lineStyle: {
                color: '#27272a',
                type: 'dashed',
              },
            }
            : undefined,
        }
        : {
          type: 'category',
          data: xAxis,
          axisLine: {
            lineStyle: { color: '#27272a' },
          },
          axisTick: { show: false },
          axisLabel: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 11,
            margin: 12,
            rotate: xAxis.length > 8 ? 45 : 0,
            hideOverlap: true,
          },
          splitLine: { show: false },
        },
      yAxis: horizontal
        ? {
          type: 'category',
          data: xAxis,
          axisLine: {
            lineStyle: { color: '#27272a' },
          },
          axisTick: { show: false },
          axisLabel: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 11,
            margin: 12,
          },
        }
        : {
          type: 'value',
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 11,
            margin: 12,
            formatter: valueFormatter ? (value: number | string) => valueFormatter(Number(value)) : undefined,
          },
          splitLine: showGrid
            ? {
              show: true,
              lineStyle: {
                color: '#27272a',
                type: 'dashed',
              },
            }
            : undefined,
        },
      series: data.map((series, index) => ({
        name: series.name,
        type: 'bar',
        data: series.data,
        stack: series.stack,
        barMaxWidth: 32,
        itemStyle: {
          color: series.color || WidgetTheme.colors.charts.categorical[index],
          borderRadius: horizontal ? [0, 2, 2, 0] : [2, 2, 0, 0],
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
            color: '#fafafa',
            fontSize: 14,
            fontWeight: 600,
            fontFamily: 'Inter, sans-serif',
            letterSpacing: 0.5,
          },
          subtextStyle: {
            color: '#a1a1aa',
            fontSize: 12,
            fontFamily: 'Inter, sans-serif',
          },
        }
        : undefined,
      tooltip: {
        trigger: 'item',
        backgroundColor: '#09090b',
        borderColor: '#27272a',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: {
          color: '#fafafa',
          fontFamily: 'Inter, sans-serif',
          fontSize: 12,
          fontWeight: 500,
        },
        formatter: '{a} <br/>{b}: {c} ({d}%)',
      },
      legend: showLegend
        ? {
          orient: 'vertical',
          right: 10,
          top: 'center',
          textStyle: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 12,
            fontWeight: 500,
          },
          itemWidth: 12,
          itemHeight: 12,
          icon: 'rect',
        }
        : undefined,
      series: [
        {
          name: title || 'Data',
          type: 'pie',
          radius: donut ? ['45%', '70%'] : '70%',
          center: showLegend ? ['40%', '50%'] : ['50%', '50%'],
          itemStyle: {
            borderColor: '#09090b',
            borderWidth: 2,
          },
          data: data.map((item, index) => ({
            value: item.value,
            name: item.name,
            itemStyle: {
              color: item.color || WidgetTheme.colors.charts.categorical[index],
            },
          })),
          emphasis: {
            itemStyle: {
              shadowBlur: 0,
              borderColor: '#fafafa',
              borderWidth: 2,
            },
          },
          label: {
            color: '#a1a1aa',
            fontFamily: 'Inter, sans-serif',
            fontSize: 11,
            formatter: '{b}\n{d}%',
            lineHeight: 16,
          },
          labelLine: {
            lineStyle: {
              color: '#3f3f46',
            },
            smooth: false,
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
              distance: -40,
              color: '#a1a1aa',
              fontFamily: 'Inter, sans-serif',
              fontSize: 10,
            },
            anchor: {
              show: false,
            },
            title: {
              show: !!title,
              offsetCenter: [0, '65%'],
              fontSize: 12,
              fontFamily: 'Inter, sans-serif',
              fontWeight: 500,
              color: '#a1a1aa',
            },
            detail: {
              valueAnimation: true,
              width: '60%',
              lineHeight: 40,
              borderRadius: 4,
              offsetCenter: [0, '-10%'],
              fontSize: 28,
              fontFamily: 'Inter, sans-serif',
              fontWeight: 700,
              formatter: '{value}',
              color: '#fafafa',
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
