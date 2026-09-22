// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import { type SystemHealth } from "@/components/ui/SystemHealthIndicator";
import { MetricCard } from "@/components/ui/MetricCard";
import { Clock, Key, Users, Wifi } from "@/lib/icons";
import { SectionHeader } from "./SectionHeader";
import { motion } from "framer-motion";

interface AAAHealthSummaryProps {
 status: SystemHealth;
 activeUsers: number;
 activeSessions: number;
 authSuccessRate: number;
 avgAuthLatency: number;
 onViewAll?: () => void;
}

export const AAAHealthSummary: React.FC<AAAHealthSummaryProps> = ({
 status,
 activeUsers,
 activeSessions,
 authSuccessRate,
 avgAuthLatency,
 onViewAll
}) => {
 return (
 <div>
 <SectionHeader
 title="AAA Health"
 status={status}
 icon={Key}
 onViewAll={onViewAll}
 />
 <motion.div
 className="grid grid-cols-2 md:grid-cols-4 gap-4"
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ duration: 0.4, staggerChildren: 0.1 }}
 >
 <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
 <MetricCard
 variant="compact"
 title="Active Users"
 value={activeUsers.toLocaleString()}
 icon={<Users />}
 trend={{ value: 12, isPositive: true }}
 color="primary"
 />
 </motion.div>
 <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
 <MetricCard
 variant="compact"
 title="Sessions"
 value={activeSessions.toLocaleString()}
 icon={<Wifi />}
 color="info"
 />
 </motion.div>
 <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
 <MetricCard
 variant="compact"
 title="Success Rate"
 value={`${authSuccessRate}%`}
 color={authSuccessRate > 99 ? "success" : authSuccessRate > 95 ? "warning" : "danger"}
 />
 </motion.div>
 <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
 <MetricCard
 variant="compact"
 title="Avg Latency"
 value={`${avgAuthLatency} ms`}
 icon={<Clock />}
 color={avgAuthLatency < 100 ? "success" : "warning"}
 />
 </motion.div>
 </motion.div>
 </div>
 );
};
