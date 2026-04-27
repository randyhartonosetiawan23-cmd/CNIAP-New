import { permanentRedirect } from "next/navigation";

export default function LegacyRadiusUsersPage() {
    permanentRedirect("/radius/users");
}
