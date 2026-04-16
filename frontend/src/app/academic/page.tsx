"use client";

import { format } from "date-fns";
import { motion } from "framer-motion";
import { AlertTriangle, Calendar, Monitor, Play, Plus, Shield, Square, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import academicApi, { type AcademicYear, type Semester, type ExamSchedule } from "@/services/academicApi";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { CalendarPolicyView } from "@/components/features/academic/CalendarPolicyView";

export default function AcademicPage() {
    const [activeTab, setActiveTab] = useState<"calendar" | "exams" | "semesters" | "years">("calendar");

    // Data State
    const [years, setYears] = useState<AcademicYear[]>([]);
    const [semesters, setSemesters] = useState<Semester[]>([]);
    const [exams, setExams] = useState<ExamSchedule[]>([]);

    // Loading State
    const [isLoading, setIsLoading] = useState(false);
    // Toggle processing state
    const [processingId, setProcessingId] = useState<string | null>(null);

    useEffect(() => {
        const fetchData = async () => {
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
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [activeTab]);

    // Actions
    const handleToggleExam = async (exam: ExamSchedule) => {
        if (processingId) return;
        setProcessingId(exam.id);
        try {
            const newState = !exam.is_active;
            await academicApi.toggleExamMode(exam.id, newState);
            // Update local state
            setExams((prev) =>
                prev.map((e) => e.id === exam.id ? { ...e, is_active: newState } : e)
            );
        } catch (error: unknown) {
            console.error("Failed to toggle exam mode", error);
            alert("Failed to toggle exam mode");
        } finally {
            setProcessingId(null);
        }
    };


    return (
        <PageContainer>
            <PageHeader
                title="Academic Management"
                subtitle="Manage academic years, semesters, and exam schedules (bandwidth boosting & policy enforcement)."
                icon={Calendar}
                breadcrumbs={[{ label: "Academic" }]}
                actions={
                    <button
                        className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105 active:scale-95 shadow-lg shadow-primary/20"
                        style={{ background: "var(--gradient-primary)", color: "white" }}
                    >
                        <Plus className="w-4 h-4" />
                        Create New
                    </button>
                }
            />

            {/* Tabs */}
            <div className="flex gap-1 p-1 rounded-xl w-fit" style={{ background: "var(--color-background-secondary)", border: "1px solid var(--color-border)" }}>
                {["calendar", "exams", "semesters", "years"].map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab as typeof activeTab)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${activeTab === tab ? "shadow-md" : "hover:bg-white/5"
                            }`}
                        style={{
                            background: activeTab === tab ? "var(--color-card)" : "transparent",
                            color: activeTab === tab ? "var(--color-primary)" : "var(--color-foreground-muted)",
                        }}
                    >
                        {tab.charAt(0).toUpperCase() + tab.slice(1)}
                    </button>
                ))}
            </div>

            {/* Content Area */}
            <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
            >
                {isLoading ? (
                    <div className="text-center py-20 opacity-50">Loading...</div>
                ) : (
                    <>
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
                                {exams.length === 0 && <div className="p-8 text-center opacity-50">No exam schedules found.</div>}
                                {exams.map((exam) => (
                                    <div
                                        key={exam.id}
                                        className="p-6 rounded-2xl border flex flex-col md:flex-row gap-6 items-start md:items-center justify-between transition-all hover:shadow-lg"
                                        style={{
                                            background: "var(--color-card)",
                                            borderColor: exam.is_active ? "var(--color-primary)" : "var(--color-border)",
                                            boxShadow: exam.is_active ? "0 0 20px -10px var(--color-primary)" : "none"
                                        }}
                                    >
                                        <div className="space-y-2">
                                            <div className="flex items-center gap-3">
                                                <h3 className="text-lg font-bold" style={{ color: "var(--color-foreground)" }}>{exam.name}</h3>
                                                {exam.is_active ? (
                                                    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-green-500/20 text-green-500 border border-green-500/20 flex items-center gap-1">
                                                        <Zap className="w-3 h-3" /> ACTIVE
                                                    </span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-gray-500/10 text-gray-500 border border-gray-500/20">
                                                        INACTIVE
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap gap-4 text-sm" style={{ color: "var(--color-foreground-muted)" }}>
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar className="w-4 h-4" />
                                                    {format(new Date(exam.start_time), "MMM d, yyyy HH:mm")} - {format(new Date(exam.end_time), "HH:mm")}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <Monitor className="w-4 h-4" />
                                                    {exam.location_ids.length} Locations
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <Shield className="w-4 h-4" />
                                                    Policy: {exam.policy_id || "None"}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4 w-full md:w-auto">
                                            {exam.is_active && (
                                                <div className="px-4 py-2 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-500 text-xs font-bold flex items-center gap-2 animate-pulse">
                                                    <AlertTriangle className="w-4 h-4" />
                                                    EXAM MODE ENFORCED
                                                </div>
                                            )}

                                            <button
                                                onClick={() => handleToggleExam(exam)}
                                                disabled={processingId === exam.id}
                                                className={`
                                            flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all w-full md:w-auto justify-center
                                            ${exam.is_active
                                                        ? "bg-red-500/10 text-red-500 hover:bg-red-500/20 border border-red-500/20"
                                                        : "bg-green-500/10 text-green-500 hover:bg-green-500/20 border border-green-500/20"}
                                        `}
                                            >
                                                {processingId === exam.id ? (
                                                    "Processing..."
                                                ) : exam.is_active ? (
                                                    <><Square className="w-4 h-4 fill-current" /> Stop Exam</>
                                                ) : (
                                                    <><Play className="w-4 h-4 fill-current" /> Start Exam</>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === "semesters" && (
                            <div className="grid gap-4">
                                {semesters.length === 0 && <div className="p-8 text-center opacity-50">No semesters found.</div>}
                                {semesters.map((sem) => (
                                    <div key={sem.id} className="p-4 rounded-xl border flex justify-between items-center" style={{ background: "var(--color-card)", borderColor: "var(--color-border)" }}>
                                        <div>
                                            <h3 className="font-bold">{sem.name}</h3>
                                            <p className="text-sm opacity-60">Academic Year: {sem.academic_year?.name || sem.academic_year_id}</p>
                                        </div>
                                        <div className={`px-2 py-1 rounded text-xs font-bold ${sem.is_active ? "text-green-500 bg-green-500/10" : "text-gray-500"}`}>
                                            {sem.is_active ? "ACTIVE" : "INACTIVE"}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === "years" && (
                            <div className="grid gap-4">
                                {years.length === 0 && <div className="p-8 text-center opacity-50">No academic years found.</div>}
                                {years.map((year) => (
                                    <div key={year.id} className="p-4 rounded-xl border flex justify-between items-center" style={{ background: "var(--color-card)", borderColor: "var(--color-border)" }}>
                                        <div>
                                            <h3 className="font-bold">{year.name}</h3>
                                            <p className="text-sm opacity-60">
                                                {format(new Date(year.start_date), "MMM yyyy")} - {format(new Date(year.end_date), "MMM yyyy")}
                                            </p>
                                        </div>
                                        <div className={`px-2 py-1 rounded text-xs font-bold ${year.is_active ? "text-green-500 bg-green-500/10" : "text-gray-500"}`}>
                                            {year.is_active ? "ACTIVE" : "INACTIVE"}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </motion.div>
        </PageContainer>
    );
}
