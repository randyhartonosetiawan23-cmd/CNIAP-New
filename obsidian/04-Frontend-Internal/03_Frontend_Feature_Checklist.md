# CNIAP Enterprise - Frontend Feature Checklist

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Status**: ✅ Production Ready  
> **System**: Campus Network Intelligence & Automation Platform (CNIAP)

Dokumen ini berisi daftar **lengkap dan komprehensif** semua fitur yang harus diimplementasikan pada frontend, berdasarkan analisis mendalam terhadap:
- **Python Backend** (FastAPI + 18 Domain Modules)
- **Go Engine** (SNMP, CoA, ZTP, Discovery, Zabbix Sync)
- **Rust Engine** (NetFlow/IPFIX/sFlow, Anomaly Detection, Prediction)
- **FreeRADIUS** (802.1X AAA, Hotspot, CoA)
- **Frontend** (Vite 8 + React 19)

---

## 📑 Table of Contents

1. [Authentication & Authorization](#1-authentication--authorization)
2. [Dashboard & Overview](#2-dashboard--overview)
3. [RADIUS User Management](#3-radius-user-management)
4. [NAS Management](#4-nas-network-access-server-management)
5. [Session Management](#5-session-management)
6. [Policy & QoS Management](#6-policy--qos-management)
7. [Billing & Voucher System](#7-billing--voucher-system)
8. [Analytics & Reporting](#8-analytics--reporting)
9. [Topology & Infrastructure](#9-topology--infrastructure)
10. [Monitoring & Observability](#10-monitoring--observability)
11. [Automation & Workflows](#11-automation--workflows)
12. [AI & Intelligence](#12-ai--intelligence)
13. [Hotspot & Captive Portal](#13-hotspot--captive-portal)
14. [IPAM](#14-ipam-ip-address-management)
15. [Academic Integration](#15-academic-integration)
16. [Audit & Compliance](#16-audit--compliance)
17. [Export & Reports](#17-export--reports)
18. [Settings & Configuration](#18-settings--configuration)
19. [UI Components](#19-ui-components-reusable)
20. [UX Features](#20-ux-features)
21. [Notifications](#21-notifications--alerts)
22. [Search & Navigation](#22-search--navigation)
23. [Engine Status Monitoring](#23-engine-status-monitoring)

---

## 1. Authentication & Authorization

### 1.1 Login Page (`/login`)
- [ ] Form login dengan username/email dan password
- [ ] Input validation untuk email/username
- [ ] Password strength indicator
- [ ] Toggle visibility password (eye icon)
- [ ] Remember me / Stay logged in checkbox
- [ ] Forgot password link
- [ ] Loading state saat proses login
- [ ] Error handling (invalid credentials, locked account)
- [ ] Account lockout warning display
- [ ] Rate limiting feedback
- [ ] Redirect ke dashboard setelah login sukses
- [ ] Keyboard navigation (Enter to submit)

### 1.2 Session Management (`/settings/sessions`)
- [ ] JWT token storage (HttpOnly cookie)
- [ ] Auto refresh token sebelum expired
- [ ] List active sessions (semua device)
- [ ] Current session indicator
- [ ] Revoke specific session
- [ ] Logout from all devices
- [ ] Session timeout warning modal
- [ ] Last login info display
- [ ] Device/browser info per session
- [ ] IP address per session

### 1.3 SAML/SSO Integration
- [ ] SAML login button/redirect (`/login?sso=true`)
- [ ] SSO callback handler
- [ ] SAML metadata display
- [ ] SAML logout (SLO)
- [ ] IdP selection (if multiple)

### 1.4 Password Management (`/settings/password`)
- [ ] Current password input
- [ ] New password input dengan strength meter
- [ ] Confirm password
- [ ] Password policy requirements display
- [ ] Password expiry warning
- [ ] Reset expired password flow
- [ ] Success/error feedback

### 1.5 Role-Based Access Control (RBAC)
- [ ] Route protection berdasarkan role
- [ ] Menu/sidebar visibility berdasarkan permissions
- [ ] Button/action visibility berdasarkan permissions
- [ ] Feature flags integration (`/settings/features`)
- [ ] FeatureGuard component
- [ ] Permission-based API call handling
- [ ] Unauthorized page (403)

### 1.6 Two-Factor Authentication (MFA)
- [ ] TOTP setup wizard
- [ ] QR code display untuk authenticator
- [ ] Manual key entry option
- [ ] Backup codes generation
- [ ] MFA verification on login
- [ ] Disable MFA option

---

## 2. Dashboard & Overview

### 2.1 Main Dashboard (`/dashboard`)
- [ ] Dashboard layout dengan grid system
- [ ] Drag-and-drop widget arrangement
- [ ] Widget resize functionality
- [ ] Save dashboard configuration
- [ ] Load user's saved dashboard
- [ ] Reset to default layout button
- [ ] Multiple dashboard profiles
- [ ] Dashboard sharing/cloning
- [ ] Auto-refresh toggle (interval config)

### 2.2 Dashboard Widgets — KPI/Metrics

#### Active Users Widget
- [ ] Total active users count
- [ ] Trend indicator (naik/turun/stabil)
- [ ] Mini chart sparkline (7 days)
- [ ] Click untuk navigasi ke users page
- [ ] Real-time update via WebSocket

#### Active Sessions Widget  
- [ ] Total concurrent sessions
- [ ] Session distribution by NAS
- [ ] Peak sessions indicator
- [ ] Real-time counter

#### Bandwidth/Traffic Widget
- [ ] Current throughput (in/out Mbps/Gbps)
- [ ] Peak usage indicator
- [ ] Traffic trend mini chart
- [ ] Download/Upload breakdown

#### Authentication Stats Widget
- [ ] Success rate percentage (gauge)
- [ ] Failed attempts count
- [ ] Auth method breakdown (802.1X, PAP, etc.)
- [ ] Recent failures list

#### Infrastructure Health Widget
- [ ] Total devices count
- [ ] Online/offline/degraded status
- [ ] Health percentage bar
- [ ] Service status icons (DB, Redis, RabbitMQ, Go, Rust)

### 2.3 Dashboard Widgets — Charts

#### Traffic Trend Chart
- [ ] Time series line chart (ECharts)
- [ ] Multiple data series (inbound/outbound/total)
- [ ] Zoom/pan functionality
- [ ] Date range selector
- [ ] Granularity toggle (hour/day/week)
- [ ] Export chart data

#### User Distribution Chart
- [ ] Pie/Donut chart
- [ ] By user group distribution
- [ ] By building/site location
- [ ] Interactive legend (click to toggle)

#### Top Consumers Chart
- [ ] Horizontal bar chart
- [ ] Top 10 users by bandwidth
- [ ] Click untuk detail user
- [ ] Today/Week/Month filter

#### Sessions Timeline
- [ ] Timeline visualization
- [ ] Session duration bars
- [ ] Color by status (active/closed)
- [ ] Hover for details

### 2.4 Widget Type Registry
- [ ] KPIWidget
- [ ] ChartWidget
- [ ] ListWidget
- [ ] GaugeWidget
- [ ] AlertWidget
- [ ] StatusWidget
- [ ] CustomWidget (extensible)

### 2.5 Executive Dashboard (`/executive`)
- [ ] High-level summary metrics
- [ ] Executive KPI cards
- [ ] Health Score gauge
- [ ] Trend comparison (vs yesterday/last week/last month)
- [ ] Security compliance indicator
- [ ] Export to PDF button
- [ ] Print-friendly layout

### 2.6 NOC Wall Board (`/noc`)
- [ ] Full-screen mode toggle (F11)
- [ ] Auto-refresh data (configurable interval)
- [ ] Alert ticker/scrolling banner
- [ ] AI Insights panel
- [ ] Quick actions panel
- [ ] External systems status (Zabbix, Grafana)
- [ ] SLA compliance widget
- [ ] Incident summary widget
- [ ] Dark mode optimized
- [ ] Clock display
- [ ] Network status grid

---

## 3. RADIUS User Management

### 3.1 RADIUS Users List (`/radius-users`)
- [ ] DataTable dengan server-side pagination
- [ ] Search by username
- [ ] Filter by status (active/inactive/disabled)
- [ ] Filter by group (multi-select)
- [ ] Sort by columns (username, created, last_seen)
- [ ] Bulk select users (checkbox)
- [ ] Bulk actions dropdown
- [ ] Export to CSV/Excel
- [ ] Column visibility toggle
- [ ] Row click untuk detail view

### 3.2 Create RADIUS User
- [ ] Modal/drawer form
- [ ] Username input dengan validation
- [ ] Password input dengan strength meter
- [ ] Auto-generate password button
- [ ] Group assignment (multi-select dropdown)
- [ ] Comment/description field
- [ ] Email notification option
- [ ] Expiry date picker (optional)
- [ ] Submit dengan loading state
- [ ] Success/error toast notification

### 3.3 Edit RADIUS User
- [ ] Pre-filled form dengan current data
- [ ] Password change toggle (optional, masked)
- [ ] Group modification
- [ ] Attribute editor (key-value pairs)
- [ ] Update confirmation modal
- [ ] Audit info display (created_by, updated_by, timestamps)

### 3.4 Delete RADIUS User
- [ ] Delete confirmation modal
- [ ] Display user info sebelum delete
- [ ] Active session warning
- [ ] Usage data retention notice
- [ ] Bulk delete selected

### 3.5 User Detail View
- [ ] User profile card
- [ ] Current session status
- [ ] Usage statistics (bandwidth, time)
- [ ] Quota status (if applicable)
- [ ] Session history table
- [ ] Authentication history table
- [ ] Quick actions (disconnect, reset password)
- [ ] Edit button
- [ ] Groups list with badges

### 3.6 RADIUS Groups
- [ ] Group list management
- [ ] Create group modal
- [ ] Edit group
- [ ] Delete group
- [ ] Group members count
- [ ] Associated RADIUS attributes

### 3.7 Bulk User Operations

#### CSV Import
- [ ] Upload file selector (drag & drop)
- [ ] Download template button
- [ ] File validation feedback
- [ ] Preview import data table
- [ ] Validation results display (errors/warnings)
- [ ] Skip duplicates checkbox
- [ ] Import progress bar
- [ ] Results summary modal (success/failed count)
  
#### Bulk Export
- [ ] Export selected users
- [ ] Export all users (with filters)
- [ ] Choose columns to export
- [ ] CSV/XLSX format selector
- [ ] Download trigger

---

## 4. NAS (Network Access Server) Management

### 4.1 NAS Device List (`/nas`)
- [ ] DataTable dengan device list
- [ ] Status indicator (online/offline/unknown)
- [ ] Last seen timestamp
- [ ] Device type icon (router, AP, switch)
- [ ] Search/filter functionality
- [ ] Sort by columns
- [ ] Refresh all status button
- [ ] Bulk operations

### 4.2 Create NAS Device
- [ ] NAS IP address input (IPv4/IPv6 validation)
- [ ] Short name input
- [ ] Device type dropdown (mikrotik, ubiquiti, cisco, ruijie, etc.)
- [ ] Description textarea
- [ ] Shared secret input (password field, show/hide toggle)
- [ ] SNMP community (optional)
- [ ] CoA port configuration (default 3799)
- [ ] Location/site assignment

### 4.3 Edit NAS Device
- [ ] Pre-filled form
- [ ] Change secret toggle
- [ ] Test connectivity button
- [ ] Update configuration

### 4.4 Delete NAS Device
- [ ] Confirmation modal
- [ ] Show active sessions warning
- [ ] Associated data cleanup notice

### 4.5 NAS Health Monitoring
- [ ] Real-time status polling
- [ ] Latency (ping) display
- [ ] Uptime information
- [ ] Session count per NAS
- [ ] CoA connectivity test
- [ ] Health check history chart
- [ ] Sync to Zabbix button

### 4.6 Bulk NAS Import
- [ ] CSV upload interface
- [ ] Template download
- [ ] Import preview table
- [ ] Validation display
- [ ] Import results summary

---

## 5. Session Management

### 5.1 Active Sessions (`/sessions`)
- [ ] Real-time session list
- [ ] Auto-refresh toggle (5s/10s/30s/off)
- [ ] Filter by NAS IP
- [ ] Filter by username
- [ ] Search functionality
- [ ] Session duration display (live counter)
- [ ] Bandwidth usage per session (in/out bytes)
- [ ] Session count badge

### 5.2 Session Details Modal/Panel
- [ ] Session ID (Acct-Session-Id)
- [ ] Username
- [ ] NAS IP address
- [ ] Framed IP address
- [ ] MAC address (Calling-Station-Id)
- [ ] Start time
- [ ] Duration (live update)
- [ ] Bytes in/out (formatted)
- [ ] Called station ID
- [ ] Authentication method

### 5.3 Session Actions — CoA (RFC 5176)

#### Disconnect Session
- [ ] Disconnect single session button
- [ ] Bulk disconnect selected
- [ ] Confirmation modal dengan session info
- [ ] Loading state saat disconnect
- [ ] Result notification (success/failed)
- [ ] Error handling (NAS unreachable)

#### Change Bandwidth (CoA)
- [ ] Bandwidth limit form (download/upload Kbps)
- [ ] Apply to specific session
- [ ] Apply to all user sessions
- [ ] Vendor selection (MikroTik, Ubiquiti, Chillispot)
- [ ] Preview attributes before send
- [ ] Result feedback

### 5.4 Session History
- [ ] Historical sessions table
- [ ] Date range filter
- [ ] Username filter
- [ ] NAS filter
- [ ] Export functionality
- [ ] Session duration calculation
- [ ] Total bandwidth used
- [ ] Session termination cause

### 5.5 Session Statistics
- [ ] Session count by time (chart)
- [ ] Peak concurrent sessions
- [ ] Average session duration
- [ ] Top NAS by session count

---

## 6. Policy & QoS Management

### 6.1 Bandwidth Profiles (`/profiles`)
- [ ] Profile list DataTable
- [ ] Profile name
- [ ] Download limit (Kbps/Mbps)
- [ ] Upload limit (Kbps/Mbps)
- [ ] Priority level
- [ ] Burst settings (optional)
- [ ] Create new profile modal
- [ ] Edit profile
- [ ] Delete profile (with dependency check)
- [ ] Clone/duplicate profile
- [ ] Associated plans count

### 6.2 Internet Plans (`/plans`)
- [ ] Plan list table
- [ ] Plan name
- [ ] Price/billing info
- [ ] Validity period (days/hours)
- [ ] Data quota limit (GB/MB)
- [ ] Time quota limit (hours)
- [ ] Session limit
- [ ] Associated bandwidth profile link
- [ ] Create new plan
- [ ] Edit plan
- [ ] Delete plan
- [ ] Clone plan
- [ ] Usage statistics per plan

### 6.3 Policy Rules (`/policy`)
- [ ] Policy rule list
- [ ] Rule priority/order display
- [ ] Rule scope (authorization/accounting/post_auth/coa)
- [ ] Rule status toggle (enabled/disabled)
- [ ] Match conditions display
  - [ ] Time-based conditions
  - [ ] User group-based
  - [ ] Location/site-based
  - [ ] Device type-based
  - [ ] RADIUS attribute-based
- [ ] Actions display (accept/reject/redirect)
- [ ] Drag-and-drop reorder
- [ ] Create rule wizard
- [ ] Edit rule
- [ ] Delete rule
- [ ] Rule testing/simulation modal

### 6.4 Policy Objects
- [ ] Domain lists management
- [ ] IP address lists
- [ ] Object name/description
- [ ] Object entries editor
- [ ] Create/Edit/Delete objects

### 6.5 Policy Evaluation Tester
- [ ] Test context input (JSON)
- [ ] Scope selector
- [ ] Evaluate button
- [ ] Result display (decision, matched rule, actions)

### 6.6 RADIUS Attributes
- [ ] Standard attributes reference
- [ ] Vendor-specific attributes (VSA)
- [ ] Attribute value configuration
- [ ] Reply vs Check attribute editor

---

## 7. Billing & Voucher System

### 7.1 Voucher Management

#### Voucher List
- [ ] Voucher list DataTable
- [ ] Filter by batch ID
- [ ] Filter by status (generated/active/used/expired/blocked)
- [ ] Filter by plan
- [ ] Search by code
- [ ] Voucher code display (masked/unmasked toggle)
- [ ] Expiry date display
- [ ] Usage info (data used, time used)

#### Generate Vouchers
- [ ] Select internet plan dropdown
- [ ] Quantity input
- [ ] Code prefix input
- [ ] Generate button
- [ ] Bulk generation (background task)
- [ ] Progress indicator
- [ ] Results summary

#### Voucher Actions
- [ ] Revoke/block voucher
- [ ] Reactivate blocked voucher
- [ ] View voucher details
- [ ] Print voucher
- [ ] Download PDF batch
- [ ] Generate QR code

### 7.2 Voucher Templates
- [ ] Template list
- [ ] Create template
- [ ] Template preview
- [ ] PDF layout customization
- [ ] Logo upload
- [ ] Terms & conditions text

### 7.3 Voucher QR Codes
- [ ] QR code generation per voucher
- [ ] QR code size option
- [ ] Download QR image
- [ ] Batch QR generation

### 7.4 Quota Management
- [ ] Check voucher quota status
- [ ] Data usage vs limit progress
- [ ] Time usage vs limit progress
- [ ] Daily usage tracking
- [ ] Expiration countdown
- [ ] User usage summary

### 7.5 Voucher Batches
- [ ] Batch list
- [ ] Batch details (voucher count, status breakdown)
- [ ] Download batch PDF
- [ ] Export batch to CSV

---

## 8. Analytics & Reporting

### 8.1 Analytics Dashboard (`/analytics`)
- [ ] Date range picker
- [ ] Multiple metric views
- [ ] Chart type selector
- [ ] Data grouping options
- [ ] Compare periods (WoW, MoM)
- [ ] Export data

### 8.2 Traffic Analytics

#### Traffic Trend
- [ ] Line chart time series
- [ ] Hour/day/week/month granularity
- [ ] Inbound/Outbound/Total toggle
- [ ] Peak usage highlight
- [ ] Zoom & pan

#### Top Websites/Domains
- [ ] Ranked bar chart (DNS logging)
- [ ] Category grouping
- [ ] Unique users count per domain
- [ ] Click for detailed breakdown
- [ ] Block action (integration)

#### Protocol Distribution
- [ ] Pie/Donut chart
- [ ] HTTP/HTTPS/DNS/SSH/Other
- [ ] Click for details
- [ ] Byte/packet count toggle

### 8.3 User Analytics

#### User Activity Heatmap
- [ ] Calendar heatmap view (github style)
- [ ] Hour-by-day heatmap matrix
- [ ] Peak usage identification
- [ ] Click for daily breakdown

#### User Ranking
- [ ] Top users by bandwidth
- [ ] Top users by session time
- [ ] Top users by session count
- [ ] User growth trend chart

#### User Distribution
- [ ] By academic unit/department
- [ ] By building/site
- [ ] By user type (student/staff/guest)
- [ ] Treemap visualization

#### Top Talkers Detail
- [ ] Primary Application detection
- [ ] MAC address resolution
- [ ] Total bytes transferred
- [ ] User correlation

### 8.4 Hierarchical Analytics (Pyramid Drill-Down)
- [ ] Site-level usage overview
- [ ] Floor-by-floor breakdown
- [ ] Room-level details
- [ ] Device-level metrics
- [ ] Breadcrumb navigation

### 8.5 Anomaly Detection (ML)

#### Traffic Anomalies
- [ ] Anomaly alert list with severity
- [ ] Z-Score based detection results
- [ ] User anomaly details modal
- [ ] Historical baseline comparison
- [ ] Acknowledge anomaly button
- [ ] Mark as false positive

#### Device Anomalies
- [ ] Abnormal bandwidth patterns
- [ ] Speed anomaly charts
- [ ] MAC address spoofing alerts
- [ ] Vendor mismatch warnings

#### Anomaly Trend Chart
- [ ] Time series of anomaly count
- [ ] Severity distribution
- [ ] Top anomaly types

### 8.6 Prediction & Forecasting (Rust Engine)
- [ ] Capacity planning forecast
- [ ] Usage prediction charts (next 7/30 days)
- [ ] Holt-Winters prediction visualization
- [ ] Prediction confidence score display
- [ ] Trend analysis (Level/Trend/Seasonality components)
- [ ] Peak prediction alerts

### 8.7 Report Generation

#### Scheduled Reports
- [ ] Create report schedule
- [ ] Frequency options (daily/weekly/monthly)
- [ ] Email recipients list
- [ ] Report template selection
- [ ] Enable/disable schedule

#### On-Demand Reports (PDF)
- [ ] Generate report button
- [ ] Report types:
  - [ ] User Activity Report (Top users, sessions, duration)
  - [ ] Executive Network Report (Health score, traffic trend, security limit)
  - [ ] Security Compliance Report
- [ ] Date range selection
- [ ] Preview report modal
- [ ] Download PDF (WeasyPrint generated)
- [ ] Email report directly

---

## 9. Topology & Infrastructure

### 9.1 Network Topology Visualization (`/topology`)
- [ ] Interactive network graph (ECharts/D3)
- [ ] Node representation (switches, APs, routers, servers)
- [ ] Link/connection visualization
- [ ] Zoom/pan controls
- [ ] Node click for details panel
- [ ] Link status colors (up/down/degraded)
- [ ] Search node
- [ ] Filter by device type
- [ ] Auto-layout algorithms (force, hierarchy)
- [ ] Manual node positioning
- [ ] Save topology layout
- [ ] Full-screen mode

### 9.2 Enhanced Topology
- [ ] Zabbix real-time status overlay
- [ ] AI risk scores per node
- [ ] Asset inventory integration
- [ ] Traffic flow visualization

### 9.3 Network Map (`/network-map`)
- [ ] Geographic map view
- [ ] Building markers
- [ ] Device location pins
- [ ] Cluster grouping
- [ ] Usage heatmap overlay
- [ ] Floor plan support (upload)

### 9.4 Infrastructure Management (`/infrastructure`)

#### Buildings/Sites Management
- [ ] Site list DataTable
- [ ] Create/Edit/Delete site
- [ ] Site name, address, coordinates
- [ ] Floors per site
- [ ] Rooms per floor
- [ ] Associated devices count

#### Rooms Management
- [ ] Room list
- [ ] Filter by site/floor
- [ ] Create/Edit/Delete room
- [ ] Room capacity
- [ ] Associated NAS devices

#### Racks Management
- [ ] Rack list
- [ ] Rack location
- [ ] Unit count
- [ ] Create/Edit/Delete rack

### 9.5 Location Dashboard
- [ ] Active users per site
- [ ] Top rooms by occupancy
- [ ] Site usage comparison chart

### 9.6 Device Discovery (`/discovery`)
- [ ] Network discovery scan trigger
- [ ] SNMP discovery configuration
- [ ] Discovery results list
- [ ] Add discovered devices to NAS
- [ ] Scheduled discovery

---

## 10. Monitoring & Observability

### 10.1 Monitoring Dashboard (`/monitoring`)
- [ ] System health overview cards
- [ ] Service status grid
- [ ] Performance metrics
- [ ] Alert summary widget

### 10.2 Zabbix Integration (`/zabbix`)

#### Zabbix Dashboard
- [ ] Zabbix connection status
- [ ] Dashboard summary (hosts, problems)
- [ ] Host groups list
- [ ] Templates list

#### Hosts
- [ ] Host list from Zabbix
- [ ] Host status (monitored/unmonitored)
- [ ] Host availability
- [ ] Host details panel
- [ ] Enable/disable monitoring toggle

#### Problems/Triggers
- [ ] Active problems list
- [ ] Severity filtering (0-5)
- [ ] Problem details modal
- [ ] Acknowledge problem (with message)
- [ ] Close problem
- [ ] Problem history

#### Metrics & Graphs
- [ ] Host metric history charts
- [ ] CPU/Memory/Network graphs
- [ ] Custom item key selection
- [ ] Time range picker
- [ ] Trend data (hourly/daily)

#### Zabbix Maps
- [ ] List available maps
- [ ] Map topology visualization
- [ ] Map elements with host status
- [ ] Links between elements

#### Honeycomb View
- [ ] Host status grid
- [ ] Color-coded by metric
- [ ] Grouped by host group

### 10.3 Alert Management
- [ ] Active alerts list
- [ ] Alert severity badges
- [ ] Filter by severity/host/status
- [ ] Acknowledge alert
- [ ] Resolve alert manually
- [ ] Alert history
- [ ] Notification rules configuration

### 10.4 External Systems Status
- [ ] Grafana panel embed
- [ ] Zabbix embed frame
- [ ] RabbitMQ management embed

### 10.5 Zabbix Webhook Receiver
- [ ] Webhook configuration display
- [ ] Recent webhook events log
- [ ] Webhook secret management

### 10.6 NAS → Zabbix Sync
- [ ] Trigger sync button
- [ ] Sync status display
- [ ] Last sync timestamp
- [ ] Sync results (created/updated/failed)

### 10.7 Webhook Integrations (`/integrations`)
- [ ] Webhook receiver status
- [ ] Generic webhook payload viewer
- [ ] Source filter (Zabbix, Slack, Scripts)
- [ ] Recent events log
- [ ] Webhook secret management

---

## 11. Automation & Workflows

### 11.1 Automation Dashboard (`/automation`)
- [ ] Automation overview stats
- [ ] Active automations count
- [ ] Recent execution history
- [ ] Quick action buttons

### 11.2 Config Templates
- [ ] Template list
- [ ] Template name/description
- [ ] Template content editor (syntax highlighting)
- [ ] Variables/placeholders
- [ ] Template versioning
- [ ] Create/Edit/Delete template

### 11.3 Config Management (Snapshots)
- [ ] Config snapshot list (Running vs Startup)
- [ ] Snapshot content viewer
- [ ] Version history timeline
- [ ] Config diff viewer (Side-by-side)
- [ ] Restore from snapshot
- [ ] Snapshot download
- [ ] Created by/Timestamp tracking

### 11.4 Config Deployment
- [ ] Select template
- [ ] Select target devices
- [ ] Variable substitution form
- [ ] Dry run mode
- [ ] Deploy button
- [ ] Deployment status/result

### 11.4 Nornir Network Automation

#### Device Backup
- [ ] Single device backup form
- [ ] Batch backup (by group/vendor)
- [ ] Backup progress indicator
- [ ] Backup result display (config preview)
- [ ] Backup history

#### Run Command
- [ ] Device selector
- [ ] Command input (with validation)
- [ ] Execute button
- [ ] Output display (terminal style)
- [ ] Command history

#### Push Config
- [ ] Device selector
- [ ] Config editor (multi-line)
- [ ] Dry run toggle (default: true)
- [ ] Push button
- [ ] Diff display
- [ ] Result feedback

### 11.5 Supported Vendors
- [ ] Vendor list display
- [ ] NAPALM/Netmiko drivers info
- [ ] Connection type per vendor

### 11.6 Zero-Touch Provisioning (ZTP)
- [ ] ZTP templates
- [ ] Device auto-provision events
- [ ] Provisioning status log
- [ ] ZTP configuration

### 11.7 Scheduled Tasks
- [ ] Task list (TaskIQ jobs)
- [ ] Task schedule (cron)
- [ ] Manual trigger button
- [ ] Task execution history

---

## 12. AI & Intelligence

### 12.1 AI Insights (`/ai`)
- [ ] AI recommendations panel
- [ ] Insight cards with icons
- [ ] Confidence scores display
- [ ] Apply recommendation button
- [ ] Dismiss insight
- [ ] Insight history log

#### AI Reasoning Engine
- [ ] Signal correlation view (Zabbix + Radius)
- [ ] Root cause analysis candidates
- [ ] Contributing signals list
- [ ] Recommended actions (e.g., "Check AP Access Port")
- [ ] Evidence/Hypothesis visualization

#### Security Early Warning
- [ ] Port scan alerts
- [ ] Traffic spike warnings
- [ ] Auth failure anomalies
- [ ] New device detection alerts
- [ ] Active threat risk score

### 12.2 Predictive Analytics
- [ ] Capacity planning forecast charts
- [ ] Usage prediction (next 7/30 days)
- [ ] Trend forecasting
- [ ] Anomaly prediction alerts

### 12.3 Smart Suggestions
- [ ] Network optimization tips
- [ ] Security recommendations
- [ ] Performance improvement tips
- [ ] Configuration suggestions

### 12.4 MAC Vendor Lookup
- [ ] OUI database integration
- [ ] Auto vendor identification
- [ ] Spoofing detection alerts

---

## 13. Hotspot & Captive Portal

### 13.1 OAuth Identity Management
- [ ] OAuth identity list
- [ ] Filter by provider (Google, Microsoft, etc.)
- [ ] Identity status (active/inactive)
- [ ] Create identity manually
- [ ] Deactivate identity
- [ ] View devices per identity

### 13.2 Captive Portal (`/portal`)
- [ ] Portal login page
- [ ] Social login buttons (Google, etc.)
- [ ] Terms acceptance checkbox
- [ ] Voucher code input
- [ ] Self-registration form
- [ ] Password reset flow

### 13.3 Device Management (Hotspot)
- [ ] User devices list
- [ ] MAC address display
- [ ] Device name/type
- [ ] Status (active/blocked)
- [ ] Auto-login toggle
- [ ] Last seen timestamp
- [ ] Register new device
- [ ] Remove device

### 13.4 Auth Events History
- [ ] Authentication event log
- [ ] Filter by username
- [ ] Event type (success/failure)
- [ ] Timestamp
- [ ] Device info

### 13.5 WiFi Events
- [ ] Event list
- [ ] Create event
- [ ] Event vouchers generation
- [ ] Event duration

### 13.6 GDPR Compliance
- [ ] User data deletion request
- [ ] Consent management
- [ ] Data export request
- [ ] Privacy notice display

### 13.7 Guest Access Management
- [ ] Guest user provisioning
- [ ] Self-registration settings
- [ ] Approval workflow (optional)
- [ ] Guest validity period

---

## 14. IPAM (IP Address Management)

### 14.1 VLAN Management (`/ipam`)
- [ ] VLAN list DataTable
- [ ] Filter by site
- [ ] Filter by category
- [ ] VLAN ID display
- [ ] VLAN name
- [ ] Category badge
- [ ] Tags display
- [ ] Create new VLAN
- [ ] Edit VLAN
- [ ] Delete VLAN (soft/hard)
- [ ] Associated subnets

### 14.2 VLAN Categories
- [ ] Management VLAN
- [ ] User VLAN
- [ ] Server VLAN
- [ ] IoT VLAN
- [ ] Guest VLAN
- [ ] Other

### 14.3 Subnet Management
- [ ] Subnet list
- [ ] Subnet CIDR display
- [ ] Gateway
- [ ] Utilization progress bar
- [ ] Create/Edit/Delete subnet

### 14.4 IP Allocation
- [ ] Allocated IPs view
- [ ] Get next available IP
- [ ] Static reservations
- [ ] Release IP
- [ ] IP search by address
- [ ] Allocation history

### 14.5 DHCP Integration (View)
- [ ] DHCP scope information
- [ ] Lease table view
- [ ] Reservation management

---

## 15. Academic Integration

### 15.1 Academic Dashboard (`/academic`)
- [ ] Student data sync status
- [ ] Staff data sync status
- [ ] Last sync timestamp
- [ ] Sync errors/warnings
- [ ] Current Academic Year/Semester display

### 15.2 Department/Faculty Mapping
- [ ] Department list
- [ ] Map to RADIUS groups
- [ ] Auto-provisioning rules

### 15.3 Academic Period Management
- [ ] List Academic Years
- [ ] Create Academic Year
- [ ] List Semesters
- [ ] Create Semester
- [ ] Set active semester

### 15.4 User Provisioning
- [ ] Auto-provision from SIA/LDAP
- [ ] Manual user import
- [ ] Sync history log
- [ ] Provisioning rules editor

### 15.5 Exam Mode Management
- [ ] Exam schedule list
- [ ] Create exam schedule
- [ ] Toggle "Exam Mode" (restrict access)
- [ ] Exam specific policy application
- [ ] Affected APs/Locations selector

### 15.6 Graduate Management (Deactivation)
- [ ] Deactivation rules list
- [ ] Create rule (Target Batch Year)
- [ ] Preview affected users (Dry run)
- [ ] Execute deactivation (Live)
- [ ] Scheduled execution date
- [ ] Execution history/logs

### 15.7 Academic Holidays
- [ ] Holiday calendar view/list
- [ ] Create/Edit/Delete holiday
- [ ] Holiday specific policy overrides

---

## 16. Audit & Compliance

### 16.1 Audit Logs (`/audit`)
- [ ] Comprehensive audit log table
- [ ] Timestamp column
- [ ] User/actor column
- [ ] Action type column (CREATE/UPDATE/DELETE)
- [ ] Entity type column
- [ ] Resource ID
- [ ] Changes/details JSON viewer
- [ ] Severity badge
- [ ] Filter by action type
- [ ] Filter by user
- [ ] Date range filter
- [ ] Search functionality
- [ ] Export audit logs (CSV)

### 16.2 Audit Log Details
- [ ] Before/After diff view
- [ ] Actor IP address
- [ ] User agent
- [ ] Request details

### 16.3 IP Access Control Rules
- [ ] IP whitelist management
- [ ] IP blacklist management
- [ ] CIDR range support
- [ ] Rule description
- [ ] Apply to role option
- [ ] Create/Delete rule
- [ ] Rule status toggle

### 16.4 Rate Limiting Status
- [ ] Check user rate limit
- [ ] Check IP rate limit
- [ ] Current limit status display

### 16.5 Compliance Reports
- [ ] GDPR compliance checker
- [ ] Data retention status
- [ ] Privacy settings compliance
- [ ] OWASP checklist
- [ ] Export compliance report

---

## 17. Export & Reports

### 17.1 User Export
- [ ] Export RADIUS users (CSV/XLSX)
- [ ] Password masking
- [ ] Column selection
- [ ] Limit configuration

### 17.2 Session Export
- [ ] Export sessions (CSV/XLSX)
- [ ] Active only filter
- [ ] Date range
- [ ] Format selection

### 17.3 Voucher Export
- [ ] Export vouchers (CSV/XLSX)
- [ ] Filter by batch
- [ ] Filter by status
- [ ] Format selection

### 17.4 Device Export
- [ ] Export NAS devices (CSV/XLSX)
- [ ] Secret masking
- [ ] Format selection

### 17.5 PDF Reports
- [ ] Executive summary PDF
- [ ] Usage report PDF
- [ ] Voucher batch PDF
- [ ] Custom report PDF

---

## 18. Settings & Configuration

### 18.1 General Settings (`/settings`)
- [ ] Application name/branding
- [ ] Logo upload
- [ ] Favicon upload
- [ ] Theme selection
- [ ] Default language
- [ ] Timezone configuration
- [ ] Date/time format

### 18.2 User Profile (`/profile`)
- [ ] View profile info
- [ ] Edit display name
- [ ] Change email
- [ ] Avatar upload
- [ ] API tokens management

### 18.3 Admin User Management (`/users`)
- [ ] Admin user list
- [ ] Create admin user
- [ ] Edit user (role, status)
- [ ] Delete user
- [ ] Role assignment dropdown
- [ ] Status toggle (active/inactive)
- [ ] Last login display

### 18.4 Role Management (`/settings/roles`)
- [ ] Role list
- [ ] Create custom role
- [ ] Edit role permissions
- [ ] Delete role (if no users)
- [ ] Permission matrix view
- [ ] Clone role

### 18.5 Privacy Settings (`/settings/privacy`)
- [ ] PII retention period (days)
- [ ] Anonymization settings
- [ ] Data cleanup schedule
- [ ] Consent requirements
- [ ] GDPR tools access

### 18.6 Feature Flags (`/settings/features`)
- [ ] Feature toggle list
- [ ] Enable/disable features
- [ ] Feature description
- [ ] Dependency warnings

### 18.7 Integration Settings
- [ ] LDAP/AD configuration
- [ ] SAML IdP configuration
- [ ] Zabbix API settings
- [ ] RabbitMQ settings
- [ ] External API keys

### 18.8 Email/SMTP Settings
- [ ] SMTP server configuration
- [ ] From address
- [ ] Test email button

### 18.9 Backup & Restore
- [ ] Database backup trigger
- [ ] Backup schedule
- [ ] Restore from backup
- [ ] Backup history

---

## 19. UI Components (Reusable)

### 19.1 Core Input Components
- [ ] **Button** (primary, secondary, danger, ghost, outline, loading)
- [ ] **EnhancedButton** (with icons, loading states)
- [ ] **Input** (text, password, email, number, search)
- [ ] **Select/Dropdown** (single, multi, searchable)
- [ ] **Checkbox** 
- [ ] **Radio** groups
- [ ] **Switch/Toggle**
- [ ] **Textarea**
- [ ] **DatePicker**
- [ ] **DateRangePicker**

### 19.2 Data Display Components
- [ ] **DataTable**
  - [ ] Server-side pagination
  - [ ] Client-side sorting
  - [ ] Column filtering
  - [ ] Column visibility toggle
  - [ ] Row selection (single/multi)
  - [ ] Bulk actions toolbar
  - [ ] Export buttons
  - [ ] Loading skeleton
  - [ ] Empty state
  - [ ] Row expansion
  
- [ ] **Card** (basic, glass, bento)
- [ ] **GlassCard** (glassmorphism)
- [ ] **BentoGrid** layout
- [ ] **Badge** (severity colors, sizes)
- [ ] **StatusBadge**
- [ ] **SeverityBadge**
- [ ] **Tooltip**
- [ ] **Modal/Dialog** (sizes, closeable)
- [ ] **Drawer/Slide-over**
- [ ] **Tabs** (horizontal/vertical)
- [ ] **Accordion/Collapse**

### 19.3 Feedback Components
- [ ] **Toast/Notification**
  - [ ] Success, error, warning, info variants
  - [ ] Auto-dismiss timer
  - [ ] Action buttons
  - [ ] Stack multiple toasts
  - [ ] Position options
  
- [ ] **Progress** bar (determinate/indeterminate)
- [ ] **Skeleton** loader (various shapes)
- [ ] **EmptyState** (icon, message, action)
- [ ] **ErrorBoundary**
- [ ] **Loading spinner**

### 19.4 Navigation Components
- [ ] **Sidebar** (collapsible, multi-level)
- [ ] **SidebarItem** (icon, label, badge, active state)
- [ ] **Header/Navbar**
- [ ] **Breadcrumb**
- [ ] **CommandMenu** (Ctrl+K)

### 19.5 Search & Filter
- [ ] **SearchFilter** component
- [ ] Advanced filter builder
- [ ] Filter presets

### 19.6 Charts & Visualization (ECharts)
- [ ] **LineChart** (time series, multiple series)
- [ ] **BarChart** (vertical, horizontal, stacked)
- [ ] **PieChart** / **DonutChart**
- [ ] **AreaChart**
- [ ] **GaugeChart** (KPI display)
- [ ] **RadarChart**
- [ ] **HeatmapWidget** (calendar, matrix)
- [ ] **TreeMapChart**
- [ ] **SankeyChart** (flow visualization)
- [ ] **SunburstChart** (hierarchical)
- [ ] **NetworkGraph** (topology)
- [ ] **TimelineChart**
- [ ] **CalendarHeatmap**
- [ ] **LiquidFillChart** (gauge)
- [ ] **BarRaceChart** (animated ranking)

### 19.7 Widget Components
- [ ] **KPIWidget**
- [ ] **EnhancedKPIWidget**
- [ ] **MetricCard**
- [ ] **EnhancedStatCard**
- [ ] **ChartWidget**
- [ ] **ListWidget**
- [ ] **SmartGraph**
- [ ] **TrendForecastWidget**
- [ ] **AnomalyAlertWidget**
- [ ] **TopWebsitesWidget**
- [ ] **SystemAutomationWidget**
- [ ] **ActionCenter**
- [ ] **WidgetSelector**
- [ ] **WidgetSettingsPanel**

### 19.8 Specialized Components
- [ ] **GrafanaPanel** embed
- [ ] **ZabbixDashboard** embed
- [ ] **ZabbixWidgets**
- [ ] **GrafanaWidgets**
- [ ] **NetworkTopology** (graph)
- [ ] **AuditInfo** display
- [ ] **SemanticStatus** (smart status display)
- [ ] **EngineStatsWidget** (Go/Rust status)
- [ ] **ThroughputWidget**
- [ ] **ResourceTrendWidget**
- [ ] **HexStat** (hexagonal stat)

---

## 20. UX Features

### 20.1 Theme & Appearance
- [ ] Light mode
- [ ] Dark mode
- [ ] System preference detection
- [ ] Theme toggle in header
- [ ] Consistent color tokens
- [ ] CSS custom properties
- [ ] Glassmorphism effects
- [ ] Smooth transitions/animations

### 20.2 Responsiveness
- [ ] Desktop layout (1920px+)
- [ ] Laptop layout (1024-1919px)
- [ ] Tablet layout (768-1023px)
- [ ] Mobile layout (<768px)
- [ ] Touch-friendly controls
- [ ] Hamburger menu (mobile)

### 20.3 Accessibility (a11y)
- [ ] Keyboard navigation
- [ ] Tab order
- [ ] Screen reader support (ARIA)
- [ ] ARIA labels on interactive elements
- [ ] Focus indicators (ring)
- [ ] Color contrast compliance (WCAG AA)
- [ ] Skip to content link
- [ ] Reduced motion support

### 20.4 Performance
- [ ] Code splitting/lazy loading (React lazy & Suspense)
- [ ] Image optimization (Standard img with size attributes)
- [ ] Virtual scrolling for large lists
- [ ] Debounced search inputs
- [ ] Memoized components (React.memo)
- [ ] SWR caching
- [ ] Service worker (PWA)

### 20.5 Internationalization (i18n)
- [ ] Bahasa Indonesia
- [ ] English
- [ ] Language switcher
- [ ] Number formatting (locale)
- [ ] Date formatting (locale)

### 20.6 Error Handling
- [ ] Global error boundary
- [ ] 404 Not Found page
- [ ] 403 Forbidden page
- [ ] 500 Server Error page
- [ ] Network error handling
- [ ] Retry mechanisms
- [ ] Offline indicator

---

## 21. Notifications & Alerts

### 21.1 Notification Center
- [ ] Notification dropdown in header
- [ ] Unread count badge
- [ ] Mark as read (single)
- [ ] Mark all as read
- [ ] Notification categories/filters
- [ ] Click to view detail/navigate
- [ ] Delete notification
- [ ] Load more / pagination

### 21.2 Real-time Notifications
- [ ] WebSocket connection
- [ ] Browser push notifications
- [ ] Alert sound toggle (optional)
- [ ] Desktop notifications permission
- [ ] Background tab notifications

### 21.3 Incident Banner
- [ ] Global incident alert banner (top of page)
- [ ] Severity-based styling
- [ ] Dismiss option
- [ ] Link to incident detail
- [ ] Auto-refresh for updates

### 21.4 Toast Notifications
- [ ] Success toast
- [ ] Error toast
- [ ] Warning toast
- [ ] Info toast
- [ ] Custom duration
- [ ] Action button in toast

---

## 22. Search & Navigation

### 22.1 Global Search (Command Menu)
- [ ] Command palette (Cmd+K / Ctrl+K)
- [ ] Search across all entities
- [ ] Quick navigation to pages
- [ ] Recent searches history
- [ ] Search suggestions
- [ ] Keyboard shortcuts list
- [ ] Quick actions

### 22.2 Contextual Search
- [ ] Search within current table
- [ ] Filter presets (save/load)
- [ ] Advanced filter builder UI
- [ ] Clear all filters button
- [ ] Filter count badge

### 22.3 Breadcrumb Navigation
- [ ] Dynamic breadcrumbs
- [ ] Clickable path segments
- [ ] Current page indicator

---

## 23. Engine Status Monitoring

### 23.1 Infrastructure Status Widget
- [ ] PostgreSQL/TimescaleDB status
- [ ] Redis status (connected, memory, keys)
- [ ] RabbitMQ status (connections, queues, messages)
- [ ] Go Engine health (latency, version)
- [ ] Rust Engine health (latency, version)
- [ ] Zabbix API health
- [ ] Overall health indicator

### 23.2 Go Engine Details
- [ ] SNMP polling status
- [ ] CoA service status
- [ ] ZTP status
- [ ] Discovery last run
- [ ] Active tasks count

### 23.3 Rust Engine Details
- [ ] NetFlow/IPFIX ingestion rate
- [ ] sFlow processing status
- [ ] Anomaly detection running
- [ ] Queue depth
- [ ] Cache stats

### 23.4 Service Embed URLs
- [ ] Zabbix embed URL generation
- [ ] RabbitMQ management embed
- [ ] Grafana embed

---

## Legend

| Symbol | Status |
|--------|--------|
| `[ ]` | Not started |
| `[/]` | In progress |
| `[x]` | Completed |
| `[-]` | Skipped/Not applicable |

---

## Priority Guide

| Priority | Category |
|----------|----------|
| 🔴 **P0 - Critical** | Login, Dashboard KPIs, RADIUS Users CRUD, Sessions, NAS CRUD |
| 🟠 **P1 - High** | Policy, Billing, Analytics, Export, Audit |
| 🟡 **P2 - Medium** | Topology, Automation, IPAM, Hotspot, Settings |
| 🟢 **P3 - Low** | AI, Academic, Advanced Charts, i18n |

---

## Tech Stack Reference

| Layer | Technology |
|-------|------------|
| Frontend | Vite 8 + React 19, TypeScript |
| Styling | Tailwind CSS 4.x (or Vanilla CSS) |
| Charts | Apache ECharts 6.0 |
| State | React Context + TanStack Query |
| API | FastAPI REST + WebSocket |
| DB | PostgreSQL + TimescaleDB |
| Cache | Redis |
| Queue | RabbitMQ |
| Engines | Go 1.26 (eBPF/CoA), Rust 2024 (NetFlow) |
| Auth | FreeRADIUS 3.2.8 |
| Monitoring | Zabbix 7.4 |

---

*Generated: 2026-12-31*  
*Version: 2.0 (Complete Analysis)*
