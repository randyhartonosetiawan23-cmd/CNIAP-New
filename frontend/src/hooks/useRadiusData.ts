import { useQuery } from '@tanstack/react-query';
import { 
    getUserDistribution, 
    getRadiusStats, 
    getNetworkUsageTrends, 
    getFailedLogins 
} from '@/services/radiusApi';

export function useRadiusStats() {
    return useQuery({
        queryKey: ['radius', 'stats'],
        queryFn: getRadiusStats,
        refetchInterval: 30000, // 30s
    });
}

export function useNetworkUsageTrends(granularity: string = "day", limit: number = 30) {
    return useQuery({
        queryKey: ['radius', 'usage-trends', granularity, limit],
        queryFn: () => getNetworkUsageTrends(granularity, limit),
        refetchInterval: 300000, // 5 mins
    });
}

export function useFailedLogins(limit: number = 10) {
    return useQuery({
        queryKey: ['radius', 'failed-logins', limit],
        queryFn: () => getFailedLogins(limit),
        refetchInterval: 60000, // 1 min
    });
}

export function useUserDistribution() {
    return useQuery({
        queryKey: ['radius', 'distribution'],
        queryFn: getUserDistribution,
        refetchInterval: 60000,
    });
}
