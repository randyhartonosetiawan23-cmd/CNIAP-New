import { permanentRedirect } from "next/navigation";

export default function LegacyProfilesPage() {
    permanentRedirect("/hotspot/profiles");
}
