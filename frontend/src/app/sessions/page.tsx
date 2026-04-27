import { permanentRedirect } from "next/navigation";

export default function LegacySessionsPage() {
    permanentRedirect("/radius/sessions");
}
