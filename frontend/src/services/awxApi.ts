import { apiFetch } from '@/utils/api';

export interface AWXTemplate {
    id: number;
    name: string;
    description: string;
    playbook: string;
    ask_variables_on_launch: boolean;
    ask_limit_on_launch: boolean;
}

export interface AWXJobLaunch {
    job_id: number;
    status: string;
    message: string;
    url: string;
    created_at: string;
}

export interface AWXJobStatus {
    job_id: number;
    status: string;
    started: string | null;
    finished: string | null;
    elapsed: number;
    failed: boolean;
    can_view_stdout: boolean;
}

// API prefix sesuai backend router: /automation/awx
const AWX_PREFIX = '/automation/awx';

export const awxApi = {
    // Templates
    listTemplates: async () => {
        return apiFetch<AWXTemplate[]>(`${AWX_PREFIX}/templates`);
    },

    // Job Trigger
    launchJob: async (templateId: number, extraVars: Record<string, unknown> = {}, limit?: string) => {
        return apiFetch<AWXJobLaunch>(`${AWX_PREFIX}/jobs/trigger`, {
            method: 'POST',
            body: JSON.stringify({
                template_id: templateId,
                extra_vars: extraVars,
                limit: limit
            })
        });
    },

    // Job Status
    getJobStatus: async (jobId: number) => {
        return apiFetch<AWXJobStatus>(`${AWX_PREFIX}/jobs/${jobId}/status`);
    },

    // Job Output
    getJobStdout: async (jobId: number) => {
        return apiFetch<{ job_id: number; stdout: string }>(`${AWX_PREFIX}/jobs/${jobId}/stdout`);
    }
};
