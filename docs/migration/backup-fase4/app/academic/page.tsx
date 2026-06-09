"use client";

import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { Calendar, Monitor, Play, Plus, Shield, Square, Zap, RefreshCw, GraduationCap } from "lucide-react";
import React, { useEffect, useState, useCallback } from "react";
import academicApi, { type AcademicYear, type Semester, type ExamSchedule } from "@/services/academic-api";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { CalendarPolicyView } from "@/components/features/academic/CalendarPolicyView";
import { useToast } from "@/context/ToastContext";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export default function AcademicPage() {
    const [activeTab, setActiveTab] = useState<"calendar" | "exams" | "semesters" | "years">("calendar");
    const { showSuccess, showError } = useToast();

    // Data State
    const [years, setYears] = useState<AcademicYear[]>([]);
    const [semesters, setSemesters] = useState<Semester[]>([]);
    const [exams, setExams] = useState<ExamSchedule[]>([]);

    // Loading State
    const [isLoading, setIsLoading] = useState(false);
    // Toggle processing state
    const [processingId, setProcessingId] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            if (activeTab === "years") {
                const data = await academicApi.getYears();
                setYears(data);
            } else if (activeTab === "semesters") {
                const data = await academicApi.getSemesters();
                setSemesters(data);
            } else if (activeTab === "exams" || activeTab === "calendar") {
                const data = await academicApi.getExams();
                setExams(data);
            }
        } catch (error: unknown) {
            console.error("Failed to fetch academic data", error);
            showError("Fetch Error", "Failed to load academic records. AI Engine might be offline.");
        } finally {
            setIsLoading(false);
        }
    }, [activeTab, showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    // Actions
    const handleToggleExam = async (exam: ExamSchedule) => {
        if (processingId) return;
        setProcessingId(exam.id);
        try {
            const newState = !exam.is_active;
            await academicApi.toggleExamMode(exam.id, newState);
            
            showSuccess(
                newState ? "Exam Mode Active" : "Exam Mode Stopped", 
                `${exam.name} policy enforcement has been ${newState ? 'activated' : 'deactivated'}.`
            );

            // Update local state
            setExams((prev) =>
                prev.map((e) => e.id === exam.id ? { ...e, is_active: newState } : e)
            );
        } catch (error: unknown) {
            console.error("Failed to toggle exam mode", error);
            showError("Enforcement Failed", "Could not synchronize policy state with the network gateway.");
        } finally {
            setProcessingId(null);
        }
    };


    return (
        <PageContainer>
            <PageHeader
                title="Academic Management"
                subtitle="Manage academic years, semesters, and exam schedules (bandwidth boosting & policy enforcement)."
                icon={GraduationCap}
                breadcrumbs={[{ label: "Operations" }, { label: "Academic" }]}
                actions={
                    <div className="flex items-center gap-3">
                        <Button 
                            variant="secondary" 
                            leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
                            onClick={fetchData}
                        >
                            Refresh
                        </Button>
                        <Button
                            variant="default"
                            leftIcon={<Plus className="w-4 h-4" />}
                        >
                            Create New
                        </Button>
                    </div>
                }
            />

            {/* Tabs Container */}
            <div className="flex flex-col gap-6">
                <div className="flex gap-1 p-1 rounded-xl w-fit bg-surface-1/50 border border-[rgba(255,255,255,0.05)] backdrop-blur-md">
                    {["calendar", "exams", "semesters", "years"].map((tab) => (
                        <button
                            key={tab}
                            id={`tab-${tab}`}
                            onClick={() => setActiveTab(tab as typeof activeTab)}
                            className={`px-6 py-2 rounded-lg text-sm font-black uppercase tracking-widest transition-all duration-300 ${activeTab === tab 
                                ? "bg-primary text-primary-foreground shadow-lg shadow-[rgba(6,182,212,0.2)] scale-[1.02]" 
                                : "text-foreground-muted hover:text-foreground hover:bg-[rgba(255,255,255,0.05)]"
                                }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Content Area */}
                <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="min-h-[400px]"
                >
                    <AnimatePresence mode="wait">
                        {isLoading ? (
                            <motion.div 
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="flex flex-col items-center justify-center py-32 gap-4"
                            >
                                <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                                <p className="text-sm font-medium text-foreground-muted">Synchronizing with academic engine...</p>
                            </motion.div>
                        ) : (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="space-y-4"
                            >
                                {activeTab === "calendar" && (
                                    <CalendarPolicyView 
                                        exams={exams} 
                                        onSelectExam={(_exam) => {
                                            setActiveTab("exams");
                                        }}
                                    />
                                )}
                                
                                {activeTab === "exams" && (
                                    <div className="grid gap-4">
                                        {exams.length === 0 && (
                                            <div className="p-20 text-center bg-surface-1/50 rounded-3xl border border-dashed border-border text-foreground-muted">
                                                No active exam schedules detected for this period.
                                            </div>
                                        )}
                                        {exams.map((exam, idx) => (
                                            <motion.div
                                                key={exam.id}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: idx * 0.05 }}
                                                className={`p-6 rounded-2xl border flex flex-col md:flex-row gap-6 items-start md:items-center justify-between transition-all group glass-card-interactive ${
                                                    exam.is_active ? "border-[rgba(6,182,212,0.4)] ring-1 ring-[rgba(6,182,212,0.2)] bg-[rgba(6,182,212,0.05)]" : ""
                                                }`}
                                            >
                                                <div className="space-y-3">
                                                    <div className="flex items-center gap-3">
                                                        <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">{exam.name}</h3>
                                                        {exam.is_active ? (
                                                            <Badge variant="success" className="animate-pulse">
                                                                <Zap className="w-3 h-3 mr-1" /> ENFORCED
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="muted">STAGING</Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-foreground-muted">
                                                        <div className="flex items-center gap-1.5 bg-[rgba(0,0,0,0.2)] px-2 py-1 rounded-md border border-[rgba(255,255,255,0.05)]">
                                                            <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                                            {format(new Date(exam.start_time), "MMM d, HH:mm")} — {format(new Date(exam.end_time), "HH:mm")}
                                                        </div>
                                                        <div className="flex items-center gap-1.5 bg-[rgba(0,0,0,0.2)] px-2 py-1 rounded-md border border-[rgba(255,255,255,0.05)]">
                                                            <Monitor className="w-3.5 h-3.5 text-indigo-400" />
                                                            {exam.location_ids.length} Active Nodes
                                                        </div>
                                                        <div className="flex items-center gap-1.5 bg-[rgba(0,0,0,0.2)] px-2 py-1 rounded-md border border-[rgba(255,255,255,0.05)]">
                                                            <Shield className="w-3.5 h-3.5 text-emerald-400" />
                                                            Policy: {exam.policy_id || "Default"}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-4 w-full md:w-auto">
                                                    <Button
                                                        id={`btn-toggle-exam-${exam.id}`}
                                                        variant={exam.is_active ? "destructive" : "default"}
                                                        onClick={() => handleToggleExam(exam)}
                                                        isLoading={processingId === exam.id}
                                                        className="w-full md:w-auto min-w-[140px]"
                                                        leftIcon={exam.is_active ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                                                    >
                                                        {exam.is_active ? "Stop Exam" : "Start Exam"}
                                                    </Button>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}

                                {activeTab === "semesters" && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {semesters.map((sem, idx) => (
                                            <motion.div 
                                                key={sem.id}
                                                initial={{ opacity: 0, scale: 0.95 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                transition={{ delay: idx * 0.03 }}
                                                className="p-5 rounded-2xl border border-[rgba(255,255,255,0.05)] bg-white/[0.03] backdrop-blur-md hover:bg-white/[0.05] hover:border-[rgba(6,182,212,0.3)] transition-all group cursor-default"
                                            >
                                                <div className="flex justify-between items-start mb-3">
                                                    <h3 className="font-bold text-foreground group-hover:text-primary transition-colors">{sem.name}</h3>
                                                    <Badge variant={sem.is_active ? "success" : "muted"}>
                                                        {sem.is_active ? "ACTIVE" : "PAST"}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-foreground-muted mb-4">
                                                    Academic Year: <span className="text-foreground">{sem.academic_year?.name || sem.academic_year_id}</span>
                                                </p>
                                                <div className="w-full h-1 bg-[rgba(255,255,255,0.05)] rounded-full overflow-hidden">
                                                    <div className={`h-full ${sem.is_active ? 'bg-primary' : 'bg-foreground-muted/20'}`} style={{ width: sem.is_active ? '65%' : '100%' }} />
                                                </div>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}

                                {activeTab === "years" && (
                                    <div className="grid gap-3">
                                        {years.map((year, idx) => (
                                            <motion.div 
                                                key={year.id} 
                                                initial={{ opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: idx * 0.05 }}
                                                className="p-4 rounded-xl border border-[rgba(255,255,255,0.05)] bg-white/[0.03] backdrop-blur-md flex justify-between items-center group hover:bg-white/[0.05] hover:border-[rgba(6,182,212,0.3)] transition-all"
                                            >
                                                <div className="flex items-center gap-4">
                                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${year.is_active ? 'bg-[rgba(6,182,212,0.2)] text-primary' : 'bg-[rgba(255,255,255,0.05)] text-foreground-muted'}`}>
                                                        <Calendar className="w-5 h-5" />
                                                    </div>
                                                    <div>
                                                        <h3 className="font-bold text-foreground">{year.name}</h3>
                                                        <p className="text-xs text-foreground-muted">
                                                            {format(new Date(year.start_date), "MMMM yyyy")} — {format(new Date(year.end_date), "MMMM yyyy")}
                                                        </p>
                                                    </div>
                                                </div>
                                                <Badge variant={year.is_active ? "success" : "muted"} className="font-bold">
                                                    {year.is_active ? "CURRENT" : "ARCHIVED"}
                                                </Badge>
                                            </motion.div>
                                        ))}
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </motion.div>
            </div>
        </PageContainer>
    );
}
