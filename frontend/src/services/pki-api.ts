// [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Represent configured router credentials by count instead of returning bearer-token values.
// REASON  : Frontend contracts must not receive reusable authentication secrets.
// IMPACT  : PKI status dashboard configuration summary.
// REF     : PKI-SECRET-HARDENING-2026-07-27

import { apiFetch } from '@/lib/api-client';

export interface SSLDetails {
  subject_cn: string;
  issuer_cn: string;
  start_date: string;
  end_date: string;
  fingerprint_sha256: string;
  serial_number: string;
  sans: string[];
}

export interface DeploymentVersion {
  fingerprint: string;
  created_at: string;
  details: SSLDetails;
}

export interface RouterSyncLog {
  client_ip: string;
  last_pulled_file: string;
  timestamp: string;
}

export interface PKIConfigDetails {
  router_token_count: number;
  allowed_ips: string[];
  publisher_ips: string[];
}

export interface PKIStatusResponse {
  active_certificate: SSLDetails | null;
  versions: DeploymentVersion[];
  sync_logs: RouterSyncLog[];
  config: PKIConfigDetails;
}

export interface PKIUploadManualResponse {
  message: string;
  manifest: {
    id: string;
    hostname: string;
    fingerprint_sha256: string;
    not_before: string;
    not_after: string;
    certificate_file: string;
    private_key_file: string;
    chain_file: string;
  };
}

export const pkiApi = {
  getStatus: async (identifier: string = 'hotspot-politala') => {
    return apiFetch<PKIStatusResponse>(`/certificates/${identifier}/status`, {
      method: 'GET',
    });
  },

  uploadManual: async (
    identifier: string = 'hotspot-politala',
    payload: { certificate_pem: string; private_key_pem: string }
  ) => {
    return apiFetch<PKIUploadManualResponse>(`/certificates/${identifier}/upload-manual`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
