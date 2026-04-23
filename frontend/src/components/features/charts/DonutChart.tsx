"use client";

import { Card } from "@/components/ui/Card";
import { Charts } from "@/components/charts/EnhancedCharts";

export interface DonutChartProps {
    data: Array<{ name: string; value: number; color?: string }>;
    title?: string;
    height?: number;
    innerRadius?: number;
    outerRadius?: number;
    showLegend?: boolean;
}

export function DonutChart({
    data,
    title,
    height = 300,
    showLegend = true,
}: DonutChartProps) {
    const total = data.reduce((acc, item) => acc + item.value, 0);

    return (
        <Card className="p-6 relative">
            <Charts.Pie 
                data={data}
                title={title}
                height={height}
                donut={true}
                showLegend={showLegend}
            />
            {/* Center Label */}
            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none" style={{ marginTop: title ? '10px' : '0' }}>
                <div className="text-2xl font-bold text-white">{total.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">Total</div>
            </div>
        </Card>
    );
}
