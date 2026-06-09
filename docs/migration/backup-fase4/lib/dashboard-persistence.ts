/**
 * Dashboard Persistence & Sharing - CNIAP v2
 * 
 * Save, load, export, import, and share dashboard configurations
 */

import type { WidgetConfig } from './dashboard-templates';

// === STORAGE KEYS ===

const STORAGE_PREFIX = 'cniap_dashboard_';
const CURRENT_DASHBOARD_KEY = `${STORAGE_PREFIX}current`;
const SAVED_DASHBOARDS_KEY = `${STORAGE_PREFIX}saved`;
const USER_PREFERENCES_KEY = `${STORAGE_PREFIX}preferences`;

// === TYPES ===

export interface SavedDashboard {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  template?: string;
  widgets: WidgetConfig[];
  preferences?: DashboardPreferences;
}

export interface DashboardPreferences {
  theme?: 'dark' | 'light' | 'auto';
  refreshInterval?: number;
  autoSave?: boolean;
  gridSize?: number;
  showGrid?: boolean;
}

// === SAVE & LOAD ===

/**
 * Save current dashboard to localStorage
 */
export function saveCurrentDashboard(
  widgets: WidgetConfig[],
  preferences?: DashboardPreferences
): void {
  const dashboard: SavedDashboard = {
    id: 'current',
    name: 'Current Dashboard',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    widgets,
    preferences,
  };

  try {
    localStorage.setItem(CURRENT_DASHBOARD_KEY, JSON.stringify(dashboard));
  } catch (error) {
    console.error('Failed to save dashboard:', error);
    throw new Error('Failed to save dashboard to localStorage');
  }
}

/**
 * Load current dashboard from localStorage
 */
export function loadCurrentDashboard(): SavedDashboard | null {
  try {
    const data = localStorage.getItem(CURRENT_DASHBOARD_KEY);
    if (!data) return null;

    const dashboard = JSON.parse(data);
    return dashboard;
  } catch (error) {
    console.error('Failed to load dashboard:', error);
    return null;
  }
}

/**
 * Save dashboard with a custom name
 */
export function saveDashboard(
  name: string,
  widgets: WidgetConfig[],
  description?: string,
  preferences?: DashboardPreferences
): string {
  const dashboardId = `dashboard-${Date.now()}`;
  const dashboard: SavedDashboard = {
    id: dashboardId,
    name,
    description,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    widgets,
    preferences,
  };

  try {
    // Get existing saved dashboards
    const saved = getSavedDashboards();
    saved[dashboardId] = dashboard;

    localStorage.setItem(SAVED_DASHBOARDS_KEY, JSON.stringify(saved));
    return dashboardId;
  } catch (error) {
    console.error('Failed to save dashboard:', error);
    throw new Error('Failed to save dashboard');
  }
}

/**
 * Get all saved dashboards
 */
export function getSavedDashboards(): Record<string, SavedDashboard> {
  try {
    const data = localStorage.getItem(SAVED_DASHBOARDS_KEY);
    if (!data) return {};

    return JSON.parse(data);
  } catch (error) {
    console.error('Failed to load saved dashboards:', error);
    return {};
  }
}

/**
 * Load a specific saved dashboard
 */
export function loadDashboard(dashboardId: string): SavedDashboard | null {
  const saved = getSavedDashboards();
  return saved[dashboardId] || null;
}

/**
 * Delete a saved dashboard
 */
export function deleteDashboard(dashboardId: string): void {
  const saved = getSavedDashboards();
  delete saved[dashboardId];

  try {
    localStorage.setItem(SAVED_DASHBOARDS_KEY, JSON.stringify(saved));
  } catch (error) {
    console.error('Failed to delete dashboard:', error);
    throw new Error('Failed to delete dashboard');
  }
}

/**
 * Update an existing saved dashboard
 */
export function updateDashboard(
  dashboardId: string,
  updates: Partial<SavedDashboard>
): void {
  const saved = getSavedDashboards();
  const existing = saved[dashboardId];

  if (!existing) {
    throw new Error(`Dashboard ${dashboardId} not found`);
  }

  saved[dashboardId] = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(SAVED_DASHBOARDS_KEY, JSON.stringify(saved));
  } catch (error) {
    console.error('Failed to update dashboard:', error);
    throw new Error('Failed to update dashboard');
  }
}

// === EXPORT & IMPORT ===

/**
 * Export dashboard as JSON file
 */
export function exportDashboard(
  widgets: WidgetConfig[],
  preferences?: DashboardPreferences,
  name?: string
): void {
  const dashboard: SavedDashboard = {
    id: `export-${Date.now()}`,
    name: name || 'Exported Dashboard',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    widgets,
    preferences,
  };

  const json = JSON.stringify(dashboard, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `cniap-dashboard-${Date.now()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Import dashboard from JSON file
 */
export function importDashboard(file: File): Promise<SavedDashboard> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const dashboard = JSON.parse(content);

        // Validate structure
        if (!dashboard.widgets || !Array.isArray(dashboard.widgets)) {
          throw new Error('Invalid dashboard format');
        }

        // Assign new ID and timestamps
        dashboard.id = `imported-${Date.now()}`;
        dashboard.createdAt = new Date().toISOString();
        dashboard.updatedAt = new Date().toISOString();

        resolve(dashboard);
      } catch {
        reject(new Error('Failed to parse dashboard file'));
      }
    };

    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };

    reader.readAsText(file);
  });
}

// === SHARING ===

/**
 * Generate shareable URL with dashboard config encoded
 */
export function generateShareableUrl(
  widgets: WidgetConfig[],
  preferences?: DashboardPreferences
): string {
  const config = {
    widgets,
    preferences,
    version: '2.0',
  };

  // Compress and encode config
  const json = JSON.stringify(config);
  const encoded = btoa(encodeURIComponent(json));

  // Generate URL with config parameter
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}?config=${encoded}`;
}

/**
 * Parse dashboard config from URL
 */
export function parseDashboardFromUrl(): {
  widgets: WidgetConfig[];
  preferences?: DashboardPreferences;
} | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('config');

    if (!encoded) return null;

    const json = decodeURIComponent(atob(encoded));
    const config = JSON.parse(json);

    if (!config.widgets || !Array.isArray(config.widgets)) {
      return null;
    }

    return {
      widgets: config.widgets,
      preferences: config.preferences,
    };
  } catch (error) {
    console.error('Failed to parse dashboard from URL:', error);
    return null;
  }
}

/**
 * Copy shareable URL to clipboard
 */
export async function copyShareableUrl(
  widgets: WidgetConfig[],
  preferences?: DashboardPreferences
): Promise<void> {
  const url = generateShareableUrl(widgets, preferences);

  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Fallback for older browsers
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  }
}

// === PREFERENCES ===

/**
 * Save user preferences
 */
export function savePreferences(preferences: DashboardPreferences): void {
  try {
    localStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify(preferences));
  } catch (error) {
    console.error('Failed to save preferences:', error);
  }
}

/**
 * Load user preferences
 */
export function loadPreferences(): DashboardPreferences | null {
  try {
    const data = localStorage.getItem(USER_PREFERENCES_KEY);
    if (!data) return null;

    return JSON.parse(data);
  } catch (error) {
    console.error('Failed to load preferences:', error);
    return null;
  }
}

// === AUTO-SAVE ===

let autoSaveTimeout: NodeJS.Timeout | null = null;

/**
 * Enable auto-save with debouncing
 */
export function enableAutoSave(
  getDashboardState: () => {
    widgets: WidgetConfig[];
    preferences?: DashboardPreferences;
  },
  delayMs: number = 3000
): () => void {
  const saveDebounced = () => {
    if (autoSaveTimeout) {
      clearTimeout(autoSaveTimeout);
    }

    autoSaveTimeout = setTimeout(() => {
      const { widgets, preferences } = getDashboardState();
      saveCurrentDashboard(widgets, preferences);
    }, delayMs);
  };

  // Listen for changes
  window.addEventListener('beforeunload', saveDebounced);

  // Return cleanup function
  return () => {
    if (autoSaveTimeout) {
      clearTimeout(autoSaveTimeout);
    }
    window.removeEventListener('beforeunload', saveDebounced);
  };
}

// === UTILITIES ===

/**
 * Clear all saved dashboards
 */
export function clearAllDashboards(): void {
  try {
    localStorage.removeItem(CURRENT_DASHBOARD_KEY);
    localStorage.removeItem(SAVED_DASHBOARDS_KEY);
  } catch (error) {
    console.error('Failed to clear dashboards:', error);
  }
}

/**
 * Get storage usage stats
 */
export function getStorageStats(): {
  used: number;
  total: number;
  percentage: number;
} {
  try {
    let used = 0;
    for (const key in localStorage) {
      if (key.startsWith(STORAGE_PREFIX)) {
        used += localStorage[key].length;
      }
    }

    // localStorage typically has 5-10MB limit
    const total = 5 * 1024 * 1024; // 5MB
    const percentage = (used / total) * 100;

    return { used, total, percentage };
  } catch {
    return { used: 0, total: 0, percentage: 0 };
  }
}
