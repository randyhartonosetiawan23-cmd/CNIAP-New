// [2026-05-03] Antigravity
// CHANGE  : Professionalized NasImportModal with structural guidance for provisioning manifests
// REASON  : User requested smart and best-practice implementation
// IMPACT  : NAS Provisioning UI
// REF     : UI-UX-GUIDANCE

"use client";

import React, { useState, useRef } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { 
    IconFileImport as FileImport, 
    IconDownload as Download, 
    IconAlertCircle as AlertCircle,
    IconCheck as Check,
    IconUpload as Upload,
    IconFileSpreadsheet,
    IconListDetails,
    IconBulb
} from '@tabler/icons-react';
import { importNasBulk, getNasImportTemplate } from '@/services/radiusApi';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface NasImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface ImportResult {
    total_rows: number;
    created: number;
    skipped: number;
    failed: number;
    errors: Array<{ row: number; nasname: string; error: string }>;
}

export function NasImportModal({ isOpen, onClose, onSuccess }: NasImportModalProps) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [result, setResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError, showInfo } = useToast();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        const isCSV = selectedFile.name.endsWith('.csv');
        const isXLSX = selectedFile.name.endsWith('.xlsx');

        if (isCSV || isXLSX) {
            setFile(selectedFile);
            setResult(null);
        } else {
            showError('Please upload a valid CSV or XLSX manifest.');
        }
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        try {
            const data = await importNasBulk(file, skipDuplicates);

            setResult(data);
            if (data.created > 0) {
                showSuccess(`Successfully provisioned ${data.created} assets.`);
                onSuccess();
            } else if (data.errors.length > 0) {
                showError('Import completed with exceptions.');
            } else if (data.skipped > 0) {
                showInfo(`Processed file. ${data.skipped} items were skipped (duplicates).`);
            }
        } catch (err) {
            showError((err as Error).message || 'Failed to process infrastructure manifest.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDownloadTemplate = (format: 'csv' | 'xlsx') => {
        getNasImportTemplate(format).catch(() => showError('Failed to retrieve template manifest.'));
    };

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-4">
                    <div className="p-3 rounded-none bg-zinc-800 border border-border">
                        <FileImport className="w-5 h-5 text-foreground" />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-xl text-foreground">
                            Bulk Infrastructure Provisioning
                        </span>
                        <span className="text-[10px] text-foreground-muted/90 uppercase font-bold tracking-widest mt-1">
                            Ingest network assets via standardized manifest
                        </span>
                    </div>
                </div>
            }
            size="md"
        >
            <Modal.Body className="bg-black p-0">
                <div className="space-y-6 p-6">
                    {!result ? (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <div 
                                        onClick={() => fileInputRef.current?.click()}
                                        className={cn(
                                            "border-2 border-dashed rounded-none h-52 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group",
                                            file ? "border-primary bg-primary/5" : "border-border bg-zinc-950 hover:border-primary/50 hover:bg-zinc-900/20"
                                        )}
                                    >
                                        <input 
                                            type="file" 
                                            ref={fileInputRef} 
                                            onChange={handleFileChange} 
                                            accept=".csv,.xlsx" 
                                            className="hidden" 
                                        />
                                        <div className={cn(
                                            "w-12 h-12 rounded-none flex items-center justify-center transition-all border",
                                            file ? "bg-primary border-primary text-primary-foreground" : "bg-zinc-800 border-border text-foreground-muted group-hover:text-foreground"
                                        )}>
                                            {file ? (
                                                file.name.endsWith('.xlsx') ? <IconFileSpreadsheet className="w-6 h-6" /> : <Check className="w-6 h-6" />
                                            ) : <Upload className="w-6 h-6" />}
                                        </div>
                                        <div className="text-center px-4">
                                            <p className="text-[11px] font-bold text-foreground truncate max-w-[200px]">
                                                {file ? file.name : "Select Infrastructure Manifest"}
                                            </p>
                                            <p className="text-[9px] text-foreground-muted/90 uppercase font-black tracking-widest mt-1.5">
                                                XLSX / CSV (UTF-8)
                                            </p>
                                        </div>
                                    </div>
    
                                    <div className="flex items-center justify-between p-4 rounded-none bg-zinc-950 border border-border shadow-sm">
                                        <div className="flex items-center gap-3">
                                            <Checkbox 
                                                id="skip-duplicates" 
                                                checked={skipDuplicates} 
                                                onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                                className="border-border-strong data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                            />
                                            <Label htmlFor="skip-duplicates" className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 cursor-pointer hover:text-foreground transition-colors">
                                                Skip Duplicates
                                            </Label>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Button 
                                                variant="ghost" 
                                                size="sm" 
                                                onClick={() => handleDownloadTemplate('xlsx')}
                                                className="h-8 text-[9px] font-bold uppercase tracking-widest text-foreground-muted/90 hover:text-foreground px-3 hover:bg-zinc-800"
                                            >
                                                <Download className="w-3.5 h-3.5 mr-2" /> Template
                                            </Button>
                                        </div>
                                    </div>
                                </div>
    
                                <div className="space-y-4">
                                    <div className="p-6 bg-zinc-950 border border-border rounded-none h-full shadow-sm">
                                        <div className="flex items-center gap-3 mb-6">
                                            <div className="p-2 bg-zinc-800 border border-border">
                                                <IconListDetails className="w-4 h-4 text-primary" />
                                            </div>
                                            <span className="text-[11px] font-bold uppercase tracking-widest text-foreground">Manifest Specification</span>
                                        </div>
                                        <div className="space-y-4">
                                            {[
                                                { h: 'nasname', d: 'IPv4 Address or FQDN', req: true },
                                                { h: 'shortname', d: 'Device Alias (e.g. CORE-GW)' },
                                                { h: 'type', d: 'Vendor (mikrotik, cisco...)' },
                                                { h: 'secret', d: 'Auto-generated if empty' },
                                                { h: 'site_code', d: 'Smart mapping to Building' },
                                                { h: 'tags', d: 'Comma separated labels' },
                                            ].map((item, i) => (
                                                <div key={i} className="flex flex-col gap-1 relative pl-4 group/item">
                                                    <div className="absolute left-0 top-0 bottom-0 w-[1px] bg-border group-hover/item:bg-primary/50 transition-colors" />
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-mono font-bold text-foreground/90 group-hover/item:text-primary transition-colors">{item.h}</span>
                                                        {item.req && <span className="text-[9px] font-black text-primary uppercase tracking-widest">Required</span>}
                                                    </div>
                                                    <span className="text-[9px] text-foreground-muted uppercase tracking-wide font-medium">{item.d}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="mt-8 pt-4 border-t border-border flex items-start gap-3 p-4 bg-info/5 border-l-2 border-l-info/40">
                                            <IconBulb className="w-4 h-4 text-info shrink-0" />
                                            <p className="text-[9px] text-info/90 leading-relaxed font-bold uppercase tracking-tight">
                                                Smart Provisioning: site_code, room, and rack are automatically mapped to existing topology.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                            <div className="grid grid-cols-4 gap-3">
                                <div className="p-4 rounded-none bg-zinc-950 border border-border text-center shadow-sm">
                                    <p className="text-[10px] font-bold text-foreground-muted/90 uppercase tracking-widest">Total Rows</p>
                                    <p className="text-2xl font-bold mt-1 text-foreground">{result.total_rows}</p>
                                </div>
                                <div className="p-4 rounded-none bg-success/5 border border-success/20 text-center shadow-sm">
                                    <p className="text-[10px] font-bold text-success uppercase tracking-widest">Provisioned</p>
                                    <p className="text-2xl font-bold text-success mt-1">{result.created}</p>
                                </div>
                                <div className="p-4 rounded-none bg-warning/5 border border-warning/20 text-center shadow-sm">
                                    <p className="text-[10px] font-bold text-warning uppercase tracking-widest">Skipped</p>
                                    <p className="text-2xl font-bold text-warning mt-1">{result.skipped}</p>
                                </div>
                                <div className="p-4 rounded-none bg-destructive/5 border border-destructive/20 text-center shadow-sm">
                                    <p className="text-[10px] font-bold text-destructive uppercase tracking-widest">Exceptions</p>
                                    <p className="text-2xl font-bold text-destructive mt-1">{result.failed}</p>
                                </div>
                            </div>
    
                            {result.errors.length > 0 && (
                                <div className="space-y-4">
                                    <h5 className="text-[11px] font-bold uppercase tracking-widest text-destructive flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4" /> Provisioning Exceptions
                                    </h5>
                                    <div className="max-h-[180px] overflow-y-auto space-y-2 pr-2 custom-scrollbar border border-destructive/20 bg-destructive/5 p-3">
                                        {result.errors.map((err, i) => (
                                        <div key={i} className="flex items-stretch bg-zinc-900 border border-destructive/20 transition-colors hover:border-destructive/40">
                                            <div className="w-1 bg-destructive/60 shrink-0" />
                                            <div className="p-3 text-[10px] font-bold text-destructive uppercase leading-relaxed tracking-tight">
                                                <span className="text-destructive font-black mr-2">Row {err.row}:</span>
                                                {err.nasname} - {err.error}
                                            </div>
                                        </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </Modal.Body>
    
            <Modal.Footer>
                {!result ? (
                    <div className="flex items-center gap-3">
                        <Button 
                            variant="ghost" 
                            onClick={onClose} 
                            className="h-11 px-8 rounded-none text-[11px] font-bold uppercase tracking-widest text-foreground-muted/90 hover:text-foreground hover:bg-zinc-800 transition-all"
                        >
                            Cancel
                        </Button>
                        <Button 
                            onClick={handleUpload} 
                            disabled={!file || isUploading}
                            isLoading={isUploading}
                            className="h-11 px-10 rounded-none bg-primary hover:bg-primary/90 text-primary-foreground text-[11px] font-bold uppercase tracking-widest shadow-lg shadow-primary/10 active:scale-[0.98] transition-all"
                        >
                            Process Provisioning
                        </Button>
                    </div>
                ) : (
                    <Button 
                        onClick={() => {
                            setResult(null);
                            setFile(null);
                            onClose();
                        }} 
                        className="h-11 px-10 rounded-none bg-zinc-800 hover:bg-zinc-700 text-foreground text-[11px] font-bold uppercase tracking-widest transition-all"
                    >
                        Close & Sync Registry
                    </Button>
                )}
            </Modal.Footer>
        </Modal>
    );
}
