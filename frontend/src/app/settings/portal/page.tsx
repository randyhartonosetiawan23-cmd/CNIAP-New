
"use client";

/**
 * Captive Portal Editor - Admin Configuration
 *
 * Allows administrators to customize the public portal:
 * - Logo and branding
 * - Color scheme
 * - Welcome message
 * - Terms & Conditions
 * - OAuth providers
 */

import { Card } from "@/components/ui/Card";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPut } from "@/lib/api-client";
import {
    ArrowLeft,
    Eye,
    FileText,
    Globe,
    Image as ImageIcon,
    Palette,
    RefreshCw,
    Save,
    Shield
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface PortalConfig {
    campus_name: string;
    welcome_message: string;
    logo_url: string;
    background_url: string;
    primary_color: string;
    terms_title: string;
    terms_content: string;
    terms_version: string;
    enable_voucher: boolean;
    enable_google_oauth: boolean;
    google_oauth_domain: string;
    enable_self_register: boolean;
    session_timeout_hours: number;
}

const DEFAULT_CONFIG: PortalConfig = {
    campus_name: "Campus Network",
    welcome_message: "Connect to the internet",
    logo_url: "",
    background_url: "",
    primary_color: "#06b6d4",
    terms_title: "Terms & Conditions",
    terms_content: "By using this service, you agree to the acceptable use policy...",
    terms_version: "1.0",
    enable_voucher: true,
    enable_google_oauth: false,
    google_oauth_domain: "",
    enable_self_register: true,
    session_timeout_hours: 24,
};

export default function PortalEditorPage() {
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const [config, setConfig] = useState<PortalConfig>(DEFAULT_CONFIG);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [activeTab, setActiveTab] = useState<"branding" | "auth" | "terms">("branding");

    useEffect(() => {
        const fetchConfig = async () => {
            try {
                const configData = await apiFetch<PortalConfig>('/hotspot/portal/config');
                if (configData) setConfig(configData);
            } catch {
                // Portal config might not exist yet - use defaults (expected on fresh install)
            } finally {
                setIsLoading(false);
            }
        };
        fetchConfig();
    }, []);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await apiPut('/hotspot/portal/config', config);
            showSuccess("Saved", "Portal configuration updated.");
        } catch {
            showError("Failed", "Could not save portal configuration.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleChange = <K extends keyof PortalConfig>(key: K, value: PortalConfig[K]) => {
        setConfig(prev => ({ ...prev, [key]: value }));
    };

    const handlePreview = () => {
        window.open('/portal', '_blank');
    };

    if (isLoading) {
        return (
            <PageContainer>
                <div className="flex items-center justify-center h-64">
                    <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
            </PageContainer>
        );
    }

    return (
        <PageContainer>
            <PageHeader
                title="Captive Portal Editor"
                subtitle="Customize the public login portal appearance and settings."
                actions={
                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => router.push('/settings')}>
                            <ArrowLeft className="h-4 w-4 mr-2" /> Back
                        </Button>
                        <Button variant="outline" onClick={handlePreview}>
                            <Eye className="h-4 w-4 mr-2" /> Preview
                        </Button>
                        <Button onClick={handleSave} disabled={isSaving}>
                            <Save className="h-4 w-4 mr-2" /> {isSaving ? "Saving..." : "Save"}
                        </Button>
                    </div>
                }
            />

            {/* Tabs */}
            <div className="flex gap-1 p-1 rounded-xl bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)] w-fit mb-6">
                {[
                    { id: "branding", label: "Branding", icon: Palette },
                    { id: "auth", label: "Authentication", icon: Shield },
                    { id: "terms", label: "Terms", icon: FileText },
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as typeof activeTab)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${activeTab === tab.id
                            ? "bg-primary text-white shadow-lg"
                            : "text-muted-foreground hover:text-white"
                            }`}
                    >
                        <tab.icon className="w-4 h-4" />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Branding Tab */}
            {activeTab === "branding" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card className="space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-border">
                            <div className="p-2 bg-[rgba(6,182,212,0.1)] rounded-lg">
                                <Globe className="h-5 w-5 text-cyan-500" />
                            </div>
                            <div>
                                <h3 className="font-semibold">Portal Text</h3>
                                <p className="text-sm text-muted-foreground">Customize displayed text</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Campus Name</label>
                                <Input
                                    value={config.campus_name}
                                    onChange={(e) => handleChange('campus_name', e.target.value)}
                                    placeholder="University Network"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Welcome Message</label>
                                <Input
                                    value={config.welcome_message}
                                    onChange={(e) => handleChange('welcome_message', e.target.value)}
                                    placeholder="Connect to the internet"
                                />
                            </div>
                        </div>
                    </Card>

                    <Card className="space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-border">
                            <div className="p-2 bg-purple-500/10 rounded-lg">
                                <ImageIcon className="h-5 w-5 text-purple-500" />
                            </div>
                            <div>
                                <h3 className="font-semibold">Branding Assets</h3>
                                <p className="text-sm text-muted-foreground">Logo and colors</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="block text-sm font-medium text-gray-300 mb-1">Terms &amp; Conditions URL</label>
                                <Input
                                    value={config.logo_url}
                                    onChange={(e) => handleChange('logo_url', e.target.value)}
                                    placeholder="https://example.com/logo.png"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Background Image URL</label>
                                <Input
                                    value={config.background_url}
                                    onChange={(e) => handleChange('background_url', e.target.value)}
                                    placeholder="https://example.com/bg.jpg"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Primary Color</label>
                                <div className="flex gap-2">
                                    <input
                                        type="color"
                                        value={config.primary_color}
                                        onChange={(e) => handleChange('primary_color', e.target.value)}
                                        className="w-12 h-10 rounded cursor-pointer"
                                    />
                                    <Input
                                        value={config.primary_color}
                                        onChange={(e) => handleChange('primary_color', e.target.value)}
                                        className="flex-1"
                                    />
                                </div>
                            </div>
                        </div>
                    </Card>
                </div>
            )}

            {/* Authentication Tab */}
            {activeTab === "auth" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <Card className="space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-border">
                            <div className="p-2 bg-[rgba(16,185,129,0.1)] rounded-lg">
                                <Shield className="h-5 w-5 text-emerald-500" />
                            </div>
                            <div>
                                <h3 className="font-semibold">Authentication Methods</h3>
                                <p className="text-sm text-muted-foreground">Enable/disable login options</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <label className="text-sm font-medium">Voucher Login</label>
                                    <p className="text-xs text-muted-foreground">Allow login with voucher codes</p>
                                </div>
                                <Switch
                                    checked={config.enable_voucher}
                                    onCheckedChange={(v) => handleChange('enable_voucher', v)}
                                />
                            </div>
                            <div className="flex items-center justify-between">
                                <div>
                                    <label className="text-sm font-medium">Self Registration</label>
                                    <p className="text-xs text-muted-foreground">Allow guests to create accounts</p>
                                </div>
                                <Switch
                                    checked={config.enable_self_register}
                                    onCheckedChange={(v) => handleChange('enable_self_register', v)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Session Timeout (hours)</label>
                                <Input
                                    type="number"
                                    value={config.session_timeout_hours}
                                    onChange={(e) => handleChange('session_timeout_hours', parseInt(e.target.value) || 24)}
                                />
                            </div>
                        </div>
                    </Card>

                    <Card className="space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-border">
                            <div className="p-2 bg-blue-500/10 rounded-lg">
                                <Globe className="h-5 w-5 text-blue-500" />
                            </div>
                            <div>
                                <h3 className="font-semibold">Google OAuth</h3>
                                <p className="text-sm text-muted-foreground">Single sign-on with Google</p>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <label className="text-sm font-medium">Enable Google OAuth</label>
                                    <p className="text-xs text-muted-foreground">Allow login with Google accounts</p>
                                </div>
                                <Switch
                                    checked={config.enable_google_oauth}
                                    onCheckedChange={(v) => handleChange('enable_google_oauth', v)}
                                />
                            </div>
                            {config.enable_google_oauth && (
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">Allowed Domain</label>
                                    <Input
                                        value={config.google_oauth_domain}
                                        onChange={(e) => handleChange('google_oauth_domain', e.target.value)}
                                        placeholder="university.edu"
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        Leave empty to allow all domains
                                    </p>
                                </div>
                            )}
                        </div>
                    </Card>
                </div>
            )}

            {/* Terms Tab */}
            {activeTab === "terms" && (
                <Card className="space-y-6">
                    <div className="flex items-center gap-3 pb-4 border-b border-border">
                        <div className="p-2 bg-orange-500/10 rounded-lg">
                            <FileText className="h-5 w-5 text-orange-500" />
                        </div>
                        <div>
                            <h3 className="font-semibold">Terms &amp; Conditions</h3>
                            <p className="text-sm text-muted-foreground">Legal text shown to users</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Title</label>
                                <Input
                                    value={config.terms_title}
                                    onChange={(e) => handleChange('terms_title', e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Version</label>
                                <Input
                                    value={config.terms_version}
                                    onChange={(e) => handleChange('terms_version', e.target.value)}
                                    placeholder="1.0"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium">Content</label>
                            <textarea
                                value={config.terms_content}
                                onChange={(e) => handleChange('terms_content', e.target.value)}
                                className="w-full h-48 px-3 py-2 bg-background border border-border rounded-lg text-sm resize-none"
                                placeholder="Enter your terms and conditions..."
                            />
                        </div>
                    </div>
                </Card>
            )}
        </PageContainer>
    );
}
