/* eslint-disable no-console */
import { useToast } from '@/context/ToastContext';
import type { WidgetAction } from '@/types/widget';
import { apiFetch } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';

export const useWidgetAction = () => {
    const router = useRouter();
    const { showSuccess, showError } = useToast();

    const executeAction = useCallback(async (action: WidgetAction, context: Record<string, unknown> = {}) => {
        // [DEBUG] Widget action execution - only in development
        if (process.env.NODE_ENV === 'development') {
            console.debug('[Widget Action]', action.action_type, context);
        }

        try {
            switch (action.action_type) {
                case 'navigate':
                    if (action.target) {
                        // Replace context params in URL (e.g., /host/{host_id})
                        let url = action.target;
                        Object.entries(context).forEach(([key, val]) => {
                            url = url.replace(`{${key}}`, String(val));
                        });
                        router.push(url);
                    }
                    break;

                case 'open_external':
                    if (action.target) {
                        let url = action.target;
                        Object.entries(context).forEach(([key, val]) => {
                            url = url.replace(`{${key}}`, String(val));
                        });
                        window.open(url, '_blank', 'noopener,noreferrer');
                    }
                    break;

                case 'api_call':
                    if (action.target) {
                        // Merge static params with dynamic context
                        const body = { ...(action.params || {}), ...context };
                        await apiFetch(action.target, {
                            method: 'POST', // Default to POST for actions
                            body: JSON.stringify(body),
                        });
                        showSuccess('Action Executed', action.label || 'The operation completed successfully.');
                    }
                    break;

                case 'emit_event':
                    // Dispatch custom event for other widgets to listen
                    const event = new CustomEvent(action.target || 'widget-event', { detail: { ...action.params, ...context } });
                    window.dispatchEvent(event);
                    break;

                default:
                    console.warn('Unknown action type:', action);
            }
        } catch (err) {
            console.error('Action Failed:', err);
            showError('Action Failed', (err as Error).message);
        }
    }, [router, showSuccess, showError]);

    return { executeAction };
};
