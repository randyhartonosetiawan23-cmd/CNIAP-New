// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Render the shared loading skeleton during lazy route transitions.
// REASON  : A null Suspense fallback left every route transition visually blank while the page chunk loaded.
// IMPACT  : Routed frontend loading presentation only; route targets and data contracts are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

// [DATE: 2026-08-17] engineer@sistem.id
// CHANGE  : Removed obsolete captive portal routes (/portal, /portal/register, /portal/reset) and PortalLayout.
// REASON  : Captive portal is handled by internal device firmware (e.g. MikroTik hotspot).
// IMPACT  : Frontend route registry size and bundle cleanup.
// REF     : PORTAL-DEPRECATION-2026-08-17

// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added React Router compatibility aliases for retired RADIUS, billing, and hotspot paths.
// REASON  : Preserve bookmarked and externally linked URLs after the Vite route consolidation.
// IMPACT  : Frontend client-side routing and backward-compatible navigation; canonical routes remain unchanged.
// REF     : CNIAP-0155

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Register the existing router-bandwidth monitoring page.
// REASON  : Direct navigation previously fell through to Not Found despite the page being shipped.
// IMPACT  : Adds /monitoring/router-bandwidth to the frontend route contract.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import Loading from "@/app/loading";
import { RootLayout } from "@/layouts/RootLayout";
import { RadiusSessionsLayout } from "@/layouts/RadiusSessionsLayout";

const HomePage = lazy(() => import("@/app/page"));
const NotFoundPage = lazy(() => import("@/app/not-found"));
const LoginPage = lazy(() => import("@/app/login/page"));

const WidgetshowcasePage = lazy(() => import("@/app/(dashboard)/widget-showcase/page"));
const AcademicPage = lazy(() => import("@/app/academic/page"));
const AiPage = lazy(() => import("@/app/ai/page"));
const AlertsPage = lazy(() => import("@/app/alerts/page"));
const AnalyticsFlowsPage = lazy(() => import("@/app/analytics/flows/page"));
const AnalyticsPage = lazy(() => import("@/app/analytics/page"));
const AnalyticsReportsPage = lazy(() => import("@/app/analytics/reports/page"));
const AssetsPage = lazy(() => import("@/app/assets/page"));
const AuditPage = lazy(() => import("@/app/audit/page"));
const AuthForcepasswordchangePage = lazy(() => import("@/app/auth/force-password-change/page"));
const AutomationAnsiblePage = lazy(() => import("@/app/automation/ansible/page"));
const AutomationCompliancePage = lazy(() => import("@/app/automation/compliance/page"));
const AutomationPage = lazy(() => import("@/app/automation/page"));
const AutomationRollbackPage = lazy(() => import("@/app/automation/rollback/page"));
const AutomationTemplatesPage = lazy(() => import("@/app/automation/templates/page"));
const AutomationZtpPage = lazy(() => import("@/app/automation/ztp/page"));
const BillingIdentitiesIdPage = lazy(() => import("@/app/billing/identities/[id]/page"));
const BillingPage = lazy(() => import("@/app/billing/page"));
const BillingPlansInternetPage = lazy(() => import("@/app/billing/plans/internet/page"));
const BillingVouchersPage = lazy(() => import("@/app/billing/vouchers/page"));
const CredentialsPage = lazy(() => import("@/app/credentials/page"));
const DashboardConfigdemoPage = lazy(() => import("@/app/dashboard/config-demo/page"));
const DashboardPage = lazy(() => import("@/app/dashboard/page"));
const DashboardShowcaseEnhancedPage = lazy(() => import("@/app/dashboard/showcase/enhanced/page"));
const DashboardShowcasePage = lazy(() => import("@/app/dashboard/showcase/page"));
const DiscoveryPage = lazy(() => import("@/app/discovery/page"));
const ExecutivePage = lazy(() => import("@/app/executive/page"));
const InfrastructureDeviceaccessPage = lazy(() => import("@/app/infrastructure/device-access/page"));
const InfrastructurePage = lazy(() => import("@/app/infrastructure/page"));
const InfrastructureStatusPage = lazy(() => import("@/app/infrastructure/status/page"));
const InfrastructureToolsPage = lazy(() => import("@/app/infrastructure/tools/page"));
const InfrastructureZabbixPage = lazy(() => import("@/app/infrastructure/zabbix/page"));
const IpamPage = lazy(() => import("@/app/ipam/page"));
const IpamSubnetsIdPage = lazy(() => import("@/app/ipam/subnets/[id]/page"));
const IpamSubnetsNewPage = lazy(() => import("@/app/ipam/subnets/new/page"));
const MonitoringPage = lazy(() => import("@/app/monitoring/page"));
const MonitoringRouterBandwidthPage = lazy(() => import("@/app/monitoring/router-bandwidth/page"));
const NetworkmapPage = lazy(() => import("@/app/network-map/page"));
const NocPage = lazy(() => import("@/app/noc/page"));
const NocWallboardPage = lazy(() => import("@/app/noc/wallboard/page"));
const PolicyPage = lazy(() => import("@/app/policy/page"));
const PrivacyPage = lazy(() => import("@/app/privacy/page"));
const ProfilePage = lazy(() => import("@/app/profile/page"));
const RadiusGuestsPage = lazy(() => import("@/app/radius/guests/page"));
const RadiusNasIdPage = lazy(() => import("@/app/radius/nas/[id]/page"));
const RadiusNasPage = lazy(() => import("@/app/radius/nas/page"));
const RadiusPage = lazy(() => import("@/app/radius/page"));
const RadiusProfilesNamePage = lazy(() => import("@/app/radius/profiles/[name]/page"));
const RadiusProfilesPage = lazy(() => import("@/app/radius/profiles/page"));
const RadiusSessionsPage = lazy(() => import("@/app/radius/sessions/page"));
const RadiusUsersUsernamePage = lazy(() => import("@/app/radius/users/[username]/page"));
const RadiusUsersPage = lazy(() => import("@/app/radius/users/page"));
const SecurityPage = lazy(() => import("@/app/security/page"));
const SettingsFeaturesPage = lazy(() => import("@/app/settings/features/page"));
const SettingsGeneralPage = lazy(() => import("@/app/settings/general/page"));
const SettingsPage = lazy(() => import("@/app/settings/page"));
const SettingsPasswordPage = lazy(() => import("@/app/settings/password/page"));
const SettingsSessionsPage = lazy(() => import("@/app/settings/sessions/page"));
const SettingsSystemPage = lazy(() => import("@/app/settings/system/page"));
const TermsPage = lazy(() => import("@/app/terms/page"));
const TopologyPage = lazy(() => import("@/app/topology/page"));
const TrafficPage = lazy(() => import("@/app/traffic/page"));
const UsersImportPage = lazy(() => import("@/app/users/import/page"));
const UsersPage = lazy(() => import("@/app/users/page"));

export function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          {/* Compatibility aliases for links created before the route consolidation. */}
          <Route path="radius-dashboard" element={<Navigate to="/radius" replace />} />
          <Route path="radius-users" element={<Navigate to="/radius/users" replace />} />
          <Route path="nas" element={<Navigate to="/radius/nas" replace />} />
          <Route path="radius-profiles" element={<Navigate to="/radius/profiles" replace />} />
          <Route path="sessions" element={<Navigate to="/radius/sessions" replace />} />
           <Route path="dashboard/sessions" element={<Navigate to="/radius/sessions?view=explorer" replace />} />
           <Route path="vouchers" element={<Navigate to="/billing/vouchers" replace />} />
           <Route path="hotspot/vouchers" element={<Navigate to="/billing/vouchers" replace />} />
           <Route path="profiles" element={<Navigate to="/radius/profiles" replace />} />
          <Route path="plans" element={<Navigate to="/billing/plans/internet" replace />} />
          <Route path="zabbix" element={<Navigate to="/infrastructure/zabbix" replace />} />
          <Route path="widget-showcase" element={<WidgetshowcasePage />} />
          <Route path="academic" element={<AcademicPage />} />
          <Route path="ai" element={<AiPage />} />
          <Route path="alerts" element={<AlertsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="analytics/flows" element={<AnalyticsFlowsPage />} />
          <Route path="analytics/reports" element={<AnalyticsReportsPage />} />
          <Route path="assets" element={<AssetsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="auth/force-password-change" element={<AuthForcepasswordchangePage />} />
          <Route path="automation" element={<AutomationPage />} />
          <Route path="automation/ansible" element={<AutomationAnsiblePage />} />
          <Route path="automation/compliance" element={<AutomationCompliancePage />} />
          <Route path="automation/rollback" element={<AutomationRollbackPage />} />
          <Route path="automation/templates" element={<AutomationTemplatesPage />} />
          <Route path="automation/ztp" element={<AutomationZtpPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="billing/identities/:id" element={<BillingIdentitiesIdPage />} />
          <Route path="billing/plans/internet" element={<BillingPlansInternetPage />} />
          <Route path="billing/vouchers" element={<BillingVouchersPage />} />
          <Route path="credentials" element={<CredentialsPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="dashboard/config-demo" element={<DashboardConfigdemoPage />} />
          <Route path="dashboard/showcase" element={<DashboardShowcasePage />} />
          <Route path="dashboard/showcase/enhanced" element={<DashboardShowcaseEnhancedPage />} />
          <Route path="discovery" element={<DiscoveryPage />} />
          <Route path="executive" element={<ExecutivePage />} />
          <Route path="infrastructure" element={<InfrastructurePage />} />
          <Route path="infrastructure/device-access" element={<InfrastructureDeviceaccessPage />} />
          <Route path="infrastructure/status" element={<InfrastructureStatusPage />} />
          <Route path="infrastructure/tools" element={<InfrastructureToolsPage />} />
          <Route path="infrastructure/zabbix" element={<InfrastructureZabbixPage />} />
          <Route path="ipam" element={<IpamPage />} />
          <Route path="ipam/subnets/new" element={<IpamSubnetsNewPage />} />
          <Route path="ipam/subnets/:id" element={<IpamSubnetsIdPage />} />
          <Route path="monitoring" element={<MonitoringPage />} />
          <Route path="monitoring/router-bandwidth" element={<MonitoringRouterBandwidthPage />} />
          <Route path="network-map" element={<NetworkmapPage />} />
          <Route path="noc" element={<NocPage />} />
          <Route path="noc/wallboard" element={<NocWallboardPage />} />
          <Route path="policy" element={<PolicyPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="radius" element={<RadiusPage />} />
          <Route path="radius/guests" element={<RadiusGuestsPage />} />
          <Route path="radius/nas" element={<RadiusNasPage />} />
          <Route path="radius/nas/:id" element={<RadiusNasIdPage />} />
          <Route path="radius/profiles" element={<RadiusProfilesPage />} />
          <Route path="radius/profiles/:name" element={<RadiusProfilesNamePage />} />
          <Route path="radius/users" element={<RadiusUsersPage />} />
          <Route path="radius/users/:username" element={<RadiusUsersUsernamePage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/features" element={<SettingsFeaturesPage />} />
          <Route path="settings/general" element={<SettingsGeneralPage />} />
          <Route path="settings/password" element={<SettingsPasswordPage />} />
          <Route path="settings/sessions" element={<SettingsSessionsPage />} />
          <Route path="settings/system" element={<SettingsSystemPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="topology" element={<TopologyPage />} />
          <Route path="traffic" element={<TrafficPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="users/import" element={<UsersImportPage />} />


          <Route element={<RadiusSessionsLayout />}>
            <Route path="radius/sessions" element={<RadiusSessionsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
