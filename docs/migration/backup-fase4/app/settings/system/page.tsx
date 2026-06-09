"use client";

import { useEffect, useState } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { TabsRoot as Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/TabsRadix";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPut } from "@/lib/api-client";
import { Loader2, Save, Server, Mail, Cpu, Activity, CreditCard, ShieldCheck } from "lucide-react";
import { NetworkTagInput } from "@/components/ui/NetworkTagInput";

interface SystemSetting {
    key: string;
    value: string | boolean | number;
    group: string;
    type: string;
    description: string;
    is_secret: boolean;
}

import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";

export default function SystemConfigPage() {
    const [activeTab, setActiveTab] = useState("smtp");

    return (
        <PageContainer>
            <div className="mb-6">
                <Link to="/settings" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-4">
                    <ArrowLeft className="w-4 h-4 mr-2" /> Back to Settings
                </Link>
                <PageHeader
                    title="System Configuration"
                    subtitle="Manage core system integrations and settings."
                />
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList>
                    <TabsTrigger value="smtp" className="flex items-center gap-2">
                        <Mail className="w-4 h-4" /> SMTP Server
                    </TabsTrigger>
                    <TabsTrigger value="zabbix" className="flex items-center gap-2">
                        <Server className="w-4 h-4" /> Zabbix Integration
                    </TabsTrigger>
                    <TabsTrigger value="rust_engine" className="flex items-center gap-2">
                        <Cpu className="w-4 h-4" /> Rust Engine
                    </TabsTrigger>
                    <TabsTrigger value="go_engine" className="flex items-center gap-2">
                        <Activity className="w-4 h-4" /> Go Engine
                    </TabsTrigger>
                    <TabsTrigger value="billing" className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4" /> Billing & Renewal
                    </TabsTrigger>
                    <TabsTrigger value="security" className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" /> Security
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="smtp">
                    <ConfigForm group="smtp" title="Email Settings" description="Configure SMTP server for system notifications." />
                </TabsContent>

                <TabsContent value="zabbix">
                    <ZabbixConfigForm />
                </TabsContent>

                <TabsContent value="rust_engine">
                    <ConfigForm group="rust_engine" title="Rust Engine Configuration" description="Configure NetFlow/sFlow collectors, anomaly detection thresholds, and traffic prediction settings." />
                </TabsContent>

                <TabsContent value="go_engine">
                    <ConfigForm group="go_engine" title="Go Engine Configuration" description="Configure SNMP polling, CoA settings, discovery parameters, and ZTP options." />
                </TabsContent>

                <TabsContent value="billing">
                    <ConfigForm group="billing" title="Billing & Auto-Renewal" description="Configure automated voucher renewal, grace periods, and financial defaults." />
                </TabsContent>

                <TabsContent value="security">
                    <SecurityConfigForm />
                </TabsContent>
            </Tabs>
        </PageContainer>
    );
}

// ─── Security Config Form ────────────────────────────────────────────────────
// [2026-05-21] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Added SecurityConfigForm component in system settings page.
// REASON  : Allow admins to configure portal IP whitelisting (ALLOWED_LOCAL_NETWORKS)
//           via UI without editing .env or restarting containers.
// IMPACT  : frontend system settings page only.
// REF     : none
function SecurityConfigForm() {
    const { showSuccess, showError } = useToast();
    const [settings, setSettings] = useState<SystemSetting[]>([]);
    const [formData, setFormData] = useState<Record<string, string | boolean | number>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await apiFetch<SystemSetting[]>('/system/settings/security');
                setSettings(res);
                const initialData: Record<string, string | boolean | number> = {};
                res.forEach(s => initialData[s.key] = s.value);
                setFormData(initialData);
            } catch (err) {
                console.error(err);
                showError("Error", "Failed to load security settings");
            } finally {
                setIsLoading(false);
            }
        };
        fetchSettings();
    }, [showError]);

    const handleChange = (key: string, value: string | boolean | number) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await apiPut('/system/settings/security', { settings: formData });
            showSuccess("Saved", "Security settings updated successfully.");
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Could not save settings";
            showError("Save Failed", message);
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return <div className="h-40 animate-pulse bg-muted/10 rounded-xl" />;

    const networkSetting = settings.find(s => s.key === 'portal_allowed_networks');
    const otherSettings = settings.filter(s => s.key !== 'portal_allowed_networks');

    return (
        <Card className="p-6 space-y-6">
            <div>
                <h3 className="text-lg font-semibold">Security Configuration</h3>
                <p className="text-sm text-muted-foreground">
                    Control session limits, lockout policies, and network access restrictions for the Captive Portal.
                </p>
            </div>

            {/* Network Whitelist — dedicated section */}
            {networkSetting && (
                <div className="space-y-3 rounded-lg border border-border bg-muted/5 p-4">
                    <div className="flex items-start gap-3">
                        <ShieldCheck className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
                        <div>
                            <Label htmlFor="portal_allowed_networks" className="text-sm font-medium">
                                Portal Allowed Networks
                            </Label>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Networks that may perform sensitive operations on the Captive Portal (e.g. password change).
                                Use <code className="bg-muted px-1 rounded text-xs">0.0.0.0/0</code> to allow all.
                                Press <kbd className="bg-muted px-1 rounded text-xs">Enter</kbd> or
                                <kbd className="bg-muted px-1 rounded text-xs ml-1">,</kbd> to add each network.
                            </p>
                        </div>
                    </div>
                    <NetworkTagInput
                        id="portal_allowed_networks"
                        value={formData['portal_allowed_networks']?.toString() ?? '0.0.0.0/0'}
                        onChange={(v) => handleChange('portal_allowed_networks', v)}
                    />
                </div>
            )}

            {/* Other security numeric settings */}
            {otherSettings.length > 0 && (
                <div className="space-y-4">
                    {otherSettings.map((setting) => (
                        <div key={setting.key} className="space-y-2">
                            <Label htmlFor={setting.key}>{setting.description || setting.key}</Label>
                            <Input
                                id={setting.key}
                                type={setting.type === 'int' ? 'number' : 'text'}
                                value={formData[setting.key]?.toString() || ''}
                                onChange={(e) => handleChange(setting.key, e.target.value)}
                            />
                        </div>
                    ))}
                </div>
            )}

            <div className="pt-4 flex justify-end">
                <Button onClick={handleSave} disabled={isSaving}>
                    {isSaving ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...</>
                    ) : (
                        <><Save className="w-4 h-4 mr-2" /> Save Changes</>
                    )}
                </Button>
            </div>
        </Card>
    );
}

// Special Zabbix Config Form with Sync functionality
function ZabbixConfigForm() {
    const { showSuccess, showError, showInfo } = useToast();
    const [settings, setSettings] = useState<SystemSetting[]>([]);
    const [formData, setFormData] = useState<Record<string, string | boolean | number>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [healthStatus, setHealthStatus] = useState<{ connected: boolean; version?: string; latency_ms?: number } | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [settingsRes, healthRes] = await Promise.all([
                    apiFetch<SystemSetting[]>('/system/settings/zabbix'),
                    apiFetch<{ connected: boolean; version?: string; latency_ms?: number }>('/zabbix/health').catch(() => null)
                ]);
                setSettings(settingsRes);
                const initialData: Record<string, string | boolean | number> = {};
                settingsRes.forEach(s => initialData[s.key] = s.value);
                setFormData(initialData);
                setHealthStatus(healthRes);
            } catch (err) {
                console.error(err);
                showError("Error", "Failed to load settings");
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, [showError]);

    const handleChange = (key: string, value: string | boolean | number) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await apiPut('/system/settings/zabbix', { settings: formData });
            showSuccess("Saved", "Zabbix settings updated successfully.");
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Could not save settings";
            showError("Save Failed", message);
        } finally {
            setIsSaving(false);
        }
    };

    const handleSync = async () => {
        setIsSyncing(true);
        showInfo("Sync Started", "Syncing NAS devices to Zabbix...");
        try {
            const result = await apiFetch<{
                status: string;
                created: number;
                updated: number;
                errors: number;
                total_nas: number;
            }>('/zabbix/sync', { method: 'POST' });

            if (result.status === 'completed') {
                showSuccess(
                    "Sync Complete",
                    `Created: ${result.created}, Updated: ${result.updated}, Errors: ${result.errors}`
                );
            } else {
                showError("Sync Failed", result.status);
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Sync failed";
            showError("Sync Error", message);
        } finally {
            setIsSyncing(false);
        }
    };

    if (isLoading) return <div className="h-40 animate-pulse bg-muted/10 rounded-xl" />;

    return (
        <Card className="p-6 space-y-6">
            <div className="flex items-start justify-between">
                <div>
                    <h3 className="text-lg font-semibold">Zabbix Integration</h3>
                    <p className="text-sm text-muted-foreground">Connect to Zabbix API for infrastructure monitoring.</p>
                </div>
                {healthStatus && (
                    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${healthStatus.connected
                            ? 'bg-[rgba(16,185,129,0.1)] text-emerald-400 border border-[rgba(16,185,129,0.2)]'
                            : 'bg-red-500/10 text-red-400 border border-red-500/20'
                        }`}>
                        <div className={`w-2 h-2 rounded-full ${healthStatus.connected ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        {healthStatus.connected ? `Connected (v${healthStatus.version})` : 'Disconnected'}
                        {healthStatus.latency_ms && <span className="text-muted-foreground ml-1">• {healthStatus.latency_ms}ms</span>}
                    </div>
                )}
            </div>

            <div className="space-y-4">
                {settings.map((setting) => (
                    <div key={setting.key} className="space-y-2">
                        <Label htmlFor={setting.key}>
                            {setting.description || setting.key}
                            {setting.type === "bool" && <span className="ml-2 text-xs text-muted-foreground">(Toggle)</span>}
                        </Label>

                        {setting.type === "bool" ? (
                            <div className="flex items-center gap-2">
                                <Switch
                                    checked={formData[setting.key] === "true" || formData[setting.key] === true}
                                    onCheckedChange={(checked) => handleChange(setting.key, checked)}
                                />
                                <span className="text-sm text-muted-foreground">
                                    {formData[setting.key] ? "Enabled" : "Disabled"}
                                </span>
                            </div>
                        ) : (
                            <Input
                                id={setting.key}
                                type={setting.is_secret ? "password" : (setting.type === "int" ? "number" : "text")}
                                value={formData[setting.key]?.toString() || ""}
                                onChange={(e) => handleChange(setting.key, e.target.value)}
                                placeholder={setting.is_secret ? "********" : ""}
                            />
                        )}
                    </div>
                ))}
            </div>

            {/* Sync Section */}
            <div className="border-t border-[rgba(255,255,255,0.1)] pt-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h4 className="text-sm font-medium">NAS → Zabbix Sync</h4>
                        <p className="text-xs text-muted-foreground">Create/update Zabbix hosts from registered NAS devices.</p>
                    </div>
                    <Button variant="outline" onClick={handleSync} disabled={isSyncing}>
                        {isSyncing ? (
                            <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Syncing...
                            </>
                        ) : (
                            <>
                                <Server className="w-4 h-4 mr-2" /> Sync Now
                            </>
                        )}
                    </Button>
                </div>
            </div>

            <div className="pt-4 flex justify-end">
                <Button onClick={handleSave} disabled={isSaving}>
                    {isSaving ? (
                        <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                        </>
                    ) : (
                        <>
                            <Save className="w-4 h-4 mr-2" /> Save Changes
                        </>
                    )}
                </Button>
            </div>
        </Card>
    );
}

function ConfigForm({ group, title, description }: { group: string, title: string, description: string }) {
    const { showSuccess, showError } = useToast();
    const [settings, setSettings] = useState<SystemSetting[]>([]);
    const [formData, setFormData] = useState<Record<string, string | boolean | number>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await apiFetch<SystemSetting[]>(`/system/settings/${group}`);
                setSettings(res);
                const initialData: Record<string, string | boolean | number> = {};
                res.forEach(s => initialData[s.key] = s.value);
                setFormData(initialData);
            } catch (err) {
                console.error(err);
                showError("Error", "Failed to load settings");
            } finally {
                setIsLoading(false);
            }
        };
        fetchSettings();
    }, [group, showError]);

    const handleChange = (key: string, value: string | boolean | number) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await apiPut(`/system/settings/${group}`, { settings: formData });
            showSuccess("Saved", "Settings updated successfully.");
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Could not save settings";
            showError("Save Failed", message);
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) return <div className="h-40 animate-pulse bg-muted/10 rounded-xl" />;

    return (
        <Card className="p-6 space-y-6">
            <div>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
            </div>

            <div className="space-y-4">
                {settings.map((setting) => (
                    <div key={setting.key} className="space-y-2">
                        <Label htmlFor={setting.key}>
                            {setting.description || setting.key}
                            {setting.type === "bool" && <span className="ml-2 text-xs text-muted-foreground">(Toggle)</span>}
                        </Label>

                        {setting.type === "bool" ? (
                            <div className="flex items-center gap-2">
                                <Switch
                                    checked={formData[setting.key] === "true" || formData[setting.key] === true}
                                    onCheckedChange={(checked) => handleChange(setting.key, checked)}
                                />
                                <span className="text-sm text-muted-foreground">
                                    {formData[setting.key] ? "Enabled" : "Disabled"}
                                </span>
                            </div>
                        ) : (
                            <Input
                                id={setting.key}
                                type={setting.is_secret ? "password" : (setting.type === "int" ? "number" : "text")}
                                value={formData[setting.key]?.toString() || ""}
                                onChange={(e) => handleChange(setting.key, e.target.value)}
                                placeholder={setting.is_secret ? "********" : ""}
                            />
                        )}
                    </div>
                ))}
            </div>

            <div className="pt-4 flex justify-end">
                <Button onClick={handleSave} disabled={isSaving}>
                    {isSaving ? (
                        <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Saving...
                        </>
                    ) : (
                        <>
                            <Save className="w-4 h-4 mr-2" /> Save Changes
                        </>
                    )}
                </Button>
            </div>
        </Card>
    );
}
