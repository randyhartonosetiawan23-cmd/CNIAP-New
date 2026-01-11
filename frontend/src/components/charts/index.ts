/**
 * Charts Module - Campus NMS (CNIAP)
 *
 * Enterprise-grade visualizations powered by Apache ECharts.
 * Campus Network Intelligence & Automation Platform
 */

// Core Charts
export { TreeMapChart, generateDemoTopologyData } from './TreeMapChart';
export type { TreeMapNode } from './TreeMapChart';

export { SankeyChart, generateDemoSankeyData } from './SankeyChart';

export { GaugeChart } from './GaugeChart';

export { RadarChart, generateDemoRadarData } from './RadarChart';

// Extended Charts
export { SunburstChart, generateDemoSunburstData } from './SunburstChart';

export { BarRaceChart, generateDemoBarRaceData } from './BarRaceChart';

export { CalendarHeatmap, generateDemoCalendarData } from './CalendarHeatmap';

export { LiquidFillChart } from './LiquidFillChart';

export { TimelineChart, generateDemoTimelineEvents } from './TimelineChart';

export { NetworkGraph, generateDemoNetworkData } from './NetworkGraph';

// Recharts-based Charts
export { DonutChart } from './DonutChart';

export { HorizontalBarChart } from './HorizontalBarChart';
