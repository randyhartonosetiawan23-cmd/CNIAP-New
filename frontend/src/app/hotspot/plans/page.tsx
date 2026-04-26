'use client';

import { useEffect, useState, useCallback } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPost } from "@/lib/api-client";
import { Plus, RefreshCw, Layers, Shield, Zap, Clock, ChevronRight } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { getRadiusProfiles } from "@/services/radiusApi";
import type { RadiusProfile } from "@/services/radiusApi";
import { Modal } from "@/components/ui/Modal";
import { motion, AnimatePresence } from "framer-motion";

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
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Form State
    const [newPlan, setNewPlan] = useState({
        name: "",
        description: "",
        price: 0,
        hours: 24,
        devices: 1,
        radius_profile_id: "none"
    });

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
            showError("Load Failed", "Could not synchronize with hotspot engine.");
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const handleCreatePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await apiPost('/hotspot/templates', {
                name: newPlan.name,
                description: newPlan.description,
                price: Number(newPlan.price),
                session_timeout_minutes: Number(newPlan.hours) * 60,
                simultaneous_use: Number(newPlan.devices),
                radius_profile_id: newPlan.radius_profile_id === 'none' ? null : parseInt(newPlan.radius_profile_id)
            });
            showSuccess("Provisioned", `New access plan '${newPlan.name}' has been activated.`);
            setIsCreateModalOpen(false);
            setNewPlan({
                name: "",
                description: "",
                price: 0,
                hours: 24,
                devices: 1,
                radius_profile_id: "none"
            });
            void fetchData();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Orchestration failed";
            showError("Creation Error", msg);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Voucher Plans"
                subtitle="Manage billing plans and voucher templates for granular hotspot access control."
                icon={Layers}
                actions={
                    <div className="flex gap-3">
                        <Button variant="secondary" onClick={fetchData} isLoading={isLoading}>
                            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                        </Button>
                        <Button onClick={() => setIsCreateModalOpen(true)}>
                            <Plus className="mr-2 h-4 w-4" /> Create Plan
                        </Button>
                    </div>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <AnimatePresence>
                    {templates.map((plan, index) => (
                        <motion.div
                            key={plan.id}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                        >
                            <Card className="relative group p-6 h-full flex flex-col bg-surface-1 border-border/50 hover:border-[rgba(6,182,212,0.3)] transition-all">
                                <div className="flex justify-between items-start mb-6">
                                    <div className="p-2.5 bg-[rgba(6,182,212,0.1)] rounded-xl border border-[rgba(6,182,212,0.2)]">
                                        <Layers className="h-6 w-6 text-primary" />
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Price Point</p>
                                        <span className="text-2xl font-black text-white">
                                            {plan.price > 0 ? `Rp ${plan.price.toLocaleString()}` : 'FREE'}
                                        </span>
                                    </div>
                                </div>

                                <h3 className="text-lg font-bold text-foreground mb-1">{plan.name}</h3>
                                <p className="text-xs text-muted-foreground mb-6 line-clamp-2 min-h-[32px]">
                                    {plan.description || "Enterprise access plan with standardized QoS enforcement."}
                                </p>

                                <div className="space-y-3 mb-8 flex-1">
                                    <div className="flex justify-between items-center p-3 rounded-lg bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                        <span className="text-xs flex items-center gap-2 text-muted-foreground"><Clock className="w-3.5 h-3.5 text-success" /> Duration</span>
                                        <span className="text-sm font-bold text-foreground">{plan.session_timeout_minutes} Mins</span>
                                    </div>
                                    <div className="flex justify-between items-center p-3 rounded-lg bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                        <span className="text-xs flex items-center gap-2 text-muted-foreground"><Zap className="w-3.5 h-3.5 text-warning" /> Concurrency</span>
                                        <span className="text-sm font-bold text-foreground">{plan.simultaneous_use} Device(s)</span>
                                    </div>
                                    <div className="flex justify-between items-center p-3 rounded-lg bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                                        <span className="text-xs flex items-center gap-2 text-muted-foreground"><Shield className="w-3.5 h-3.5 text-primary" /> QoS Policy</span>
                                        <span className="text-xs font-bold text-foreground">
                                            {plan.radius_profile?.name || "Standard"}
                                        </span>
                                    </div>
                                </div>

                                <Button className="w-full font-bold group/btn" variant="outline">
                                    Edit Architecture <ChevronRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                                </Button>
                            </Card>
                        </motion.div>
                    ))}
                </AnimatePresence>
            </div>

            {/* Create Plan Modal */}
            <Modal
                open={isCreateModalOpen}
                onOpenChange={setIsCreateModalOpen}
                title="Orchestrate New Access Plan"
                size="md"
            >
                <form onSubmit={handleCreatePlan} className="space-y-6 pt-2">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Plan Identifier</Label>
                            <Input 
                                placeholder="e.g. Student-Gold" 
                                value={newPlan.name}
                                onChange={e => setNewPlan({...newPlan, name: e.target.value})}
                                required 
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Monetary Value (IDR)</Label>
                            <Input 
                                type="number" 
                                placeholder="0" 
                                value={newPlan.price}
                                onChange={e => setNewPlan({...newPlan, price: parseInt(e.target.value)})}
                                required 
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Validity (Hours)</Label>
                            <Input 
                                type="number" 
                                placeholder="24" 
                                value={newPlan.hours}
                                onChange={e => setNewPlan({...newPlan, hours: parseInt(e.target.value)})}
                                required 
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Device Limit</Label>
                            <Input 
                                type="number" 
                                value={newPlan.devices}
                                onChange={e => setNewPlan({...newPlan, devices: parseInt(e.target.value)})}
                                defaultValue={1} 
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">QoS Profile (RADIUS Group)</Label>
                        <Select 
                            value={newPlan.radius_profile_id} 
                            onValueChange={val => setNewPlan({...newPlan, radius_profile_id: val})}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="No Profile (Standard Best-Effort)" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">No Profile (Standard)</SelectItem>
                                {profiles.map(p => (
                                    <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Description</Label>
                        <Input 
                            placeholder="Optional metadata for this plan..." 
                            value={newPlan.description}
                            onChange={e => setNewPlan({...newPlan, description: e.target.value})}
                        />
                    </div>

                    <div className="flex gap-3 pt-4">
                        <Button type="button" variant="ghost" className="flex-1" onClick={() => setIsCreateModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" className="flex-1 shadow-lg shadow-[rgba(6,182,212,0.2)]" isLoading={isSaving}>
                            Activate Plan
                        </Button>
                    </div>
                </form>
            </Modal>

            {!isLoading && templates.length === 0 && (
                <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-border/40 rounded-3xl bg-surface-1/50">
                    <Layers className="w-12 h-12 text-muted-foreground mb-4 opacity-[0.2]" />
                    <p className="text-muted-foreground font-medium">No access plans detected in the hotspot engine.</p>
                    <Button variant="link" onClick={() => setIsCreateModalOpen(true)} className="mt-2">Create your first plan</Button>
                </div>
            )}
        </PageContainer>
    );
}
