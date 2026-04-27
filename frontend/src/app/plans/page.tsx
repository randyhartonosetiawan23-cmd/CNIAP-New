import { permanentRedirect } from "next/navigation";

export default function LegacyPlansPage() {
    permanentRedirect("/hotspot/plans/internet");
}
