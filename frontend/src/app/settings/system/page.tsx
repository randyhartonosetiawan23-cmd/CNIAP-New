"use client";

import { useEffect, useState } from "react";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { GlassCard } from "@/components/ui/GlassCard";
import { TabsRoot as Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs-radix";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPut } from "@/utils/api";
import { Loader2, Save, Server, Mail } from "lucide-react";

interface SystemSetting {
    key: string;
    value: string | boolean | number;
    group: string;
    type: string;
    description: string;
    is_secret: boolean;
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function SystemConfigPage() {
    const [activeTab, setActiveTab] = useState("smtp");

    return (
        <PageContainer>
            <div className="mb-6">
                <Link href="/settings" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-4">
                    <ArrowLeft className="w-4 h-4 mr-2" /> Back to Settings
                </Link>
                <PageHeader
                    title="System Configuration"
                    description="Manage core system integrations and settings."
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
                </TabsList>

                <TabsContent value="smtp">
                    <ConfigForm group="smtp" title="Email Settings" description="Configure SMTP server for system notifications." />
                </TabsContent>

                <TabsContent value="zabbix">
                    <ConfigForm group="zabbix" title="Zabbix Integration" description="Connect to Zabbix API for infrastructure monitoring." />
                </TabsContent>
            </Tabs>
        </PageContainer>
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
        <GlassCard className="p-6 space-y-6">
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
        </GlassCard>
    );
}
