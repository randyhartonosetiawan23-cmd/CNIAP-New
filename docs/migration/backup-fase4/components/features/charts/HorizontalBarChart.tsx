"use client";

import { Card } from "@/components/ui/Card";
import { Charts } from "@/components/charts/EnhancedCharts";

export interface HorizontalBarChartProps {
    data: Array<{ name: string; value: number; color?: string }>;
    title?: string;
    height?: number;
    unit?: string;
}

export function HorizontalBarChart({
    data,
    title,
    height = 300,
    unit: _unit = "",
}: HorizontalBarChartProps) {
    // ECharts draws horizontal bar categories from bottom to top, so sort ascending to put the largest at the top.
    const sortedData = [...data].sort((a, b) => a.value - b.value).slice(-10);

    const xAxisLabels = sortedData.map(d => d.name);
    const seriesData = sortedData.map(d => d.value);

    return (
        <Card className="p-6">
             <Charts.Bar
                 title={title}
                 height={height}
                 horizontal={true}
                 xAxis={xAxisLabels}
                 data={[{ name: "Traffic", data: seriesData }]}
                 showLegend={false}
             />
        </Card>
    );
}
