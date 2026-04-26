'use client';

import { useEffect, useState, useCallback } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { DataTable } from "@/components/ui/DataTable";
import type { Column } from "@/components/ui/DataTable";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPost } from "@/lib/api-client";
import { RefreshCw, Printer, Ticket, Calendar, Layers, Hash } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface VoucherBatch {
    id: string;
    batch_id: string;
    template_name: string;
    count: number;
    created_at: string;
}

interface VoucherTemplate {
    id: number;
    name: string;
}

export default function VouchersPage() {
    const { showSuccess, showError } = useToast();
    const [batches, setBatches] = useState<VoucherBatch[]>([]);
    const [templates, setTemplates] = useState<VoucherTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // Generation Form State
    const [selectedTemplate, setSelectedTemplate] = useState<string>("");
    const [count, setCount] = useState<number>(10);
    const [isGenerating, setIsGenerating] = useState(false);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const [batchRes, tplRes] = await Promise.all([
                apiFetch<VoucherBatch[]>('/hotspot/vouchers/batches'),
                apiFetch<VoucherTemplate[]>('/hotspot/templates')
            ]);
            // Add ID for DataTable compatibility if missing
            const batchesWithId = (batchRes || []).map(b => ({ ...b, id: b.batch_id }));
            setBatches(batchesWithId);
            setTemplates(tplRes);
        } catch (_err) {
            console.error(_err);
            showError("Sync Failed", "Could not synchronize voucher metadata.");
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

    const handleGenerate = async () => {
        if (!selectedTemplate) {
            showError("Requirement Error", "A plan template must be selected.");
            return;
        }

        setIsGenerating(true);
        try {
            await apiPost('/hotspot/vouchers/generate', {
                template_id: parseInt(selectedTemplate),
                count: count
            });
            showSuccess("Orchestration Success", `Successfully generated ${count} access vouchers.`);
            void fetchData();
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Orchestration failed';
            showError("System Error", errorMessage);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownload = (batchId: string) => {
        window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/hotspot/vouchers/batch/${batchId}/pdf`, '_blank');
    };

    const columns: Column<VoucherBatch>[] = [
        {
            header: 'Generation Date',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    <span className="font-medium">{formatDistanceToNow(new Date(b.created_at), { addSuffix: true })}</span>
                </div>
            )
        },
        {
            header: 'Plan Template',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-bold text-foreground">{b.template_name}</span>
                </div>
            )
        },
        {
            header: 'Quantity',
            cell: (b) => (
                <div className="flex items-center gap-2">
                    <Hash className="w-3.5 h-3.5 text-amber-400" />
                    <span>{b.count} Codes</span>
                </div>
            )
        },
        {
            header: 'Batch UUID',
            cell: (b) => (
                <code className="text-[10px] bg-surface-2 px-1.5 py-0.5 rounded border border-border/50 text-foreground-muted">
                    {b.batch_id.substring(0, 13)}...
                </code>
            )
        },
        {
            header: 'Actions',
            cell: (b) => (
                <Button variant="outline" size="sm" className="h-8 text-xs gap-2" onClick={() => handleDownload(b.batch_id)}>
                    <Printer className="w-3.5 h-3.5" /> Print PDF
                </Button>
            )
        }
    ];

    return (
        <PageContainer>
            <PageHeader
                title="Voucher Orchestrator"
                subtitle="Generate, manage, and print batch Wi-Fi access codes for the campus hotspot network."
                icon={Ticket}
                breadcrumbs={[{ label: 'Hotspot' }, { label: 'Vouchers' }]}
                actions={
                    <Button variant="secondary" onClick={fetchData} isLoading={isLoading}>
                        <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} /> Sync History
                    </Button>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Generator Form */}
                <Card className="lg:col-span-1 h-fit p-6 bg-surface-1 border-border/50">
                    <div className="space-y-6">
                        <div>
                            <h3 className="text-lg font-bold flex items-center gap-2 text-foreground">
                                <Ticket className="w-5 h-5 text-primary" /> Generate Batch
                            </h3>
                            <p className="text-xs text-muted-foreground mt-1">Issue new access codes based on billing plans.</p>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Access Plan</Label>
                                <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                                    <SelectTrigger className="bg-surface-2 border-border/50">
                                        <SelectValue placeholder="Select a plan..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {templates.map(t => (
                                            <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Quantity</Label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={count}
                                    className="bg-surface-2 border-border/50"
                                    onChange={(e) => setCount(parseInt(e.target.value))}
                                />
                                <p className="text-[10px] text-muted-foreground">Max 500 vouchers per batch for PDF stability.</p>
                            </div>

                            <Button 
                                className="w-full font-bold shadow-lg shadow-[rgba(6,182,212,0.2)]" 
                                onClick={handleGenerate} 
                                isLoading={isGenerating}
                            >
                                Execute Generation
                            </Button>
                        </div>
                    </div>
                </Card>

                {/* Batch History */}
                <div className="lg:col-span-3">
                    <DataTable
                        title="Generation History"
                        data={batches}
                        columns={columns}
                        loading={isLoading}
                        onRefresh={fetchData}
                        emptyTitle="No voucher history detected."
                    />
                </div>
            </div>
        </PageContainer>
    );
}
