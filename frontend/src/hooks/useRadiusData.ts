import { useQuery } from '@tanstack/react-query';
import { getUserDistribution } from '@/services/radiusApi';

export function useUserDistribution() {
    return useQuery({
        queryKey: ['radius', 'distribution'],
        queryFn: getUserDistribution,
        refetchInterval: 60000,
    });
}
