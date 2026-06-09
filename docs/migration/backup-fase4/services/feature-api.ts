/**
 * Feature Toggle Service
 *
 * API client for managing feature flags.
 */

import { apiFetch } from "@/lib/api-client";

export interface FeatureFlag {
    id: number;
    name: string;
    display_name: string;
    description: string;
    category: string;
    is_enabled: boolean;
    is_core: boolean;
    updated_at: string;
}

export interface FeatureStatus {
    feature: string;
    enabled: boolean;
    is_core: boolean;
}

class FeatureApi {
    /**
     * Get all feature flags
     */
    async getAll(): Promise<FeatureFlag[]> {
        const data = await apiFetch<FeatureFlag[]>("/features");
        return data || [];
    }

    /**
     * Get feature by name
     */
    async getByName(name: string): Promise<FeatureFlag | null> {
        try {
            const data = await apiFetch<FeatureFlag>(`/features/${name}`);
            return data;
        } catch {
            return null;
        }
    }

    /**
     * Check if feature is enabled
     */
    async isEnabled(name: string): Promise<boolean> {
        try {
            const data = await apiFetch<{ enabled: boolean }>(`/features/${name}/status`);
            return data?.enabled ?? false;
        } catch {
            return false;
        }
    }

    /**
     * Toggle feature on/off (SuperAdmin only)
     */
    async toggle(name: string, enabled: boolean): Promise<FeatureFlag> {
        const data = await apiFetch<FeatureFlag>(`/features/${name}`, {
            method: "PUT",
            body: JSON.stringify({ is_enabled: enabled }),
        });
        return data;
    }

    /**
     * Seed initial features (SuperAdmin only)
     */
    async seed(): Promise<{ created: number; existing: number }> {
        return await apiFetch<{ created: number; existing: number }>("/features/seed", {
            method: "POST",
        });
    }

    /**
     * Get features grouped by category
     */
    async getByCategory(): Promise<Record<string, FeatureFlag[]>> {
        const features = await this.getAll();
        return features.reduce((acc, feature) => {
            const cat = feature.category;
            if (!acc[cat]) acc[cat] = [];
            acc[cat].push(feature);
            return acc;
        }, {} as Record<string, FeatureFlag[]>);
    }
}

export const featureApi = new FeatureApi();
