"use client";

import { useEffect, useState, useCallback } from "react";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/button";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/utils/api";
import { Plus, RefreshCw, Layers } from "lucide-react";

interface VoucherTemplate {
    id: number;
    name: string;
    description: string;
    session_timeout_minutes: number;
    simultaneous_use: number;
    price: number;
}

export default function PlansPage() {
    const { showError } = useToast();
    const [templates, setTemplates] = useState<VoucherTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const fetchTemplates = useCallback(async () => {
        setIsLoading(true);
        try {
            const res = await apiFetch<VoucherTemplate[]>('/hotspot/templates');
            setTemplates(res);
        } catch {
            showError("Load Failed", "Could not load voucher plans");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        fetchTemplates();
    }, [fetchTemplates]);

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
                {/* Create New Plan Card (Mock) */}
                {/* Create New Plan Card / Form */}
                <GlassCard className="flex flex-col items-center justify-center min-h-[200px] border-dashed border-2 bg-transparent hover:bg-white/5 transition-colors group relative overflow-hidden">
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
                                        })
                                    });
                                    fetchTemplates();
                                    form.reset();
                                    showError("Success", "Plan created successfully"); // actually success
                                } catch {
                                    showError("Creation Failed", "Could not create plan");
                                } finally {
                                    setIsLoading(false);
                                }
                            }}
                            className="space-y-3 w-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none group-hover:pointer-events-auto bg-slate-900/90 absolute inset-0 z-10 p-4 flex flex-col justify-center"
                        >
                            <input name="name" placeholder="Plan Name (e.g. Gold)" className="bg-white/10 rounded px-2 py-1 text-sm text-white" required />
                            <input name="price" type="number" placeholder="Price (IDR)" className="bg-white/10 rounded px-2 py-1 text-sm text-white" required />
                            <div className="flex gap-2">
                                <input name="duration" type="number" placeholder="Hours" className="bg-white/10 rounded px-2 py-1 text-sm w-1/2 text-white" required />
                                <input name="devices" type="number" placeholder="Devices" className="bg-white/10 rounded px-2 py-1 text-sm w-1/2 text-white" defaultValue={1} />
                            </div>
                            <input name="description" placeholder="Description" className="bg-white/10 rounded px-2 py-1 text-sm text-white" />
                            <Button size="sm" type="submit" variant="default">Create Plan</Button>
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
                </GlassCard>

                {templates.map(plan => (
                    <GlassCard key={plan.id} className="relative group">
                        <div className="flex justify-between items-start mb-4">
                            <div className="p-2 bg-cyan-500/10 rounded-lg">
                                <Layers className="h-6 w-6 text-cyan-500" />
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
                            <div className="flex justify-between">
                                <span>Duration</span>
                                <span className="text-foreground">{plan.session_timeout_minutes} Mins</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Devices</span>
                                <span className="text-foreground">{plan.simultaneous_use} Device(s)</span>
                            </div>
                        </div>

                        <Button className="w-full" variant="outline">Edit Plan</Button>
                    </GlassCard>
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
