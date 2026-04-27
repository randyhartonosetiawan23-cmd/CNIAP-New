import { permanentRedirect } from "next/navigation";

export default function LegacyNasPage() {
    permanentRedirect("/radius/nas");
}
