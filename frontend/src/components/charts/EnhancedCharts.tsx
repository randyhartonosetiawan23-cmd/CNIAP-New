import dynamic from 'next/dynamic';

// Export types from the client implementation
export type {
    LineChartData,
    BarChartData,
    PieChartData,
} from './EnhancedChartsClient';

// Dynamically import chart components with SSR disabled to optimize bundle size
export const LineChart = dynamic(() => import('./EnhancedChartsClient').then(m => m.Charts.Line), { ssr: false });
export const BarChart = dynamic(() => import('./EnhancedChartsClient').then(m => m.Charts.Bar), { ssr: false });
export const PieChart = dynamic(() => import('./EnhancedChartsClient').then(m => m.Charts.Pie), { ssr: false });
export const GaugeChart = dynamic(() => import('./EnhancedChartsClient').then(m => m.Charts.Gauge), { ssr: false });
export const BaseChart = dynamic(() => import('./EnhancedChartsClient').then(m => m.Charts.Base), { ssr: false });

export const Charts = {
    Line: LineChart,
    Bar: BarChart,
    Pie: PieChart,
    Gauge: GaugeChart,
    Base: BaseChart,
};
