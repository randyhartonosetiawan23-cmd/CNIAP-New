"use client";

// [2026-05-17] engineer@sistem.id
// CHANGE  : Created high-fidelity premium IPAM Subnet Creation Page for '/ipam/subnets/new'.
// REASON  : Resolves dead-link route identified in the structure audit, enabling network administrators to provision new subnets.
// IMPACT  : ipam navigation flow, subnet provisioning pipeline
// REF     : none

import { useState } from "react";
import { useRouter } from "@/lib/next-compat";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/context/ToastContext";
import { apiFetch } from "@/lib/api-client";
import { ArrowLeft, Save, Network, Info, Shield, Tag, HelpCircle } from "lucide-react";

export default function NewSubnetPage() {
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Form states
    const [name, setName] = useState("");
    const [cidr, setCidr] = useState("");
    const [gateway, setGateway] = useState("");
    const [vlanId, setVlanId] = useState("");
    const [description, setDescription] = useState("");
    const [dhcpStart, setDhcpStart] = useState("");
    const [dhcpEnd, setDhcpEnd] = useState("");
    const [securityZone, setSecurityZone] = useState("trusted");
    const [rawTags, setRawTags] = useState("");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!name || !cidr) {
            showError("Validation Error", "Name and CIDR block are required fields.");
            return;
        }

        setIsSubmitting(true);
        try {
            const parsedVlanId = vlanId ? parseInt(vlanId, 10) : null;
            const tags = rawTags
                ? rawTags.split(",").map(t => t.trim()).filter(Boolean)
                : null;

            const payload = {
                name,
                cidr,
                gateway: gateway || null,
                vlan_id: parsedVlanId,
                description: description || null,
                dhcp_start: dhcpStart || null,
                dhcp_end: dhcpEnd || null,
                security_zone: securityZone,
                tags,
            };

            await apiFetch("/ipam/subnets", {
                method: "POST",
                body: JSON.stringify(payload),
            });

            showSuccess("Subnet Provisioned", `Subnet ${cidr} has been successfully registered.`);
            router.push("/ipam");
            router.refresh();
        } catch (err) {
            const errMsg = err instanceof Error ? err.message : "Failed to provision new subnet.";
            showError("Creation Failed", errMsg);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="New Subnet Provisioning"
                subtitle="Define and register a new CIDR block space into CNIAP's IPAM catalog."
                icon={Network}
                breadcrumbs={[
                    { label: "Provisioning" },
                    { label: "IPAM", href: "/ipam" },
                    { label: "New Subnet" }
                ]}
                actions={
                    <Button variant="ghost" onClick={() => router.push('/ipam')} disabled={isSubmitting}>
                        <ArrowLeft className="h-4 w-4 mr-2" /> Cancel & Back
                    </Button>
                }
            />

            <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
                {/* Form Main Area */}
                <div className="lg:col-span-2 space-y-6">
                    <Card className="p-6 space-y-6 bg-[#0c0c0e]/80 border-zinc-800 shadow-[0_4px_30px_rgba(0,0,0,0.8)]">
                        <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
                            <Info className="h-4 w-4 text-cyan-400" />
                            <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">Subnet Definition</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Subnet Name */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight flex items-center gap-1">
                                    Subnet Name <span className="text-cyan-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Server LAN, Office DHCP"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors"
                                />
                            </div>

                            {/* CIDR Block */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight flex items-center gap-1">
                                    CIDR Block <span className="text-cyan-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={cidr}
                                    onChange={(e) => setCidr(e.target.value)}
                                    placeholder="e.g. 192.168.10.0/24"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors font-mono"
                                />
                            </div>

                            {/* Gateway IP */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                    Gateway Address
                                </label>
                                <input
                                    type="text"
                                    value={gateway}
                                    onChange={(e) => setGateway(e.target.value)}
                                    placeholder="e.g. 192.168.10.1"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors font-mono"
                                />
                            </div>

                            {/* VLAN ID */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                    VLAN ID Mapping
                                </label>
                                <input
                                    type="number"
                                    value={vlanId}
                                    onChange={(e) => setVlanId(e.target.value)}
                                    placeholder="e.g. 100"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors"
                                />
                            </div>
                        </div>

                        {/* Description */}
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                Description
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Details about the routing allocation, location, or team assignment..."
                                rows={3}
                                className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors resize-none"
                            />
                        </div>
                    </Card>

                    {/* DHCP Scope Scope Card */}
                    <Card className="p-6 space-y-6 bg-[#0c0c0e]/80 border-zinc-800 shadow-[0_4px_30px_rgba(0,0,0,0.8)]">
                        <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
                            <Shield className="h-4 w-4 text-cyan-400" />
                            <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">Scope & Security Settings</h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* DHCP Start */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                    DHCP Range Start (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={dhcpStart}
                                    onChange={(e) => setDhcpStart(e.target.value)}
                                    placeholder="e.g. 192.168.10.10"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors font-mono"
                                />
                            </div>

                            {/* DHCP End */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                    DHCP Range End (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={dhcpEnd}
                                    onChange={(e) => setDhcpEnd(e.target.value)}
                                    placeholder="e.g. 192.168.10.250"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors font-mono"
                                />
                            </div>

                            {/* Security Zone */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight">
                                    Security Zone Profile
                                </label>
                                <select
                                    value={securityZone}
                                    onChange={(e) => setSecurityZone(e.target.value)}
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-cyan-500 transition-colors"
                                >
                                    <option value="trusted">Trusted (Internal Corporate)</option>
                                    <option value="dmz">DMZ (Public-Facing Services)</option>
                                    <option value="untrusted">Untrusted (Guest Hotspots / WAN)</option>
                                    <option value="restricted">Restricted (Management / POS)</option>
                                </select>
                            </div>

                            {/* Tags */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-zinc-400 uppercase tracking-tight flex items-center gap-1">
                                    <Tag className="h-3 w-3" /> Subnet Tags
                                </label>
                                <input
                                    type="text"
                                    value={rawTags}
                                    onChange={(e) => setRawTags(e.target.value)}
                                    placeholder="e.g. core, production, critical"
                                    className="w-full bg-[#141416] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-cyan-500 transition-colors"
                                />
                                <span className="text-[10px] text-zinc-500 block">Comma-separated tags for resource aggregation</span>
                            </div>
                        </div>
                    </Card>
                </div>

                {/* Sidebar Info & Submit */}
                <div className="space-y-6">
                    <Card className="p-6 bg-[#0c0c0e]/80 border-zinc-800 shadow-[0_4px_30px_rgba(0,0,0,0.8)]">
                        <h4 className="text-xs font-bold text-zinc-200 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <HelpCircle className="h-4 w-4 text-cyan-400" /> Provisioning Guide
                        </h4>
                        
                        <ul className="space-y-3 text-xs text-zinc-400 list-disc list-inside">
                            <li>Ensure the CIDR block does not overlap with existing registered subnets.</li>
                            <li>The VLAN ID must be previously allocated within the site VLAN catalog.</li>
                            <li>DHCP ranges must fall correctly within the CIDR boundary.</li>
                            <li>Subnets marked in untrusted zones are subject to strict firewall logging by eBPF agents.</li>
                        </ul>

                        <div className="border-t border-zinc-800 mt-6 pt-6 space-y-3">
                            <Button
                                type="submit"
                                disabled={isSubmitting}
                                className="w-full shadow-lg shadow-[rgba(6,182,212,0.2)] bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 rounded-lg flex items-center justify-center gap-2"
                            >
                                <Save className="h-4 w-4" />
                                {isSubmitting ? "Provisioning..." : "Provision Subnet"}
                            </Button>
                        </div>
                    </Card>
                </div>
            </form>
        </PageContainer>
    );
}
