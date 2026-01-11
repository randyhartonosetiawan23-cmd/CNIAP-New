"use client";

import React from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { BarChart, Bar, ResponsiveContainer, XAxis, Tooltip } from "recharts";

const data = [
    { name: "Staff", users: 1500 },
    { name: "Student", users: 3200 },
    { name: "Guest", users: 450 },
    { name: "IoT", users: 800 },
];

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

const UsersWidget = (_props: EnterpriseWidgetProps) => {
    return (
        <GlassCard className="h-full w-full p-4 flex flex-col">
            <h3 className="text-lg font-semibold text-foreground mb-4">User Distribution</h3>

            <div className="flex-1 min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data}>
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: 'var(--color-text-secondary)', fontSize: 10 }}
                        />
                        <Tooltip
                            cursor={{ fill: 'var(--color-surface-highlight)', opacity: 0.4 }}
                            contentStyle={{
                                backgroundColor: 'var(--color-surface)',
                                borderColor: 'var(--color-border)',
                                borderRadius: '8px',
                                color: 'var(--color-text-primary)'
                            }}
                        />
                        <Bar
                            dataKey="users"
                            fill="var(--color-primary)"
                            radius={[4, 4, 0, 0]}
                            barSize={40}
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </GlassCard>
    );
}

export default UsersWidget;
