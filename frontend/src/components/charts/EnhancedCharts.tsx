import { lazy as dynamic } from 'react';

// Export types from the client implementation
export type {
    LineChartData,
    BarChartData,
    PieChartData,
} from './EnhancedChartsClient';

// Dynamically import chart components with SSR disabled to optimize bundle size
export const LineChart = dynamic(() => import('./EnhancedChartsClient').then(m => ({default: m.Charts.Line})));
export const BarChart = dynamic(() => import('./EnhancedChartsClient').then(m => ({default: m.Charts.Bar})));
export const PieChart = dynamic(() => import('./EnhancedChartsClient').then(m => ({default: m.Charts.Pie})));
export const GaugeChart = dynamic(() => import('./EnhancedChartsClient').then(m => ({default: m.Charts.Gauge})));
export const BaseChart = dynamic(() => import('./EnhancedChartsClient').then(m => ({default: m.Charts.Base})));

export const Charts = {
    Line: LineChart,
    Bar: BarChart,
    Pie: PieChart,
    Gauge: GaugeChart,
    Base: BaseChart,
};
