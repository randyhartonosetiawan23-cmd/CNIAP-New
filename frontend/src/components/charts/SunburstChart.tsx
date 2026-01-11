'use client';

/**
 * [ENTERPRISE] Sunburst Chart - Campus NMS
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
import { GlassCard } from '@/components/ui/GlassCard';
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
            backgroundColor: 'rgba(10, 10, 20, 0.95)',
            borderColor: 'rgba(99, 102, 241, 0.3)',
            borderWidth: 1,
            textStyle: { color: '#fff' },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            formatter: (params: any) => {
                return `<b>${params.name}</b><br/>Value: ${params.value || '-'}`;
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
                            color: '#fff',
                            fontSize: 10,
                        },
                    },
                    {
                        r0: '45%',
                        r: '70%',
                        label: {
                            align: 'right',
                            color: '#fff',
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
                            color: 'rgba(255,255,255,0.7)',
                            fontSize: 8,
                        },
                        itemStyle: {
                            borderWidth: 1,
                        },
                    },
                ],
                label: {
                    color: '#fff',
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
                fill: '#fff',
            },
        } : undefined,
    }), [data, centerLabel]);

    return (
        <GlassCard className={`p-4 ${className}`}>
            <div className="flex items-center gap-2 mb-4">
                <PieChart className="w-5 h-5 text-indigo-400" />
                <h3 className="text-lg font-bold text-white">{title}</h3>
            </div>
            <ReactECharts
                option={option}
                style={{ height, width: '100%' }}
                opts={{ renderer: 'canvas' }}
            />
        </GlassCard>
    );
}

// Demo data
export function generateDemoSunburstData(): SunburstNode[] {
    return [
        {
            name: 'Mahasiswa',
            itemStyle: { color: '#6366f1' },
            children: [
                {
                    name: 'Teknik Informatika',
                    children: [
                        { name: 'Semester 1-2', value: 450 },
                        { name: 'Semester 3-4', value: 380 },
                        { name: 'Semester 5-6', value: 320 },
                        { name: 'Semester 7-8', value: 250 },
                    ],
                },
                {
                    name: 'Sistem Informasi',
                    children: [
                        { name: 'Semester 1-2', value: 300 },
                        { name: 'Semester 3-4', value: 280 },
                        { name: 'Semester 5-6', value: 220 },
                    ],
                },
                {
                    name: 'DKV',
                    children: [
                        { name: 'Semester 1-2', value: 180 },
                        { name: 'Semester 3-4', value: 150 },
                    ],
                },
            ],
        },
        {
            name: 'Dosen',
            itemStyle: { color: '#10b981' },
            children: [
                { name: 'Teknik Informatika', value: 45 },
                { name: 'Sistem Informasi', value: 32 },
                { name: 'DKV', value: 18 },
            ],
        },
        {
            name: 'Staff',
            itemStyle: { color: '#f59e0b' },
            children: [
                { name: 'Administrasi', value: 25 },
                { name: 'IT Support', value: 12 },
                { name: 'Security', value: 8 },
            ],
        },
    ];
}

export default SunburstChart;
