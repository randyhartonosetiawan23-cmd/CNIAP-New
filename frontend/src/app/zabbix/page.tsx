import { permanentRedirect } from "next/navigation";

export default function LegacyZabbixPage() {
    permanentRedirect("/infrastructure/zabbix");
}
