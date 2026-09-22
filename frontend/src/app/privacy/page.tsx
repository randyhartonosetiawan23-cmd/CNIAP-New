// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Shield } from "@/lib/icons";

export default function PrivacyPage() {
 return (
 <PageContainer className="max-w-4xl">
 <PageHeader
 title="Privacy Policy"
 subtitle="How CNIAP handles operational and user-related data."
 icon={Shield}
 />

 <Card className="p-6 space-y-4 text-sm leading-relaxed text-muted-foreground">
 <p>
 The platform collects minimum required operational data to deliver authentication,
 access control, monitoring, and security analysis capabilities.
 </p>
 <p>
 Data is processed for service delivery, incident response, auditing, and compliance.
 Access to administrative data is restricted based on role and authorization.
 </p>
 <p>
 Sensitive fields are protected according to platform security controls and retention
 policy. Requests regarding data handling should be directed to system administrators.
 </p>
 </Card>
 </PageContainer>
 );
}
