/**
 * Advanced Heatmap Chart Component - CNIAP v2
 * 
 * Professional heatmap visualization for time-series and matrix data
 */

import React, { useMemo } from 'react';
import type { EChartsOption } from 'echarts';
import { BaseChart } from './EnhancedCharts';
import { WidgetTheme } from '@/styles/widget-themes';

export interface HeatmapData {
  x: string | number;
  y: string | number;
  value: number;
}

interface HeatmapChartProps {
  data: HeatmapData[];
  xAxis: (string | number)[];
  yAxis: (string | number)[];
  title?: string;
  subtitle?: string;
  height?: number;
  colorScheme?: 'blue' | 'green' | 'red' | 'purple' | 'custom';
  customColors?: string[];
  min?: number;
  max?: number;
  showLabel?: boolean;
  className?: string;
}

export function HeatmapChart({
  data,
  xAxis,
  yAxis,
  title,
  subtitle,
  height = 400,
  colorScheme = 'blue',
  customColors,
  min,
  max,
  showLabel = false,
  className,
}: HeatmapChartProps) {
  const colorPalette = useMemo(() => {
    if (customColors) return customColors;

    switch (colorScheme) {
      case 'blue':
        return ['#1e3a8a', '#1e40af', '#2563eb', '#3b82f6', '#60a5fa', '#93c5fd', '#dbeafe'];
      case 'green':
        return ['#065f46', '#047857', '#059669', '#10b981', '#34d399', '#6ee7b7', '#d1fae5'];
      case 'red':
        return ['#7f1d1d', '#991b1b', '#b91c1c', '#dc2626', '#ef4444', '#f87171', '#fca5a5'];
      case 'purple':
        return ['#581c87', '#6b21a8', '#7c3aed', '#8b5cf6', '#a78bfa', '#c4b5fd', '#ddd6fe'];
      default:
        return WidgetTheme.colors.charts.heatmap;
    }
  }, [customColors, colorScheme]);

  // Convert data to ECharts format [[x_index, y_index, value], ...]
  const formattedData = useMemo(() => {
    return data.map((item) => {
      const xIndex = xAxis.indexOf(item.x);
      const yIndex = yAxis.indexOf(item.y);
      return [xIndex, yIndex, item.value || 0];
    });
  }, [data, xAxis, yAxis]);

  // Calculate min/max if not provided
  const [dataMin, dataMax] = useMemo(() => {
    if (data.length === 0) return [0, 0];
    const values = data.map((d) => d.value);
    const computedMin = Math.min(...values);
    const computedMax = Math.max(...values);
    return [min ?? computedMin, max ?? computedMax];
  }, [data, min, max]);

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
        position: 'top',
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        textStyle: {
          color: '#e2e8f0',
        },
        formatter: (params: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => {
          const [xIdx, yIdx, value] = params.data as [number, number, number];
          return `${xAxis[xIdx]} - ${yAxis[yIdx]}<br/>Value: <strong>${value.toFixed(2)}</strong>`;
        },
      },
      grid: {
        left: '15%',
        right: '10%',
        bottom: '15%',
        top: title ? 60 : 30,
        containLabel: false,
      },
      xAxis: {
        type: 'category',
        data: xAxis,
        splitArea: {
          show: true,
          areaStyle: {
            color: ['rgba(255, 255, 255, 0.01)', 'rgba(255, 255, 255, 0.03)'],
          },
        },
        axisLine: {
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.2)',
          },
        },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 11,
          rotate: xAxis.length > 12 ? 45 : 0,
        },
      },
      yAxis: {
        type: 'category',
        data: yAxis,
        splitArea: {
          show: true,
          areaStyle: {
            color: ['rgba(255, 255, 255, 0.01)', 'rgba(255, 255, 255, 0.03)'],
          },
        },
        axisLine: {
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.2)',
          },
        },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 11,
        },
      },
      visualMap: {
        min: dataMin,
        max: dataMax,
        calculable: true,
        orient: 'vertical',
        right: 10,
        top: 'center',
        textStyle: {
          color: '#94a3b8',
        },
        inRange: {
          color: colorPalette,
        },
      },
      series: [
        {
          name: title || 'Heatmap',
          type: 'heatmap',
          data: formattedData,
          label: {
            show: showLabel,
            color: '#e2e8f0',
            fontSize: 10,
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 10,
              shadowColor: 'rgba(0, 0, 0, 0.5)',
            },
          },
        },
      ],
    }),
    [
      xAxis,
      yAxis,
      title,
      subtitle,
      showLabel,
      formattedData,
      dataMin,
      dataMax,
      colorPalette,
    ]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

// === TIME-SERIES HEATMAP (Calendar Heatmap) ===

interface CalendarHeatmapProps {
  data: Array<[string, number]>; // [date, value]
  year: number;
  title?: string;
  height?: number;
  colorScheme?: 'blue' | 'green' | 'red' | 'purple';
  className?: string;
}

export function CalendarHeatmap({
  data,
  year,
  title,
  height = 200,
  colorScheme = 'blue',
  className,
}: CalendarHeatmapProps) {
  const colorPalette = useMemo(() => {
    switch (colorScheme) {
      case 'green':
        return ['#edf2f7', '#d1fae5', '#6ee7b7', '#10b981', '#047857'];
      case 'red':
        return ['#edf2f7', '#fecaca', '#f87171', '#dc2626', '#991b1b'];
      case 'purple':
        return ['#edf2f7', '#ddd6fe', '#a78bfa', '#7c3aed', '#5b21b6'];
      default:
        return ['#edf2f7', '#dbeafe', '#93c5fd', '#3b82f6', '#1e40af'];
    }
  }, [colorScheme]);

  const option: EChartsOption = useMemo(
    () => ({
      title: title
        ? {
          text: title,
          left: 'center',
          top: 10,
          textStyle: {
            color: '#e2e8f0',
            fontSize: 16,
            fontWeight: 600,
          },
        }
        : undefined,
      tooltip: {
        position: 'top',
        backgroundColor: 'rgba(15, 23, 42, 0.95)',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
        textStyle: {
          color: '#e2e8f0',
        },
        formatter: (params: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) => {
          const [date, value] = params.data as [string, number];
          return `${date}<br/>Value: <strong>${value}</strong>`;
        },
      },
      visualMap: {
        min: 0,
        max: Math.max(...data.map((d) => d[1])),
        type: 'piecewise',
        orient: 'horizontal',
        left: 'center',
        bottom: 10,
        textStyle: {
          color: '#94a3b8',
        },
        inRange: {
          color: colorPalette,
        },
      },
      calendar: {
        top: title ? 60 : 30,
        left: 30,
        right: 30,
        cellSize: ['auto', 13],
        range: year.toString(),
        itemStyle: {
          borderWidth: 0.5,
          borderColor: 'rgba(148, 163, 184, 0.2)',
        },
        yearLabel: {
          show: true,
          color: '#94a3b8',
        },
        monthLabel: {
          color: '#94a3b8',
        },
        dayLabel: {
          color: '#94a3b8',
        },
        splitLine: {
          show: true,
          lineStyle: {
            color: 'rgba(148, 163, 184, 0.1)',
            width: 1,
          },
        },
      },
      series: [
        {
          type: 'heatmap',
          coordinateSystem: 'calendar',
          data: data,
        },
      ],
    }),
    [data, year, title, colorPalette]
  );

  return <BaseChart option={option} height={height} className={className} />;
}

export const Heatmaps = {
  Matrix: HeatmapChart,
  Calendar: CalendarHeatmap,
};
