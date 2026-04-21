"use client";

import { useEffect, useState } from "react";
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/Select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { useToast } from "@/context/ToastContext";
import { apiFetch, apiPost } from "@/lib/api-client";
import { RefreshCw, Printer, Ticket } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface VoucherBatch {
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

    // Generation Form State
    const [selectedTemplate, setSelectedTemplate] = useState<string>("");
    const [count, setCount] = useState<number>(10);
    const [isGenerating, setIsGenerating] = useState(false);

    const fetchData = async () => {
        try {
            const [batchRes, tplRes] = await Promise.all([
                apiFetch<VoucherBatch[]>('/hotspot/vouchers/batches'),
                apiFetch<VoucherTemplate[]>('/hotspot/templates')
            ]);
            setBatches(batchRes);
            setTemplates(tplRes);
        } catch (err) {
            console.error(err);
        }
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, []);

    const handleGenerate = async () => {
        if (!selectedTemplate) {
            showError("Error", "Please select a plan");
            return;
        }

        setIsGenerating(true);
        try {
            await apiPost('/hotspot/vouchers/generate', {
                template_id: parseInt(selectedTemplate),
                count: count
            });
            showSuccess("Generated", `Successfully created ${count} vouchers.`);
            await fetchData(); // Refresh list
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Generation failed';
            showError("Failed", errorMessage);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownload = (batchId: string) => {
        // Direct download link
        window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/hotspot/vouchers/batch/${batchId}/pdf`, '_blank');
    };

    return (
        <PageContainer>
            <PageHeader
                title="Voucher Manager"
                description="Generate and print Wi-Fi access vouchers."
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Generator Form */}
                <Card className="lg:col-span-1 h-fit space-y-6 p-6">
                    <div>
                        <h3 className="text-lg font-semibold flex items-center gap-2">
                            <Ticket className="w-5 h-5 text-primary" /> Generate Vouchers
                        </h3>
                        <p className="text-sm text-muted-foreground">Create a new batch of codes.</p>
                    </div>

                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>Plan Template</Label>
                            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
                                <SelectTrigger>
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
                            <Label>Quantity</Label>
                            <Input
                                type="number"
                                min={1}
                                max={500}
                                value={count}
                                onChange={(e) => setCount(parseInt(e.target.value))}
                            />
                        </div>

                        <Button className="w-full" onClick={handleGenerate} disabled={isGenerating}>
                            {isGenerating ? "Generating..." : "Generate Batch"}
                        </Button>
                    </div>
                </Card>

                {/* Batch History */}
                <Card className="lg:col-span-2 p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold">Batch History</h3>
                        <Button variant="ghost" size="sm" onClick={fetchData}>
                            <RefreshCw className="w-4 h-4" />
                        </Button>
                    </div>

                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Count</TableHead>
                                <TableHead>Batch ID</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {batches.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                                        No vouchers generated yet.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                batches.map((batch) => (
                                    <TableRow key={batch.batch_id}>
                                        <TableCell className="font-mono text-xs">
                                            {formatDistanceToNow(new Date(batch.created_at), { addSuffix: true })}
                                        </TableCell>
                                        <TableCell>{batch.template_name}</TableCell>
                                        <TableCell>{batch.count}</TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground truncate max-w-[100px]" title={batch.batch_id}>
                                            {batch.batch_id.substring(0, 8)}...
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="outline" size="sm" onClick={() => handleDownload(batch.batch_id)}>
                                                <Printer className="w-4 h-4 mr-2" /> Print PDF
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </Card>
            </div>
        </PageContainer>
    );
}
