"use client";

import React, { useState, useEffect } from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Input } from "@/components/ui/Input";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/Alert";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/Select";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/lib/api-client";
import { FileText, Download, Calendar, Loader2 } from "lucide-react";
import { format, subDays } from "date-fns";

interface ReportType {
    id: string;
    name: string;
    description: string;
}

export default function ReportsPage() {
    const { showSuccess, showError } = useToast();

    // State
    const [reportTypes, setReportTypes] = useState<ReportType[]>([]);
    const [selectedType, setSelectedType] = useState<string>("");
    const [startDate, setStartDate] = useState(format(subDays(new Date(), 30), "yyyy-MM-dd"));
    const [endDate, setEndDate] = useState(format(new Date(), "yyyy-MM-dd"));
    const [formatType, setFormatType] = useState<"pdf" | "csv">("pdf");
    const [isGenerating, setIsGenerating] = useState(false);
    const [isLoadingTypes, setIsLoadingTypes] = useState(true);

    // Fetch Report Types
    useEffect(() => {
        const fetchTypes = async () => {
            try {
                const types = await apiFetch<ReportType[]>("/analytics/reports/types");
                setReportTypes(types);
                if (types.length > 0) setSelectedType(types[0].id);
            } catch (err) {
                console.error("Failed to load report types", err);
                showError("Error", "Failed to load report definitions");
            } finally {
                setIsLoadingTypes(false);
            }
        };
        fetchTypes();
    }, [showError]);

    const handleGenerate = async () => {
        if (!selectedType) {
            showError("Validation Error", "Please select a report type");
            return;
        }

        setIsGenerating(true);
        try {
            // We use fetch directly here to handle Blob response
            const token = localStorage.getItem("campus_nms_token");
            const response = await fetch("/api/v1/analytics/reports/generate", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    report_type: selectedType,
                    start_date: new Date(startDate).toISOString(),
                    end_date: new Date(endDate).toISOString(),
                    format: formatType
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.detail || "Report generation failed");
            }

            // Handle Blob download
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `report-${selectedType}-${format(new Date(), "yyyyMMdd")}.${formatType}`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            showSuccess("Report Generated", "Download started successfully.");
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Unknown error';
            console.error(err);
            showError("Generation Failed", errorMessage);
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="System Reports"
                subtitle="Generate analytics, usage, and compliance reports."
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Configuration Panel */}
                <div className="md:col-span-2">
                    <Card className="p-6 space-y-6">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label>Report Type</Label>
                                {isLoadingTypes ? (
                                    <div className="h-10 w-full animate-pulse bg-muted rounded-md" />
                                ) : (
                                    <Select value={selectedType} onValueChange={setSelectedType}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select a report type" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {reportTypes.map((type) => (
                                                <SelectItem key={type.id} value={type.id}>
                                                    {type.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                                <p className="text-sm text-muted-foreground">
                                    {reportTypes.find(t => t.id === selectedType)?.description}
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Start Date</Label>
                                    <Input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>End Date</Label>
                                    <Input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Format</Label>
                                <div className="flex gap-4">
                                    <Button
                                        variant={formatType === "pdf" ? "default" : "outline"}
                                        onClick={() => setFormatType("pdf")}
                                        className="w-32"
                                    >
                                        <FileText className="mr-2 h-4 w-4" /> PDF
                                    </Button>
                                    <Button
                                        variant={formatType === "csv" ? "default" : "outline"}
                                        onClick={() => setFormatType("csv")}
                                        className="w-32"
                                    >
                                        <FileText className="mr-2 h-4 w-4" /> CSV
                                    </Button>
                                </div>
                            </div>

                            <div className="pt-4">
                                <Button
                                    size="lg"
                                    className="w-full md:w-auto"
                                    onClick={handleGenerate}
                                    disabled={isGenerating || isLoadingTypes}
                                >
                                    {isGenerating ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            Generating...
                                        </>
                                    ) : (
                                        <>
                                            <Download className="mr-2 h-4 w-4" />
                                            Generate Report
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Sidebar / Info */}
                <div className="space-y-6">
                    <Card className="p-6 bg-[rgba(6,182,212,0.05)] border-[rgba(6,182,212,0.2)]">
                        <h3 className="font-semibold text-lg flex items-center mb-2">
                            <Calendar className="mr-2 h-5 w-5 text-primary" />
                            Scheduled Reports
                        </h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            Automated reports are sent via email every Monday at 08:00 AM.
                        </p>
                        <Button variant="outline" size="sm" className="w-full">
                            Configure Schedule
                        </Button>
                    </Card>

                    <Alert>
                        <AlertTitle>Note</AlertTitle>
                        <AlertDescription>
                            Reports covering more than 30 days may take up to 2 minutes to generate.
                        </AlertDescription>
                    </Alert>
                </div>
            </div>
        </PageContainer>
    );
}
