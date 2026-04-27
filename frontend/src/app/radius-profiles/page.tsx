import { permanentRedirect } from "next/navigation";

export default function LegacyRadiusProfilesPage() {
    permanentRedirect("/radius/profiles");
}
