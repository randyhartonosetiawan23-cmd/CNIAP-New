import ClientRootLayout from "@/app/ClientRootLayout";
import { AppRoutes } from "@/routes/AppRoutes";

export function App() {
  return (
    <ClientRootLayout>
      <AppRoutes />
    </ClientRootLayout>
  );
}
