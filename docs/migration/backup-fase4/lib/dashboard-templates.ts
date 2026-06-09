/**
 * Dashboard Templates - CNIAP v2
 * 
 * Pre-configured dashboard layouts for different roles
 */

export interface WidgetConfig {
  id: string;
  type: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  config?: Record<string, unknown>;
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  role: 'noc' | 'security' | 'executive' | 'engineering' | 'custom';
  icon: string;
  widgets: WidgetConfig[];
  refreshInterval?: number;
  theme?: 'dark' | 'light';
}

// === NOC OPERATOR TEMPLATE ===
// Focus: Network performance, bandwidth, traffic, connectivity

export const NOC_TEMPLATE: DashboardTemplate = {
  id: 'noc-operator',
  name: 'NOC Operator',
  description: 'Network monitoring and performance metrics',
  role: 'noc',
  icon: 'Network',
  refreshInterval: 5,
  widgets: [
    {
      id: 'noc-bandwidth',
      type: 'bandwidth-gauge',
      position: { x: 0, y: 0 },
      size: { width: 4, height: 2 },
      config: {
        title: 'Bandwidth Usage',
        refreshInterval: 5,
        colorScheme: 'blue',
      },
    },
    {
      id: 'noc-traffic',
      type: 'network-traffic',
      position: { x: 4, y: 0 },
      size: { width: 8, height: 3 },
      config: {
        title: 'Network Traffic',
        chartType: 'line',
        timeRange: '15m',
        showGrid: true,
        showLegend: true,
      },
    },
    {
      id: 'noc-sessions',
      type: 'active-sessions',
      position: { x: 0, y: 2 },
      size: { width: 4, height: 2 },
      config: {
        title: 'Active Sessions',
        refreshInterval: 10,
      },
    },
    {
      id: 'noc-system-health',
      type: 'system-health',
      position: { x: 0, y: 4 },
      size: { width: 6, height: 3 },
      config: {
        title: 'Infrastructure Health',
        showMetrics: true,
      },
    },
    {
      id: 'noc-resources',
      type: 'system-resources',
      position: { x: 6, y: 4 },
      size: { width: 6, height: 3 },
      config: {
        title: 'System Resources',
      },
    },
    {
      id: 'noc-alerts',
      type: 'alerts-feed',
      position: { x: 0, y: 7 },
      size: { width: 12, height: 3 },
      config: {
        title: 'Network Alerts',
        filterSeverity: ['critical', 'warning'],
      },
    },
  ],
};

// === SECURITY ANALYST TEMPLATE ===
// Focus: Threats, alerts, compliance, security events

export const SECURITY_TEMPLATE: DashboardTemplate = {
  id: 'security-analyst',
  name: 'Security Analyst',
  description: 'Security monitoring and threat detection',
  role: 'security',
  icon: 'Shield',
  refreshInterval: 10,
  widgets: [
    {
      id: 'sec-threat-intel',
      type: 'threat-intelligence',
      position: { x: 0, y: 0 },
      size: { width: 6, height: 3 },
      config: {
        title: 'Threat Intelligence',
        showSeverity: true,
      },
    },
    {
      id: 'sec-alerts',
      type: 'alerts-feed',
      position: { x: 6, y: 0 },
      size: { width: 6, height: 3 },
      config: {
        title: 'Security Alerts',
        filterSeverity: ['critical'],
        autoAcknowledge: false,
      },
    },
    {
      id: 'sec-compliance',
      type: 'policy-compliance',
      position: { x: 0, y: 3 },
      size: { width: 4, height: 3 },
      config: {
        title: 'Policy Compliance',
        showScore: true,
      },
    },
    {
      id: 'sec-radius',
      type: 'radius-accounting',
      position: { x: 4, y: 3 },
      size: { width: 4, height: 3 },
      config: {
        title: 'Authentication Events',
        showFailures: true,
      },
    },
    {
      id: 'sec-sessions',
      type: 'active-sessions',
      position: { x: 8, y: 3 },
      size: { width: 4, height: 3 },
      config: {
        title: 'Active Sessions',
      },
    },
    {
      id: 'sec-system-health',
      type: 'system-health',
      position: { x: 0, y: 6 },
      size: { width: 12, height: 3 },
      config: {
        title: 'Security Infrastructure',
        highlightCritical: true,
      },
    },
  ],
};

// === EXECUTIVE TEMPLATE ===
// Focus: High-level KPIs, trends, business metrics

export const EXECUTIVE_TEMPLATE: DashboardTemplate = {
  id: 'executive',
  name: 'Executive Dashboard',
  description: 'High-level overview and key metrics',
  role: 'executive',
  icon: 'BarChart3',
  refreshInterval: 30,
  widgets: [
    {
      id: 'exec-quick-stats',
      type: 'quick-stats',
      position: { x: 0, y: 0 },
      size: { width: 12, height: 2 },
      config: {
        title: 'Key Metrics',
        showTrends: true,
        showSparklines: true,
      },
    },
    {
      id: 'exec-sessions',
      type: 'active-sessions',
      position: { x: 0, y: 2 },
      size: { width: 3, height: 2 },
      config: {
        title: 'Users Online',
        variant: 'compact',
      },
    },
    {
      id: 'exec-bandwidth',
      type: 'bandwidth-gauge',
      position: { x: 3, y: 2 },
      size: { width: 3, height: 2 },
      config: {
        title: 'Bandwidth',
        variant: 'compact',
      },
    },
    {
      id: 'exec-health',
      type: 'system-health',
      position: { x: 6, y: 2 },
      size: { width: 3, height: 2 },
      config: {
        title: 'System Status',
        variant: 'compact',
      },
    },
    {
      id: 'exec-compliance',
      type: 'policy-compliance',
      position: { x: 9, y: 2 },
      size: { width: 3, height: 2 },
      config: {
        title: 'Compliance',
        variant: 'compact',
      },
    },
    {
      id: 'exec-traffic-chart',
      type: 'network-traffic',
      position: { x: 0, y: 4 },
      size: { width: 12, height: 4 },
      config: {
        title: 'Network Usage Trends',
        chartType: 'area',
        timeRange: '24h',
        showLegend: true,
      },
    },
  ],
};

// === ENGINEERING TEMPLATE ===
// Focus: Technical details, performance, debugging

export const ENGINEERING_TEMPLATE: DashboardTemplate = {
  id: 'engineering',
  name: 'Engineering Dashboard',
  description: 'Detailed technical metrics and diagnostics',
  role: 'engineering',
  icon: 'Cpu',
  refreshInterval: 5,
  widgets: [
    {
      id: 'eng-resources',
      type: 'system-resources',
      position: { x: 0, y: 0 },
      size: { width: 4, height: 3 },
      config: {
        title: 'System Resources',
        showDetails: true,
      },
    },
    {
      id: 'eng-traffic',
      type: 'network-traffic',
      position: { x: 4, y: 0 },
      size: { width: 8, height: 3 },
      config: {
        title: 'Network Performance',
        chartType: 'line',
        showDataZoom: true,
      },
    },
    {
      id: 'eng-health',
      type: 'system-health',
      position: { x: 0, y: 3 },
      size: { width: 6, height: 3 },
      config: {
        title: 'Service Health',
        showMetrics: true,
        showLatency: true,
      },
    },
    {
      id: 'eng-radius',
      type: 'radius-accounting',
      position: { x: 6, y: 3 },
      size: { width: 6, height: 3 },
      config: {
        title: 'RADIUS Stats',
        showDetails: true,
      },
    },
    {
      id: 'eng-bandwidth',
      type: 'bandwidth-gauge',
      position: { x: 0, y: 6 },
      size: { width: 4, height: 2 },
      config: {
        title: 'Bandwidth',
      },
    },
    {
      id: 'eng-sessions',
      type: 'active-sessions',
      position: { x: 4, y: 6 },
      size: { width: 4, height: 2 },
      config: {
        title: 'Active Sessions',
      },
    },
    {
      id: 'eng-alerts',
      type: 'alerts-feed',
      position: { x: 8, y: 6 },
      size: { width: 4, height: 2 },
      config: {
        title: 'System Alerts',
      },
    },
  ],
};

// === TEMPLATE REGISTRY ===

export const DASHBOARD_TEMPLATES: Record<string, DashboardTemplate> = {
  noc: NOC_TEMPLATE,
  security: SECURITY_TEMPLATE,
  executive: EXECUTIVE_TEMPLATE,
  engineering: ENGINEERING_TEMPLATE,
};

// === TEMPLATE UTILITIES ===

/**
 * Get a dashboard template by ID
 */
export function getTemplate(templateId: string): DashboardTemplate | undefined {
  return DASHBOARD_TEMPLATES[templateId];
}

/**
 * Get all available templates
 */
export function getAllTemplates(): DashboardTemplate[] {
  return Object.values(DASHBOARD_TEMPLATES);
}

/**
 * Create a custom template from current dashboard state
 */
export function createCustomTemplate(
  name: string,
  description: string,
  widgets: WidgetConfig[]
): DashboardTemplate {
  return {
    id: `custom-${Date.now()}`,
    name,
    description,
    role: 'custom',
    icon: 'LayoutGrid',
    widgets,
  };
}

/**
 * Merge template with user customizations
 */
export function mergeTemplateConfig(
  template: DashboardTemplate,
  customizations?: Partial<DashboardTemplate>
): DashboardTemplate {
  return {
    ...template,
    ...customizations,
    widgets: customizations?.widgets || template.widgets,
  };
}

/**
 * Validate template structure
 */
export function validateTemplate(template: unknown): template is DashboardTemplate {
  if (!template || typeof template !== 'object') return false;
  const candidate = template as DashboardTemplate;
  if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') return false;
  if (!Array.isArray(candidate.widgets)) return false;

  return candidate.widgets.every((widget) =>
    Boolean(widget.id && widget.type && widget.position && widget.size)
  );
}
