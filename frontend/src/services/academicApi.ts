import { apiFetch } from "@/lib/api-client";

// ============================================================
// TYPE DEFINITIONS — Aligned with backend schemas (2026-04-21)
// ============================================================

export interface AcademicYear {
    id: string;
    /** e.g. "2026/2027" — maps to `academic_year` on the model */
    name: string;
    start_date: string;
    end_date: string;
    is_active: boolean;
}

export interface Semester {
    id: string;
    name: string;
    academic_year_id: string;
    is_active: boolean;
    academic_year?: AcademicYear;
}

export interface ExamSchedule {
    id: string;
    name: string;
    semester_id?: string;
    start_time: string;
    end_time: string;
    location_ids: string[];
    policy_id?: string;
    is_active: boolean;
    semester?: Semester;
}

export interface CreateAcademicYearPayload {
    name: string;
    start_date: string;
    end_date: string;
}

export interface CreateSemesterPayload {
    name: string;
    academic_year_id: string;
}

export interface CreateExamPayload {
    name: string;
    semester_id: string;
    start_time: string;
    end_time: string;
    location_ids: string[];
    policy_id: string;
}

// ============================================================
// API CLIENT
// ============================================================

export const academicApi = {
    // --- Academic Years ---
    getYears: async (params?: { skip?: number; limit?: number }) => {
        const qs = new URLSearchParams();
        if (params?.skip !== undefined) qs.set("skip", String(params.skip));
        if (params?.limit !== undefined) qs.set("limit", String(params.limit));
        const query = qs.toString() ? `?${qs.toString()}` : "";
        return apiFetch<AcademicYear[]>(`/academic/years${query}`);
    },
    createYear: async (data: CreateAcademicYearPayload) =>
        apiFetch<AcademicYear>("/academic/years", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    // --- Semesters ---
    getSemesters: async (params?: { year_id?: string; skip?: number; limit?: number }) => {
        const qs = new URLSearchParams();
        if (params?.year_id) qs.set("year_id", params.year_id);
        if (params?.skip !== undefined) qs.set("skip", String(params.skip));
        if (params?.limit !== undefined) qs.set("limit", String(params.limit));
        const query = qs.toString() ? `?${qs.toString()}` : "";
        return apiFetch<Semester[]>(`/academic/semesters${query}`);
    },
    createSemester: async (data: CreateSemesterPayload) =>
        apiFetch<Semester>("/academic/semesters", {
            method: "POST",
            body: JSON.stringify(data),
        }),

    // --- Exam Schedules ---
    getExams: async (params?: { active_only?: boolean; skip?: number; limit?: number }) => {
        const qs = new URLSearchParams();
        if (params?.active_only) qs.set("active_only", "true");
        if (params?.skip !== undefined) qs.set("skip", String(params.skip));
        if (params?.limit !== undefined) qs.set("limit", String(params.limit));
        const query = qs.toString() ? `?${qs.toString()}` : "";
        return apiFetch<ExamSchedule[]>(`/academic/exams${query}`);
    },
    createExam: async (data: CreateExamPayload) =>
        apiFetch<ExamSchedule>("/academic/exams", {
            method: "POST",
            body: JSON.stringify(data),
        }),
    toggleExamMode: async (examId: string, enable: boolean) =>
        apiFetch<{ status: string; is_active: boolean }>(
            `/academic/exams/${examId}/toggle`,
            { method: "POST", body: JSON.stringify({ enable }) }
        ),
};

export default academicApi;
