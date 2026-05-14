import { useQuery } from '@tanstack/react-query';
import { trafficApi } from '@/services/traffic-api';

export function useTopDomains(hours: number = 24, limit: number = 10) {
    return useQuery({
        queryKey: ['traffic', 'top-domains', hours, limit],
        queryFn: () => trafficApi.getTopDomains({ hours, limit }),
        refetchInterval: 300000, // 5 minutes
    });
}

export function useTrafficHeatmap(hours: number = 168) {
    const period = hours <= 24 ? '24h' : '7d';
    return useQuery({
        queryKey: ['traffic', 'heatmap', hours],
        queryFn: () => trafficApi.getBandwidthTrends({ period }),
        refetchInterval: 300000,
    });
}

export function useTrafficSummary() {
    return useQuery({
        queryKey: ['traffic', 'summary'],
        queryFn: () => trafficApi.getSummary(),
        refetchInterval: 60000,
    });
}
