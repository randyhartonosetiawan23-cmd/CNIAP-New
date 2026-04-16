import { apiFetch } from "@/lib/api-client";

export interface Faculty {
    id: string;
    name: string;
    code: string;
    description?: string;
    created_at?: string;
}

export interface Department {
    id: string;
    name: string;
    code: string;
    faculty_id: string;
    description?: string;
    faculty?: Faculty;
    created_at?: string;
}

export interface FacultyCreate {
    name: string;
    code: string;
    description?: string;
}

export interface DepartmentCreate {
    name: string;
    code: string;
    faculty_id: string;
    description?: string;
}

export const organizationApi = {
    // Faculties
    getFaculties: async (skip = 0, limit = 100): Promise<Faculty[]> => {
        return apiFetch<Faculty[]>(`/organization/faculties?skip=${skip}&limit=${limit}`);
    },
    getFaculty: async (id: string): Promise<Faculty> => {
        return apiFetch<Faculty>(`/organization/faculties/${id}`);
    },
    createFaculty: async (data: FacultyCreate): Promise<Faculty> => {
        return apiFetch<Faculty>("/organization/faculties", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },

    // Departments
    getDepartments: async (skip = 0, limit = 100, facultyId?: string): Promise<Department[]> => {
        const params = new URLSearchParams({ skip: String(skip), limit: String(limit) });
        if (facultyId) params.set("faculty_id", facultyId);
        return apiFetch<Department[]>(`/organization/departments?${params.toString()}`);
    },
    getDepartment: async (id: string): Promise<Department> => {
        return apiFetch<Department>(`/organization/departments/${id}`);
    },
    createDepartment: async (data: DepartmentCreate): Promise<Department> => {
        return apiFetch<Department>("/organization/departments", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
};
