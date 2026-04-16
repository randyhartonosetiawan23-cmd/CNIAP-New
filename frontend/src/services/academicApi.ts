import { apiFetch } from "@/lib/api-client";

export interface AcademicYear {
    id: string;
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

export interface CreateExamPayload {
    name: string;
    semester_id: string;
    start_time: string;
    end_time: string;
    location_ids: string[];
    policy_id: string;
}

export const academicApi = {
    // Years
    getYears: async () => {
        const data = await apiFetch<AcademicYear[]>("/academic/years");
        return data;
    },
    createYear: async (data: { name: string; start: string; end: string }) => {
        const res = await apiFetch<AcademicYear>("/academic/years", { method: "POST", body: JSON.stringify(data) });
        return res;
    },

    // Semesters
    getSemesters: async (yearId?: string) => {
        // Build query string manually or assume apiFetch handles params? 
        // apiFetch only takes RequestInit. We need to append query params.
        const query = yearId ? `?year_id=${yearId}` : "";
        const data = await apiFetch<Semester[]>(`/academic/semesters${query}`);
        return data;
    },
    createSemester: async (data: { name: string; year_id: string }) => {
        const res = await apiFetch<Semester>("/academic/semesters", { method: "POST", body: JSON.stringify(data) });
        return res;
    },

    // Exams
    getExams: async (activeOnly = false) => {
        const query = activeOnly ? `?active_only=true` : "";
        const data = await apiFetch<ExamSchedule[]>(`/academic/exams${query}`);
        return data;
    },
    createExam: async (data: CreateExamPayload) => {
        const res = await apiFetch<ExamSchedule>("/academic/exams", { method: "POST", body: JSON.stringify(data) });
        return res;
    },
    toggleExamMode: async (examId: string, enable: boolean) => {
        const res = await apiFetch<{ status: string; is_active: boolean }>(
            `/academic/exams/${examId}/toggle`,
            { method: "POST", body: JSON.stringify({ enable }) }
        );
        return res;
    },
};

export default academicApi;
