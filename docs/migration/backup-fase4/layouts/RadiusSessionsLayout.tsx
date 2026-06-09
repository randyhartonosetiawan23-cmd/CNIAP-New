import { Suspense } from "react";
import { Outlet } from "react-router";

export function RadiusSessionsLayout() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading sessions...</div>}>
      <Outlet />
    </Suspense>
  );
}
