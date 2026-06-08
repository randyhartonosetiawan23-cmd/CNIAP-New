import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router";
import { RootLayout } from "@/layouts/RootLayout";

const HomePage = lazy(() => import("@/app/page"));
const LoginPage = lazy(() => import("@/app/login/page"));
const DashboardPage = lazy(() => import("@/app/dashboard/page"));
const NotFoundPage = lazy(() => import("@/app/not-found"));

export function AppRoutes() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route element={<RootLayout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="dashboard/*" element={<DashboardPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
