/**
 * Widget Icon Mapping - CNIAP v2
 * 
 * Centralized icon mapping for different widget types
 * Provides unique, contextual icons instead of generic ones
 */

import {
  Activity,
  Users,
  Network,
  Wifi,
  BarChart3,
  PieChart,
  TrendingUp,
  Globe,
  Server,
  Database,
  Shield,
  Zap,
  Cpu,
  HardDrive,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  MapPin,
  Radio,
  Router,
  Gauge,
  Target,
  FileText,
  Settings,
  Eye,
  Bell,
  type LucideIcon,
} from 'lucide-react';

/**
 * Widget type to icon mapping
 * Maps widget identifiers to appropriate Lucide icons
 */
export const WIDGET_ICONS: Record<string, LucideIcon> = {
  // Network & Connectivity
  'bandwidth': Activity,
  'bandwidth-gauge': Gauge,
  'network-traffic': BarChart3,
  'traffic-flow': TrendingUp,
  'latency': Zap,
  'packet-loss': AlertTriangle,
  
  // Users & Sessions
  'active-sessions': Users,
  'user-activity': Users,
  'radius-users': Radio,
  'authentication': Shield,
  
  // System & Resources
  'system-resources': Cpu,
  'cpu-usage': Cpu,
  'memory-usage': HardDrive,
  'disk-usage': Database,
  'server-status': Server,
  
  // Analytics & Monitoring
  'top-talkers': Users,
  'top-domains': Globe,
  'top-websites': Globe,
  'protocol-distribution': PieChart,
  'traffic-heatmap': Calendar,
  
  // Security & Alerts
  'alerts': Bell,
  'anomaly-detection': AlertTriangle,
  'security-events': Shield,
  'threat-level': Target,
  
  // Infrastructure
  'device-map': MapPin,
  'network-topology': Network,
  'access-points': Wifi,
  'switches': Router,
  
  // Performance
  'sla-metrics': CheckCircle2,
  'uptime': Clock,
  'response-time': Zap,
  'throughput': Activity,
  
  // Forecasting & Trends
  'trend-forecast': TrendingUp,
  'capacity-planning': Target,
  'growth-analysis': TrendingUp,
  
  // Logs & Reports
  'event-log': FileText,
  'audit-trail': Eye,
  'system-log': FileText,
  
  // Configuration
  'settings': Settings,
  'config': Settings,
  
  // Default fallback
  'default': Activity,
};

/**
 * Get icon for widget type
 * @param widgetType - The widget type identifier
 * @returns The appropriate Lucide icon component
 */
export function getWidgetIcon(widgetType: string): LucideIcon {
  const normalizedType = widgetType.toLowerCase().replace(/widget$/i, '').trim();
  return WIDGET_ICONS[normalizedType] || WIDGET_ICONS['default'];
}

/**
 * Get icon by category
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'network': Network,
  'users': Users,
  'system': Server,
  'security': Shield,
  'analytics': BarChart3,
  'infrastructure': MapPin,
  'performance': Gauge,
  'monitoring': Eye,
  'default': Activity,
};

export function getCategoryIcon(category: string): LucideIcon {
  const normalizedCategory = category.toLowerCase();
  return CATEGORY_ICONS[normalizedCategory] || CATEGORY_ICONS['default'];
}
