"use client";

import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { FileText } from "lucide-react";

export default function TermsPage() {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Terms of Service"
        subtitle="Service usage terms for CNIAP platform and captive portal access."
        icon={FileText}
      />

      <Card className="p-6 space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>
          By accessing this platform, users agree to comply with campus network policies,
          acceptable use standards, and applicable regulations.
        </p>
        <p>
          Account sharing, unauthorized access attempts, service abuse, and network disruption
          are prohibited and may result in access revocation and administrative action.
        </p>
        <p>
          Operational logs may be retained for security, incident response, and compliance
          verification. Continued use indicates acceptance of these terms.
        </p>
      </Card>
    </PageContainer>
  );
}
