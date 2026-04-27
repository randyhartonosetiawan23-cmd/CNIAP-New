import { permanentRedirect } from "next/navigation";

export default function LegacyDashboardSessionsPage() {
    permanentRedirect("/radius/sessions?view=explorer");
}
