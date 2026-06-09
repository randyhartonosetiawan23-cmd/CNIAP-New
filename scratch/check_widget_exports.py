import subprocess, os

base = "/home/ict-sysadmin/cniap-project/frontend/src/components"
widgets = ["RadiusUserWidget", "ZabbixWidgetAdapter", "KPIStatWidget",
           "ResourceTrendWidget", "TopDomainsWidget", "ZabbixMapWidget",
           "SystemResourcesWidget", "NetworkTrafficWidget", "HoneycombWidget",
           "DashboardSummaryWidget", "ActiveSessionsWidget", "AlertsFeedWidget",
           "QuickStatsWidget", "BandwidthGaugeWidget", "PolicyComplianceWidget",
           "RadiusAccountingWidget", "ThreatIntelligenceWidget",
           "SystemHealthWidget", "AdminSessionsWidget"]

for widget in widgets:
    result = subprocess.run(
        ["find", base, "-name", f"{widget}.tsx", "-o", "-name", f"{widget}.ts"],
        capture_output=True, text=True
    )
    path = result.stdout.strip()
    if path:
        with open(path) as f:
            content = f.read()
        has_default = "export default" in content
        print(f"{widget}: default={has_default}")
    else:
        print(f"{widget}: NOT FOUND")
