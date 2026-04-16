import { apiFetch } from "@/lib/api-client";

export interface Session {
    id: number;
    token_id: string;
    ip_address: string;
    device_name?: string;
    created_at: string;
    last_activity_at: string;
    expires_at: string;
    is_active: boolean;
}

export interface SessionListResponse {
    sessions: Session[];
    total: number;
}

export const authApi = {
    /**
     * Change user password
     */
    changePassword: async (currentPassword: string, newPassword: string) => {
        return apiFetch("/auth/password/change", {
            method: "POST",
            body: JSON.stringify({
                current_password: currentPassword,
                new_password: newPassword,
            }),
        });
    },

    /**
     * List active sessions
     */
    getSessions: async (): Promise<SessionListResponse> => {
        return apiFetch<SessionListResponse>("/auth/sessions");
    },

    /**
     * Revoke a specific session
     */
    revokeSession: async (sessionId: number) => {
        return apiFetch(`/auth/sessions/${sessionId}`, {
            method: "DELETE",
        });
    },

    /**
     * Setup MFA - Returns secret and QR code URI
     */
    setupMfa: async (): Promise<{ secret: string; provisioning_uri: string }> => {
        return apiFetch("/auth/mfa/setup", { method: "POST" });
    },

    /**
     * Verify and Enable MFA
     */
    verifyMfa: async (otpCode: string) => {
        return apiFetch("/auth/mfa/enable", {
            method: "POST",
            body: JSON.stringify({ otp_code: otpCode }),
        });
    },

    /**
     * Disable MFA
     *
     * [SECURITY] Requires verification via:
     * - Current TOTP code (6 digits), OR
     * - Recovery code (xxxx-xxxx format)
     */
    disableMfa: async (verificationCode: string) => {
        return apiFetch("/auth/mfa", {
            method: "DELETE",
            body: JSON.stringify({ verification_code: verificationCode }),
        });
    },
};
