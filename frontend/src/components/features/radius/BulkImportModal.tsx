"use client";

import React, { useState, useRef } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/context/ToastContext";
import { bulkCreateRadiusUsers } from "@/services/radiusApi";
import { Upload, X, FileText, CheckCircle2, AlertCircle, Loader2, ShieldAlert } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ScrollArea } from "@/components/ui/ScrollArea";
import { cn } from "@/lib/utils";

interface BulkImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

export function BulkImportModal({ isOpen, onClose, onSuccess }: BulkImportModalProps) {
    const { showSuccess, showError, showInfo } = useToast();
    const [file, setFile] = useState<File | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [step, setStep] = useState<"upload" | "processing" | "result">("upload");
    const [result, setResult] = useState<{
        created: string[];
        failed: { username: string; reason: string }[];
        total_processed: number;
    } | null>(null);
    
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            if (selectedFile.type !== "text/csv" && !selectedFile.name.endsWith(".csv")) {
                showError("Invalid File", "Please upload a CSV file.");
                return;
            }
            setFile(selectedFile);
            setResult(null);
        }
    };

    const parseCSV = async (file: File) => {
        const text = await file.text();
        const lines = text.split(/\r?\n/);
        const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
        
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const users: any[] = [];
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            const values = lines[i].split(",").map(v => v.trim());
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const user: any = {};
            headers.forEach((header, index) => {
                user[header] = values[index];
            });
            
            if (user.username && user.password) {
                users.push({
                    username: user.username,
                    password: user.password,
                    comment: user.comment || "",
                    groups: user.groups ? user.groups.split(";").map((g: string = "") => g.trim()) : []
                });
            }
        }
        return users;
    };

    const handleUpload = async () => {
        if (!file) return;
        
        setIsLoading(true);
        setStep("processing");
        try {
            const users = await parseCSV(file);
            if (users.length === 0) {
                showError("Empty File", "No valid user data found in CSV.");
                setStep("upload");
                setIsLoading(false);
                return;
            }

            // Simulate parsing delay for better UX feel
            await new Promise(resolve => setTimeout(resolve, 800));

            const response = await bulkCreateRadiusUsers({ users });
            setResult(response);
            setStep("result");
            
            if (response.created.length > 0) {
                showSuccess("Import Complete", `Successfully created ${response.created.length} users.`);
            }
            if (response.failed.length > 0) {
                showInfo("Import Partial", `${response.failed.length} users failed to import.`);
            }
            
            onSuccess();
        } catch (error) {
            console.error("Bulk import failed", error);
            showError("Import Failed", "An error occurred during bulk import.");
            setStep("upload");
        } finally {
            setIsLoading(false);
        }
    };

    const reset = () => {
        setFile(null);
        setResult(null);
        setStep("upload");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                if (step !== "processing") {
                    reset();
                    onClose();
                }
            }}
            title="Enterprise Bulk Provisioning"
            size="lg"
        >
            <div className="relative min-h-[400px] flex flex-col">
                {/* Step Indicator */}
                <div className="flex items-center justify-between mb-8 px-4">
                    {[
                        { id: "upload", label: "Upload", icon: Upload },
                        { id: "processing", label: "Process", icon: Loader2 },
                        { id: "result", label: "Verify", icon: CheckCircle2 }
                    ].map((s, idx) => (
                        <React.Fragment key={s.id}>
                            <div className="flex flex-col items-center gap-2 group">
                                <div className={cn(
                                    "w-10 h-10 rounded-2xl flex items-center justify-center transition-all duration-500",
                                    step === s.id 
                                        ? "bg-primary text-primary-foreground shadow-xl shadow-[rgba(6,182,212,0.2)] scale-110" 
                                        : (idx < ["upload", "processing", "result"].indexOf(step) 
                                            ? "bg-success/20 text-success" 
                                            : "bg-surface-subtle text-muted-foreground")
                                )}>
                                    <s.icon className={cn("w-5 h-5", step === s.id && s.id === "processing" && "animate-spin")} />
                                </div>
                                <span className={cn(
                                    "text-[10px] font-black uppercase tracking-widest transition-colors duration-500",
                                    step === s.id ? "text-primary" : "text-muted-foreground"
                                )}>{s.label}</span>
                            </div>
                            {idx < 2 && (
                                <div className="flex-1 h-[2px] mx-4 bg-surface-subtle relative overflow-hidden">
                                    {idx < ["upload", "processing", "result"].indexOf(step) && (
                                        <motion.div 
                                            initial={{ x: "-100%" }}
                                            animate={{ x: "0%" }}
                                            className="absolute inset-0 bg-success"
                                        />
                                    )}
                                </div>
                            )}
                        </React.Fragment>
                    ))}
                </div>

                <AnimatePresence mode="wait">
                    {step === "upload" && (
                        <motion.div 
                            key="upload"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="space-y-6 flex-1 flex flex-col"
                        >
                            <div className="p-5 bg-[rgba(6,182,212,0.05)] border border-[rgba(6,182,212,0.1)] rounded-2xl backdrop-blur-sm">
                                <h4 className="text-sm font-black flex items-center gap-2 mb-2 uppercase tracking-tight">
                                    <FileText className="w-4 h-4 text-primary" /> CSV Data Standard
                                </h4>
                                <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                                    Ensure your CSV uses the following headers: <code className="bg-[rgba(6,182,212,0.1)] text-primary px-1.5 py-0.5 rounded font-bold">username, password, groups, comment</code>. 
                                    Groups must be semicolon-separated.
                                </p>
                            </div>

                            <div 
                                className={cn(
                                    "flex-1 border-2 border-dashed rounded-[2rem] p-12 transition-all duration-500 flex flex-col items-center justify-center text-center cursor-pointer group relative overflow-hidden",
                                    file ? "border-primary bg-primary/[0.03]" : "border-[rgba(255,255,255,0.05)] hover:border-[rgba(6,182,212,0.4)] hover:bg-primary/[0.01]"
                                )}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    onChange={handleFileChange} 
                                    className="hidden" 
                                    accept=".csv"
                                />
                                
                                <div className={cn(
                                    "w-20 h-20 rounded-[1.5rem] flex items-center justify-center mb-6 transition-all duration-500 shadow-2xl",
                                    file ? "bg-primary text-primary-foreground rotate-0" : "bg-surface-subtle text-muted-foreground group-hover:scale-110 group-hover:rotate-6"
                                )}>
                                    <Upload className="w-10 h-10" />
                                </div>
                                
                                {file ? (
                                    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                                        <p className="text-lg font-black tracking-tight text-foreground">{file.name}</p>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{(file.size / 1024).toFixed(2)} KB • READY TO SYNC</p>
                                        <Button 
                                            variant="ghost" 
                                            size="sm" 
                                            className="mt-6 text-destructive hover:bg-destructive/10 rounded-full px-4 h-8 text-[10px] font-black uppercase tracking-widest border border-destructive/10"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                reset();
                                            }}
                                        >
                                            <X className="w-3 h-3 mr-2" /> Change File
                                        </Button>
                                    </motion.div>
                                ) : (
                                    <div>
                                        <p className="text-xl font-black tracking-tight">Drop your CSV here</p>
                                        <p className="text-xs text-muted-foreground mt-2 font-medium">Provision thousands of identities in seconds</p>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-[rgba(255,255,255,0.05)]">
                                <Button variant="ghost" onClick={onClose} className="rounded-xl font-bold">
                                    Cancel
                                </Button>
                                <Button 
                                    onClick={handleUpload} 
                                    disabled={!file || isLoading}
                                    className="min-w-[160px] rounded-xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-[rgba(6,182,212,0.2)] h-11"
                                >
                                    Initialize Import
                                </Button>
                            </div>
                        </motion.div>
                    )}

                    {step === "processing" && (
                        <motion.div 
                            key="processing"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.05 }}
                            className="flex-1 flex flex-col items-center justify-center py-20 text-center"
                        >
                            <div className="relative mb-8">
                                <div className="w-24 h-24 rounded-full border-4 border-[rgba(6,182,212,0.1)] border-t-primary animate-spin" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <div className="w-12 h-12 rounded-2xl bg-[rgba(6,182,212,0.2)] flex items-center justify-center animate-pulse">
                                        <Loader2 className="w-6 h-6 text-primary animate-spin" />
                                    </div>
                                </div>
                            </div>
                            <h3 className="text-2xl font-black tracking-tight mb-2 uppercase">Syncing Database</h3>
                            <p className="text-sm text-muted-foreground max-w-[300px] leading-relaxed font-medium">
                                Validating credentials and updating RADIUS attribute tables. Please do not close the window.
                            </p>
                        </motion.div>
                    )}

                    {step === "result" && result && (
                        <motion.div 
                            key="result"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-6 flex-1 flex flex-col"
                        >
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-6 bg-success/[0.03] border border-success/10 rounded-[1.5rem] flex flex-col items-center justify-center relative overflow-hidden group">
                                    <div className="absolute top-0 right-0 p-3 opacity-[0.1] group-hover:opacity-[0.2] transition-opacity">
                                        <CheckCircle2 className="w-12 h-12 text-success" />
                                    </div>
                                    <p className="text-4xl font-black text-success tracking-tighter">{result.created.length}</p>
                                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-black mt-2">Provisioned</p>
                                </div>
                                <div className={cn(
                                    "p-6 border rounded-[1.5rem] flex flex-col items-center justify-center relative overflow-hidden group transition-all",
                                    result.failed.length > 0 ? "bg-destructive/[0.03] border-destructive/10" : "bg-surface-subtle border-[rgba(255,255,255,0.05)] opacity-[0.5]"
                                )}>
                                    <div className="absolute top-0 right-0 p-3 opacity-[0.1]">
                                        <AlertCircle className="w-12 h-12 text-destructive" />
                                    </div>
                                    <p className={cn("text-4xl font-black tracking-tighter", result.failed.length > 0 ? "text-destructive" : "text-muted-foreground")}>
                                        {result.failed.length}
                                    </p>
                                    <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-black mt-2">Exceptions</p>
                                </div>
                            </div>

                            {result.failed.length > 0 && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-[10px] font-black text-destructive flex items-center gap-2 uppercase tracking-widest">
                                            <ShieldAlert className="w-3 h-3" /> Exception Logs
                                        </Label>
                                        <span className="text-[9px] font-bold text-muted-foreground uppercase">{result.failed.length} Errors Found</span>
                                    </div>
                                    <ScrollArea className="h-[180px] border border-[rgba(255,255,255,0.05)] rounded-2xl p-2 bg-surface-subtle/50 backdrop-blur-md">
                                        <div className="space-y-1">
                                            {result.failed.map((f, i) => (
                                                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-destructive/[0.02] border border-destructive/5 last:border-b-0 hover:bg-destructive/[0.05] transition-colors">
                                                    <span className="text-xs font-black tracking-tight text-destructive">{f.username}</span>
                                                    <span className="text-[10px] text-muted-foreground font-medium italic">{f.reason}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </ScrollArea>
                                </div>
                            )}

                            <div className="flex-1 flex flex-col items-center justify-center py-4">
                                {result.failed.length === 0 && (
                                    <motion.div 
                                        initial={{ scale: 0 }} 
                                        animate={{ scale: 1 }} 
                                        className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mb-4"
                                    >
                                        <CheckCircle2 className="w-8 h-8 text-success" />
                                    </motion.div>
                                )}
                                <h4 className="font-black text-center uppercase tracking-tight">Sync Complete</h4>
                                <p className="text-xs text-muted-foreground text-center mt-1">RADIUS infrastructure tables updated successfully.</p>
                            </div>

                            <div className="flex justify-center pt-4">
                                <Button 
                                    onClick={() => {
                                        reset();
                                        onClose();
                                    }} 
                                    className="w-full h-12 rounded-2xl font-black uppercase tracking-widest text-xs bg-foreground text-background hover:bg-foreground/90 shadow-xl"
                                >
                                    Finish Operations
                                </Button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </Modal>
    );
}
