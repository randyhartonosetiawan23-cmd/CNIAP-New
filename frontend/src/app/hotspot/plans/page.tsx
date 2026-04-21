"use client";

import { useEffect, useState, useCallback } from "react";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/lib/api-client";
import { Plus, RefreshCw, Layers, Shield, Zap } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { getRadiusProfiles } from "@/services/radiusApi";
import type { RadiusProfile } from "@/types";

interface VoucherTemplate {
    id: number;
    name: string;
    description: string;
    session_timeout_minutes: number;
    simultaneous_use: number;
    price: number;
    radius_profile_id: number | null;
    radius_profile?: {
        name: string;
    };
}

export default function PlansPage() {
    const { showError, showSuccess } = useToast();
    const [templates, setTemplates] = useState<VoucherTemplate[]>([]);
    const [profiles, setProfiles] = useState<RadiusProfile[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedProfile, setSelectedProfile] = useState<string>("none");

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [tRes, pRes] = await Promise.all([
                apiFetch<VoucherTemplate[]>('/hotspot/templates'),
                getRadiusProfiles()
            ]);
            setTemplates(tRes);
            setProfiles(pRes);
        } catch {
            showError("Load Failed", "Could not synchronize with hotspot engine");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchData]);

    return (
        <PageContainer>
            <PageHeader
                title="Voucher Plans"
                description="Manage billing plans and voucher templates."
                actions={
                    <Button onClick={() => window.location.reload()}>
                        <RefreshCw className="mr-2 h-4 w-4" /> Refresh
                    </Button>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Create New Plan Card */}
                <Card className="flex flex-col items-center justify-center min-h-[250px] border-dashed border-2 bg-transparent hover:bg-secondary/10 transition-colors group relative overflow-hidden">
                    <div className="absolute inset-0 p-4 flex flex-col justify-center">
                        <form
                            onSubmit={async (e) => {
                                e.preventDefault();
                                const form = e.target as HTMLFormElement;
                                const formData = new FormData(form);
                                try {
                                    setIsLoading(true);
                                    await apiFetch('/hotspot/templates', {
                                        method: 'POST',
                                        body: JSON.stringify({
                                            name: formData.get('name'),
                                            description: formData.get('description'),
                                            price: Number(formData.get('price')),
                                            session_timeout_minutes: Number(formData.get('duration')) * 60,
                                            simultaneous_use: Number(formData.get('devices')),
                                            radius_profile_id: selectedProfile === 'none' ? null : parseInt(selectedProfile)
                                        })
                                    });
                                    fetchData();
                                    form.reset();
                                    setSelectedProfile("none");
                                    showSuccess("Success", "Plan created successfully");
                                } catch {
                                    showError("Creation Failed", "Could not create plan");
                                } finally {
                                    setIsLoading(false);
                                }
                            }}
                            className="space-y-3 w-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none group-hover:pointer-events-auto bg-card/95 backdrop-blur-sm absolute inset-0 z-10 p-4 flex flex-col justify-center"
                        >
                            <div className="space-y-1">
                                <Label className="text-xs">Plan Name</Label>
                                <Input name="name" placeholder="e.g. Gold" className="h-8" required />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Price (IDR)</Label>
                                <Input name="price" type="number" placeholder="0" className="h-8" required />
                            </div>
                            <div className="flex gap-2">
                                <div className="space-y-1 w-1/2">
                                    <Label className="text-xs">Hours</Label>
                                    <Input name="duration" type="number" placeholder="24" className="h-8" required />
                                </div>
                                <div className="space-y-1 w-1/2">
                                    <Label className="text-xs">Devices</Label>
                                    <Input name="devices" type="number" placeholder="1" className="h-8" defaultValue={1} />
                                </div>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Description</Label>
                                <Input name="description" placeholder="Optional" className="h-8" />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">RADIUS Profile (QoS)</Label>
                                <Select value={selectedProfile} onValueChange={setSelectedProfile}>
                                    <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="No Profile" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">No Profile (Standard)</SelectItem>
                                        {profiles.map(p => (
                                            <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            {/* @ts-ignore */}
                            <Button size="sm" type="submit" className="w-full">Create Plan</Button>
                        </form>

                        <div className="flex flex-col items-center group-hover:opacity-0 transition-opacity">
                            <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                                <Plus className="h-6 w-6 text-primary" />
                            </div>
                            <h3 className="font-semibold">Create New Plan</h3>
                            <p className="text-sm text-muted-foreground text-center mt-2 px-4">
                                Hover to configure new plan
                            </p>
                        </div>
                    </div>
                </Card>

                {templates.map(plan => (
                    <Card key={plan.id} className="relative group p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div className="p-2 bg-primary/10 rounded-lg">
                                <Layers className="h-6 w-6 text-primary" />
                            </div>
                            <span className="text-xl font-bold font-mono">
                                {plan.price > 0 ? `Rp ${plan.price.toLocaleString()}` : 'Free'}
                            </span>
                        </div>

                        <h3 className="text-lg font-bold mb-1">{plan.name}</h3>
                        <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                            {plan.description || "No description provided."}
                        </p>

                        <div className="space-y-2 text-sm text-muted-foreground mb-6">
                            <div className="flex justify-between border-b border-border/50 pb-2">
                                <span>Duration</span>
                                <span className="text-foreground font-medium">{plan.session_timeout_minutes} Mins</span>
                            </div>
                            <div className="flex justify-between border-b border-border/50 py-2">
                                <span>Devices</span>
                                <span className="text-foreground font-medium">{plan.simultaneous_use} Device(s)</span>
                            </div>
                            <div className="flex justify-between pt-2">
                                <span className="flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 text-primary" /> Profile</span>
                                <span className="text-foreground font-medium text-xs">
                                    {plan.radius_profile?.name || <span className="text-muted-foreground italic">None</span>}
                                </span>
                            </div>
                        </div>

                        {/* @ts-ignore */}
                        <Button className="w-full" variant="outline">Edit Plan</Button>
                    </Card>
                ))}
            </div>

            {isLoading && templates.length === 0 && (
                <div className="flex items-center justify-center h-40">
                    <span className="animate-pulse text-muted-foreground">Loading plans...</span>
                </div>
            )}
        </PageContainer>
    );
}
