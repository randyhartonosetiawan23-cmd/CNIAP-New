import { Suspense } from "react";

export default function RadiusSessionsLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading sessions…</div>}>
            {children}
        </Suspense>
    );
}
