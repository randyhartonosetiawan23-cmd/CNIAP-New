import { permanentRedirect } from "next/navigation";

export default function LegacyVouchersPage() {
    permanentRedirect("/hotspot/vouchers");
}
