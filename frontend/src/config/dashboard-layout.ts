import type { DashboardLayout } from '@/lib/dashboard-registry';

export const defaultNOCLayout: DashboardLayout = {
    id: 'noc-default',
    name: 'NOC Command Center',
    sections: [
        {
            id: 'top-metrics',
            widgets: [
                {
                    id: 'active-sessions',
                    type: 'metric',
                    gridSpan: { col: 3 }, // 3/12 = 1/4
                    props: {
                        title: 'Active Sessions',
                        unit: 'users',
                        iconKey: 'users', // We'll map this string to Icon component
                        trend: { value: 12, direction: 'up', label: 'vs 1h ago' },
                        status: 'normal',
                        aiInsight: 'User density increasing in Library (Zone B). Projected peak at 14:00.',
                        link: '/access/sessions'
                    },
                    dataKey: 'activeUsers'
                },
                {
                    id: 'bandwidth',
                    type: 'metric',
                    gridSpan: { col: 3 },
                    props: {
                        title: 'Total Bandwidth',
                        unit: 'Gbps',
                        iconKey: 'activity',
                        trend: { value: 8, direction: 'up', label: 'vs 1h ago' },
                        aiInsight: 'Uplink utilization high.',
                        link: '/monitoring'
                    },
                    dataKey: 'bandwidth'
                },
                {
                    id: 'threats',
                    type: 'metric',
                    gridSpan: { col: 3 },
                    props: {
                        title: 'Security Threats',
                        unit: 'blocked',
                        iconKey: 'shield',
                        trend: { value: 2, direction: 'down', label: 'vs 24h ago' },
                        status: 'normal',
                        link: '/audit'
                    },
                    dataKey: 'threats'
                },
                {
                    id: 'nas-health',
                    type: 'metric',
                    gridSpan: { col: 3 },
                    props: {
                        title: 'NAS Health',
                        unit: '%',
                        iconKey: 'wifi',
                        trend: { value: 0.2, direction: 'neutral', label: 'stable' },
                        status: 'normal',
                        link: '/assets/nas'
                    },
                    dataKey: 'nasHealth'
                }
            ]
        },
        {
            id: 'main-area',
            widgets: [
                {
                    id: 'traffic-graph',
                    type: 'graph',
                    gridSpan: { col: 8 }, // 2/3 width
                    props: {
                        title: 'Network Traffic Overview',
                        height: '400px',
                        aiContext: {
                            anomalyDetected: true,
                            level: 'warning',
                            message: "Unusual outbound traffic spike detected on VLAN 20 (Guest). Pattern matches generic P2P signature.",
                            confidence: 89
                        }
                    },
                    dataKey: 'trafficData'
                },
                {
                    id: 'action-center',
                    type: 'action-center',
                    gridSpan: { col: 8 },
                    props: {},
                    dataKey: 'actions'
                },
                {
                    id: 'infra-list',
                    type: 'infrastructure-list',
                    gridSpan: { col: 4 }, // 1/3 width
                    props: {},
                    dataKey: 'infrastructure'
                }
            ]
        }
    ]
};
