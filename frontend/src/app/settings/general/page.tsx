 
"use client";

import { Card } from "@/components/ui/Card";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPut } from "@/lib/api-client";
import { ArrowLeft, Building2, Globe, Image as ImageIcon, Mail, Phone, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface GeneralSettings {
    campus_name: string;
    campus_address: string;
    admin_email: string;
    support_phone: string;
    website_url: string;
    logo_url: string;
    timezone: string;
}

export default function GeneralSettingsPage() {
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const [settings, setSettings] = useState<GeneralSettings>({
        campus_name: "",
        campus_address: "",
        admin_email: "",
        support_phone: "",
        website_url: "",
        logo_url: "",
        timezone: "Asia/Jakarta",
    });
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await apiFetch<Record<string, { value: string }>>('/system/settings/general');
                // Transform API response to local state
                const data = res || {};
                setSettings({
                    campus_name: data.campus_name?.value || '',
                    campus_address: data.campus_address?.value || '',
                    admin_email: data.admin_email?.value || '',
                    support_phone: data.support_phone?.value || '',
                    website_url: data.website_url?.value || '',
                    logo_url: data.logo_url?.value || '',
                    timezone: data.timezone?.value || 'Asia/Jakarta',
                });
            } catch {
                // Settings might not exist yet - use defaults (expected on fresh install)
            } finally {
                setIsLoading(false);
            }
        };
        fetchSettings();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            // Transform to API format
            const payload = Object.entries(settings).map(([key, value]) => ({
                key,
                value: String(value),
            }));

            await apiPut('/system/settings/general', { settings: payload });
            showSuccess("Saved", "General settings updated successfully.");
        } catch {
            showError("Failed", "Could not save settings.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleChange = (key: keyof GeneralSettings, value: string) => {
        setSettings(prev => ({ ...prev, [key]: value }));
    };

    if (isLoading) {
        return (
            <PageContainer>
                <div className="flex items-center justify-center h-64">
                    <span className="animate-pulse text-muted-foreground">Loading settings...</span>
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="General Settings"
                subtitle="Configure campus information and branding."
                actions={
                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => router.push('/settings')}>
                            <ArrowLeft className="h-4 w-4 mr-2" /> Back
                        </Button>
                        <Button onClick={handleSave} disabled={isSaving}>
                            <Save className="h-4 w-4 mr-2" /> {isSaving ? "Saving..." : "Save Changes"}
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Campus Information */}
                <Card className="space-y-6">
                    <div className="flex items-center gap-3 pb-4 border-b border-border">
                        <div className="p-2 bg-[rgba(6,182,212,0.1)] rounded-lg">
                            <Building2 className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <h3 className="font-semibold">Campus Information</h3>
                            <p className="text-sm text-muted-foreground">Basic organization details</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Campus Name</label>
                            <Input
                                placeholder="University of Example"
                                value={settings.campus_name}
                                onChange={(e) => handleChange('campus_name', e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Address</label>
                            <Input
                                placeholder="123 University Ave, City"
                                value={settings.campus_address}
                                onChange={(e) => handleChange('campus_address', e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Timezone</label>
                            <select
                                className="w-full bg-background border rounded-md px-3 py-2 text-sm"
                                value={settings.timezone}
                                onChange={(e) => handleChange('timezone', e.target.value)}
                            >
                                <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                                <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                                <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                                <option value="UTC">UTC</option>
                            </select>
                        </div>
                    </div>
                </Card>

                {/* Contact Information */}
                <Card className="space-y-6">
                    <div className="flex items-center gap-3 pb-4 border-b border-border">
                        <div className="p-2 bg-[rgba(6,182,212,0.1)] rounded-lg">
                            <Mail className="h-5 w-5 text-cyan-500" />
                        </div>
                        <div>
                            <h3 className="font-semibold">Contact Information</h3>
                            <p className="text-sm text-muted-foreground">Support and admin contacts</p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium flex items-center gap-2">
                                <Mail className="h-4 w-4 text-muted-foreground" /> Admin Email
                            </label>
                            <Input
                                type="email"
                                placeholder="admin@university.edu"
                                value={settings.admin_email}
                                onChange={(e) => handleChange('admin_email', e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium flex items-center gap-2">
                                <Phone className="h-4 w-4 text-muted-foreground" /> Support Phone
                            </label>
                            <Input
                                placeholder="+62 21 1234567"
                                value={settings.support_phone}
                                onChange={(e) => handleChange('support_phone', e.target.value)}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium flex items-center gap-2">
                                <Globe className="h-4 w-4 text-muted-foreground" /> Website URL
                            </label>
                            <Input
                                type="url"
                                placeholder="https://university.edu"
                                value={settings.website_url}
                                onChange={(e) => handleChange('website_url', e.target.value)}
                            />
                        </div>
                    </div>
                </Card>

                {/* Branding */}
                <Card className="lg:col-span-2 space-y-6">
                    <div className="flex items-center gap-3 pb-4 border-b border-border">
                        <div className="p-2 bg-purple-500/10 rounded-lg">
                            <ImageIcon className="h-5 w-5 text-purple-500" />
                        </div>
                        <div>
                            <h3 className="font-semibold">Branding</h3>
                            <p className="text-sm text-muted-foreground">Customize appearance</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Logo URL</label>
                                <Input
                                    placeholder="https://example.com/logo.png"
                                    value={settings.logo_url}
                                    onChange={(e) => handleChange('logo_url', e.target.value)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    Enter a direct URL to your logo image (PNG, SVG recommended)
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center justify-center p-8 bg-[rgba(0,0,0,0.2)] rounded-xl border border-dashed border-border">
                            {settings.logo_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={settings.logo_url}
                                    alt="Logo Preview"
                                    className="max-h-24 max-w-full object-contain"
                                    onError={(e) => {
                                        (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                />
                            ) : (
                                <div className="text-center text-muted-foreground">
                                    <span className="h-12 w-12 mx-auto mb-2 opacity-[0.3] block">📷</span>
                                    <p className="text-sm">Logo Preview</p>
                                </div>
                            )}
                        </div>
                    </div>
                </Card>
            </div>
        </PageContainer>
    );
}
