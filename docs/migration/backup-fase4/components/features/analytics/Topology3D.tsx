"use client";

import React, { useEffect, useMemo, useState } from "react";
import ReactECharts from "echarts-for-react";
import "echarts-gl";
import { Card } from "@/components/ui/Card";
import { apiFetch } from "@/lib/api-client";

export default function Topology3D() {
    const [nodes, setNodes] = useState<Array<{ id: string; label: string }>>([]);
    const [edges, setEdges] = useState<Array<{ source: string; target: string }>>([]);
    const [loading, setLoading] = useState(true);
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        let isMounted = true;
        const fetchTopology = async () => {
            try {
                setHasError(false);
                const result = await apiFetch<{ nodes: { id: string; label: string }[]; edges: { source: string; target: string }[] }>(
                    "/topology/visual/enhanced"
                );
                if (isMounted) {
                    setNodes(result.nodes || []);
                    setEdges(result.edges || []);
                }
            } catch {
                if (isMounted) {
                    setNodes([]);
                    setEdges([]);
                    setHasError(true);
                }
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        fetchTopology();
        return () => {
            isMounted = false;
        };
    }, []);

    const degreeMap = useMemo(() => {
        const degree = new Map<string, number>();
        edges.forEach((edge) => {
            degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
            degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
        });
        return degree;
    }, [edges]);

    const option = useMemo(() => {
        const categories = [{ name: "Nodes" }];

        return {
            backgroundColor: "transparent",
            tooltip: {
                show: true,
                backgroundColor: "var(--color-card)",
                borderColor: "var(--color-border)",
                borderWidth: 1,
                textStyle: { color: "var(--color-foreground)" },
                formatter: (params: unknown) => {
                    const p = params as { color: string; name: string; data: { value: number; displayName?: string } };
                    const label = p.data.displayName || p.name;
                    return `
            <div style="font-weight:600; color: var(--color-foreground)">${label}</div>
            <div style="color: var(--color-foreground-muted)">Connections: ${p.data.value}</div>
          `;
                },
            },
            legend: {
                show: true,
                data: categories.map((a) => a.name),
                textStyle: { color: "var(--color-foreground-muted)" },
                bottom: 10,
            },
            series: [
                {
                    type: "graphGL",
                    layout: "force",
                    forceAtlas2: {
                        steps: 5,
                        stopThreshold: 20,
                        jitterTolerence: 10,
                        edgeWeight: [0.2, 1],
                        gravity: 5,
                        edgeWeightInfluence: 0,
                        scaling: 10
                    },
                    data: nodes.map((node) => {
                        const degree = degreeMap.get(node.id) || 0;
                        return {
                            name: node.id,
                            displayName: node.label || node.id,
                            value: degree,
                            category: 0,
                            symbolSize: Math.min(50, Math.max(12, 12 + degree * 2)),
                            itemStyle: { color: "var(--color-primary)" },
                            label: { formatter: node.label || node.id }
                        };
                    }),
                    links: edges.map((edge) => ({ source: edge.source, target: edge.target })),
                    categories: categories,
                    symbolSize: (value: number) => value,
                    lineStyle: {
                        color: "var(--color-border)",
                        width: 2,
                    },
                    itemStyle: {
                        opacity: 1,
                        borderColor: "var(--color-foreground)",
                        borderWidth: 1,
                    },
                    label: {
                        show: true,
                        position: "right",
                        formatter: "{b}",
                        color: "var(--color-foreground)",
                        fontSize: 12,
                    },
                },
            ],
        };
    }, [nodes, edges, degreeMap]);

    return (
        <Card className="h-150 w-full relative overflow-hidden">
            <div className="absolute top-4 left-4 z-10">
                <h3 className="text-lg font-bold text-foreground mb-1">3D Topology</h3>
                <p className="text-xs text-foreground-muted">Interactive Force-Directed Graph</p>
            </div>
            {loading ? (
                <div className="flex items-center justify-center h-full text-foreground-muted">Loading topology...</div>
            ) : hasError || nodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-foreground-muted">
                    <p className="text-sm">No topology data available</p>
                    <p className="text-xs text-foreground-muted">Check /topology/visual/enhanced</p>
                </div>
            ) : (
                <ReactECharts
                    option={option}
                    style={{ height: "100%", width: "100%" }}
                    opts={{ renderer: "canvas" }}
                />
            )}
        </Card>
    );
}
