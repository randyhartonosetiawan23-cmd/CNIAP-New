import { permanentRedirect } from "next/navigation";

export default function LegacyRadiusDashboardPage() {
    permanentRedirect("/radius");
}
