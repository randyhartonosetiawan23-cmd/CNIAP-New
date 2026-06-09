'use client';

/**
 * [ENTERPRISE] Sunburst Chart - CNIAP Enterprise
 *
 * Hierarchical data visualization for:
 * - Network traffic by department/VLAN
 * - User distribution by role/group
 * - Device inventory by type/vendor
 *
 * Powered by Apache ECharts
 */

import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from '@/components/ui/Card';
import { PieChart } from 'lucide-react';

interface SunburstNode {
    name: string;
    value?: number;
    children?: SunburstNode[];
    itemStyle?: {
        color?: string;
    };
}

interface SunburstChartProps {
    data: SunburstNode[];
    title?: string;
    height?: number;
    centerLabel?: string;
    className?: string;
}

export function SunburstChart({
    data,
    title = 'Distribution',
    height = 400,
    centerLabel = '',
    className = '',
}: SunburstChartProps) {
    const option = useMemo(() => ({
        backgroundColor: 'transparent',
        tooltip: {
            trigger: 'item',
            backgroundColor: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            borderWidth: 1,
            textStyle: { color: 'var(--color-foreground)' },
            formatter: (params: unknown) => {
                const p = params as { name: string; value: number };
                return `<b>${p.name}</b><br/>Value: ${p.value || '-'}`;
            },
        },
        series: [
            {
                type: 'sunburst',
                data,
                radius: ['15%', '90%'],
                sort: undefined,
                emphasis: {
                    focus: 'ancestor',
                },
                levels: [
                    {},
                    {
                        r0: '15%',
                        r: '45%',
                        itemStyle: {
                            borderWidth: 2,
                            borderColor: 'rgba(0,0,0,0.3)',
                        },
                        label: {
                            rotate: 'radial',
                            color: 'var(--color-foreground)',
                            fontSize: 10,
                        },
                    },
                    {
                        r0: '45%',
                        r: '70%',
                        label: {
                            align: 'right',
                            color: 'var(--color-foreground)',
                            fontSize: 9,
                        },
                    },
                    {
                        r0: '70%',
                        r: '90%',
                        label: {
                            position: 'outside',
                            padding: 3,
                            silent: false,
                            color: 'var(--color-foreground-muted)',
                            fontSize: 8,
                        },
                        itemStyle: {
                            borderWidth: 1,
                        },
                    },
                ],
                label: {
                    color: 'var(--color-foreground)',
                },
                itemStyle: {
                    borderRadius: 4,
                    borderWidth: 1,
                    borderColor: 'rgba(0,0,0,0.2)',
                },
            },
        ],
        graphic: centerLabel ? {
            type: 'text',
            left: 'center',
            top: 'center',
            style: {
                text: centerLabel,
                fontSize: 14,
                fontWeight: 'bold',
                fill: 'var(--color-foreground)',
            },
        } : undefined,
    }), [data, centerLabel]);

    return (
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <PieChart className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </Card>
    );
}

export default SunburstChart;
