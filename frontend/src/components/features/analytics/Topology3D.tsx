"use client";

import React, { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import "echarts-gl";
import { GlassCard } from "@/components/ui/GlassCard";

export default function Topology3D() {
    const option = useMemo(() => {
        // Mock Data mimicking a Campus Network
        const nodes = [
            { name: "Core Router", x: 0, y: 0, z: 0, category: 0, symbolSize: 50, value: 100 },
            { name: "Dist-Eng", x: 100, y: 50, z: 0, category: 1, symbolSize: 30, value: 80 },
            { name: "Dist-Biz", x: -100, y: 50, z: 0, category: 1, symbolSize: 30, value: 80 },
            { name: "Access-Lab1", x: 150, y: 100, z: 0, category: 2, symbolSize: 20, value: 40 },
            { name: "Access-Lab2", x: 50, y: 100, z: 0, category: 2, symbolSize: 20, value: 40 },
            { name: "Access-Office", x: -150, y: 100, z: 0, category: 2, symbolSize: 20, value: 40 },
            { name: "Wifi-AP1", x: 200, y: 150, z: 0, category: 3, symbolSize: 10, value: 20 },
            { name: "Wifi-AP2", x: 100, y: 150, z: 0, category: 3, symbolSize: 10, value: 20 },
            { name: "Server-Farm", x: 0, y: -100, z: 0, category: 4, symbolSize: 40, value: 90 },
        ];

        const links = [
            { source: "Core Router", target: "Dist-Eng" },
            { source: "Core Router", target: "Dist-Biz" },
            { source: "Core Router", target: "Server-Farm" },
            { source: "Dist-Eng", target: "Access-Lab1" },
            { source: "Dist-Eng", target: "Access-Lab2" },
            { source: "Dist-Biz", target: "Access-Office" },
            { source: "Access-Lab1", target: "Wifi-AP1" },
            { source: "Access-Lab1", target: "Wifi-AP2" },
        ];

        const categories = [
            { name: "Core" },
            { name: "Distribution" },
            { name: "Access" },
            { name: "Wireless" },
            { name: "Servers" },
        ];

        return {
            backgroundColor: "transparent",
            tooltip: {
                show: true,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                formatter: (params: any) => {
                    return `
            <div style="font-weight:bold; color:${params.color}">${params.name}</div>
            <div>Category: ${params.data.category}</div>
            <div>Load: ${params.data.value}%</div>
          `;
                },
            },
            legend: {
                show: true,
                data: categories.map((a) => a.name),
                textStyle: { color: "#fff" },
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
                    data: nodes.map((node) => ({
                        ...node,
                        itemStyle: {
                            color: node.category === 0 ? "#ef4444" :
                                node.category === 1 ? "#f59e0b" :
                                    node.category === 2 ? "#10b981" :
                                        node.category === 3 ? "#06b6d4" : "#8b5cf6"
                        }
                    })),
                    links: links,
                    categories: categories,
                    symbolSize: (value: number) => value,
                    lineStyle: {
                        color: "rgba(255,255,255,0.2)",
                        width: 2,
                    },
                    itemStyle: {
                        opacity: 1,
                        borderColor: "#fff",
                        borderWidth: 1,
                    },
                    label: {
                        show: true,
                        position: "right",
                        formatter: "{b}",
                        color: "#fff",
                        fontSize: 12,
                    },
                },
            ],
        };
    }, []);

    return (
        <GlassCard className="h-[600px] w-full relative overflow-hidden">
            <div className="absolute top-4 left-4 z-10">
                <h3 className="text-lg font-bold text-white mb-1">3D Topology</h3>
                <p className="text-xs text-white/50">Interactive Force-Directed Graph</p>
            </div>
            <ReactECharts
                option={option}
                style={{ height: "100%", width: "100%" }}
                opts={{ renderer: "canvas" }}
            />
        </GlassCard>
    );
}
