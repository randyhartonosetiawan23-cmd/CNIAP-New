import { permanentRedirect } from "next/navigation";

interface PageProps {
    params: Promise<{ username: string }>;
}

export default async function LegacyRadiusUserDetailPage(props: PageProps) {
    const { username } = await props.params;
    permanentRedirect(`/radius/users/${encodeURIComponent(username)}`);
}
