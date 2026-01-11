# Zabbix 7 Complete Analysis for CNIAP Integration

**Purpose:** Deep analysis of Zabbix features to guide full integration into CNIAP

---

## 🎯 Executive Summary

| Aspect | Zabbix Approach | CNIAP Implementation |
|--------|-----------------|----------------------|
| **Dashboard** | Dynamic widgets with communication | React widgets + context |
| **Navigation** | Host/Item Navigator drill-down | Hierarchy drill-down ✓ |
| **Visualization** | Gauge, Pie, Honeycomb, Graphs | Recharts + custom widgets |
| **Maps** | Topology with element linking | Network topology view |
| **Alerts** | Real-time with severity colors | Alert panel + webhook |
| **API** | JSON-RPC for all operations | Go Engine integration |

---

## 📊 Zabbix 7 Widget Types

### Must-Have Widgets

| Widget | Zabbix Function | CNIAP Equivalent |
|--------|-----------------|------------------|
| **Gauge** | Single metric + thresholds | `GaugeWidget` - NEW |
| **Pie/Donut** | Proportions | `site_traffic_pie` ✓ |
| **Graph** | Time-series data | `traffic_trends` ✓ |
| **Host Navigator** | Browse hosts → select → update others | `hierarchy_drilldown` ✓ |
| **Item Navigator** | Browse metrics of selected host | `MetricExplorer` - NEW |
| **Item Value** | Single item current value | `stat_widget` ✓ |
| **On-Icon** | Compact status indicators | `StatusGrid` - NEW |
| **Honeycomb** | Hexagonal host grid with status | `NetworkGrid` - NEW |
| **Map** | Topology with links | `TopologyMap` - NEW |
| **Problems** | Active alerts list | `AlertPanel` - NEW |
| **Top Hosts** | Ranked by metric | `top_users` ✓ |

### Widget Communication Framework

**Zabbix Pattern:**
```
Widget A (Navigator) → broadcasts selection
Widget B (Graph) → listens → updates data
Widget C (Details) → listens → shows info
```

**CNIAP Implementation:**
```tsx
// React Context for widget communication
const WidgetContext = createContext({
  selectedHost: null,
  selectedSite: null,
  dateRange: { start, end },
  setSelection: () => {},
});

// Widget listens to context
function TrafficGraph() {
  const { selectedSite, dateRange } = useWidgetContext();
  // Filter data based on selection
}
```

---

## 🗺️ Maps & Topology

### Zabbix Map Features
- **Elements:** Hosts, host groups, triggers, images, nested maps
- **Icons:** Status-colored (green/yellow/red/gray)
- **Links:** Connection lines with traffic data
- **Problem indicators:** Colored background on active issues
- **Geomaps:** Lat/long positioning on real maps

### CNIAP Implementation

```tsx
// TopologyMap widget
interface MapElement {
  id: string;
  type: 'site' | 'floor' | 'room' | 'device';
  name: string;
  status: 'online' | 'warning' | 'offline';
  position: { x: number; y: number };
  metrics?: { traffic: number; clients: number };
}

interface MapLink {
  source: string;
  target: string;
  bandwidth?: number;
  status: 'up' | 'degraded' | 'down';
}
```

---

## 🔔 Alert System

### Zabbix Severity Levels
| Level | Color | Use Case |
|-------|-------|----------|
| Disaster | Red (#FF0000) | Service down |
| High | Orange (#FF6600) | Major degradation |
| Average | Yellow (#FFCC00) | Notable issue |
| Warning | Blue (#6699FF) | Potential problem |
| Information | Gray (#999999) | Informational |

### Alert Actions
- **Acknowledge** - Mark as seen
- **Add comment** - Notes for team
- **Suppress** - Maintenance window
- **Escalate** - Notify higher level

---

## 🔗 API Integration Best Practices

### Recommended Approach
1. **Use API, not iFrame** - iFrame has login/security issues
2. **API Tokens** - Set expiration, rotate regularly
3. **Least Privilege** - Minimal permissions per integration
4. **Caching** - Cache metrics in CNIAP DB (Redis)

### Go Engine Integration
```go
// Zabbix API client
type ZabbixClient struct {
    URL   string
    Token string
}

// Key API methods
func (c *ZabbixClient) GetHosts() []Host
func (c *ZabbixClient) GetProblems() []Problem
func (c *ZabbixClient) GetHistory(itemID, from, to) []DataPoint
func (c *ZabbixClient) CreateHost(host Host) error
func (c *ZabbixClient) AcknowledgeProblem(eventID) error
```

---

## 🎨 UI/UX Patterns to Adopt

### 1. Real-time Updates
- WebSocket for live alerts
- 30-second refresh for metrics
- Visual indicators for stale data

### 2. Color Coding
```css
--status-ok: #4CAF50;      /* Green */
--status-warning: #FF9800; /* Orange */
--status-critical: #F44336; /* Red */
--status-unknown: #9E9E9E; /* Gray */
```

### 3. Time Range Selector
- Last 1/6/12/24 hours
- Last 7/30/90 days
- Custom range picker
- Sync across all widgets

### 4. Drill-Down Navigation
```
Dashboard → Site Grid → Click Site
         → Floor View → Click Floor
                     → Room View → Click Device
                                → Device Detail
```

---

## 📋 Implementation Roadmap

### Phase 1: Foundation (Current)
- [x] MonitoringAlert model
- [ ] Webhook endpoint `/webhooks/zabbix`
- [ ] AlertPanel widget
- [ ] Basic widget context

### Phase 2: Visualization
- [ ] GaugeWidget with thresholds
- [ ] NetworkGrid (honeycomb style)
- [ ] TopologyMap with links
- [ ] StatusGrid (on-icon style)

### Phase 3: Integration
- [ ] Go Engine Zabbix client
- [ ] Host sync CNIAP → Zabbix
- [ ] Metrics fetch Zabbix → CNIAP
- [ ] Real-time WebSocket alerts

### Phase 4: Advanced
- [ ] Custom dashboard layouts
- [ ] Widget communication
- [ ] Time range sync
- [ ] Export/PDF reports

---

## 🔧 Technical Debt to Address

1. **Widget Communication** - Add React context
2. **Real-time Updates** - WebSocket infrastructure
3. **Caching Layer** - Redis for Zabbix metrics
4. **Go Engine** - Complete Zabbix API client

---

_Based on: Zabbix 7.0 documentation, community best practices_
