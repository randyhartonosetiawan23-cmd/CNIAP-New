"use client";

import React, { useState, useRef } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useToast } from "@/context/ToastContext";
import { bulkCreateRadiusUsers } from "@/services/radiusApi";
import { Upload, X, FileText, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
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
        
        const users: any[] = [];
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            const values = lines[i].split(",").map(v => v.trim());
            const user: any = {};
            headers.forEach((header, index) => {
                user[header] = values[index];
            });
            
            if (user.username && user.password) {
                users.push({
                    username: user.username,
                    password: user.password,
                    comment: user.comment || "",
                    groups: user.groups ? user.groups.split(";").map((g: string) => g.trim()) : []
                });
            }
        }
        return users;
    };

    const handleUpload = async () => {
        if (!file) return;
        
        setIsLoading(true);
        try {
            const users = await parseCSV(file);
            if (users.length === 0) {
                showError("Empty File", "No valid user data found in CSV.");
                setIsLoading(false);
                return;
            }

            const response = await bulkCreateRadiusUsers({ users });
            setResult(response);
            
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
        } finally {
            setIsLoading(false);
        }
    };

    const reset = () => {
        setFile(null);
        setResult(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={() => {
                reset();
                onClose();
            }}
            title="Bulk Import RADIUS Users"
            size="lg"
        >
            <div className="space-y-6">
                {!result ? (
                    <>
                        <div className="p-4 bg-primary/5 border border-primary/10 rounded-xl">
                            <h4 className="text-sm font-bold flex items-center gap-2 mb-2">
                                <FileText className="w-4 h-4" /> CSV Format Requirements
                            </h4>
                            <p className="text-xs text-muted-foreground leading-relaxed">
                                Upload a CSV file with headers: <code className="bg-surface-highlight px-1 rounded">username,password,groups,comment</code>. 
                                Multiple groups can be separated by semicolons (<code className="bg-surface-highlight px-1 rounded">;</code>).
                            </p>
                        </div>

                        <div 
                            className={cn(
                                "border-2 border-dashed rounded-2xl p-12 transition-all duration-300 flex flex-col items-center justify-center text-center cursor-pointer group",
                                file ? "border-primary bg-primary/5" : "border-white/10 hover:border-primary/50 hover:bg-white/5"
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
                                "w-16 h-16 rounded-full flex items-center justify-center mb-4 transition-all duration-300",
                                file ? "bg-primary text-primary-foreground" : "bg-white/5 text-muted-foreground group-hover:scale-110"
                            )}>
                                <Upload className="w-8 h-8" />
                            </div>
                            
                            {file ? (
                                <div>
                                    <p className="font-bold text-foreground">{file.name}</p>
                                    <p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(2)} KB</p>
                                    <Button 
                                        variant="ghost" 
                                        size="sm" 
                                        className="mt-4 text-destructive hover:text-destructive hover:bg-destructive/10"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            reset();
                                        }}
                                    >
                                        <X className="w-3 h-3 mr-2" /> Remove File
                                    </Button>
                                </div>
                            ) : (
                                <div>
                                    <p className="font-bold">Click or Drag & Drop</p>
                                    <p className="text-xs text-muted-foreground mt-1">Upload CSV file to provision users in bulk</p>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end gap-3">
                            <Button variant="ghost" onClick={onClose} disabled={isLoading}>
                                Cancel
                            </Button>
                            <Button 
                                onClick={handleUpload} 
                                disabled={!file || isLoading}
                                className="min-w-[120px]"
                            >
                                {isLoading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing
                                    </>
                                ) : (
                                    "Start Import"
                                )}
                            </Button>
                        </div>
                    </>
                ) : (
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 bg-success/5 border border-success/10 rounded-xl flex flex-col items-center justify-center">
                                <p className="text-2xl font-black text-success">{result.created.length}</p>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mt-1">Users Created</p>
                            </div>
                            <div className="p-4 bg-destructive/5 border border-destructive/10 rounded-xl flex flex-col items-center justify-center">
                                <p className="text-2xl font-black text-destructive">{result.failed.length}</p>
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold mt-1">Failures</p>
                            </div>
                        </div>

                        {result.failed.length > 0 && (
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-destructive flex items-center gap-2">
                                    <AlertCircle className="w-3 h-3" /> Error Details
                                </Label>
                                <ScrollArea className="h-[200px] border border-destructive/10 rounded-lg p-2 bg-destructive/5">
                                    {result.failed.map((f, i) => (
                                        <div key={i} className="flex items-center justify-between p-2 text-[11px] border-b border-destructive/10 last:border-0">
                                            <span className="font-bold text-destructive">{f.username}</span>
                                            <span className="text-muted-foreground italic">{f.reason}</span>
                                        </div>
                                    ))}
                                </ScrollArea>
                            </div>
                        )}

                        <div className="flex justify-center pt-4">
                            <Button onClick={reset} className="w-full">
                                <CheckCircle2 className="w-4 h-4 mr-2" /> Done
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
