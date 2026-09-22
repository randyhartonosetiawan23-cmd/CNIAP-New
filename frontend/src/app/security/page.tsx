// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

// [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Hide PKI bearer-token values and stabilize status refresh callbacks.
// REASON  : Reusable credentials must never be rendered in the browser or returned by status APIs.
// IMPACT  : Security Operations PKI status dashboard.
// REF     : PKI-SECRET-HARDENING-2026-07-27

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  Lock,
  Unlock,
  Activity,
  Shield,
  Zap,
  AlertTriangle,
  Eye,
  Crosshair,
  FileText,
  Upload,
  RefreshCw,
  Calendar,
  Server,
  Wifi,
  Key,
  HardDrive
} from '@/lib/icons';
import { motion, AnimatePresence } from 'framer-motion';
import { securityApi, type XDPActionResponse, type SpoofingAlert } from '@/services/security-api';
import { pkiApi, type PKIStatusResponse } from '@/services/pki-api';
import { BentoCard } from '@/components/ui/BentoCard';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from "@/components/ui/Button";
import { Input } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { useToast } from '@/context/ToastContext';
import { RealtimeStatusDot } from '@/components/ui/RealtimeStatusDot';

// == Components ==

function XDPBlockControl() {
  const [ip, setIp] = useState('');
  const [reason, setReason] = useState('policy_violation');
  const [isLoading, setIsLoading] = useState(false);
  const [lastAction, setLastAction] = useState<XDPActionResponse | null>(null);
  const { showSuccess, showError } = useToast();

  const handleBlock = async () => {
    if (!ip) return;
    setIsLoading(true);
    try {
      const res = await securityApi.blockIp(ip, reason);
      setLastAction(res);
      if (res.success) showSuccess("IP Blocked", `XDP Kernel suppression active for ${ip}`);
      else showError("Block Failed", res.message);
    } catch {
      showError("Command Error", 'Failed to communicate with XDP security driver');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUnblock = async () => {
    if (!ip) return;
    setIsLoading(true);
    try {
      const res = await securityApi.unblockIp(ip);
      setLastAction(res);
      if (res.success) showSuccess("IP Unblocked", `Restored network access for ${ip}`);
      else showError("Unblock Failed", res.message);
    } catch {
      showError("Command Error", 'Failed to communicate with XDP security driver');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1 group">
          <Input
            placeholder="IPv4 Address (e.g. 192.168.1.50)"
            value={ip}
            onChange={e => setIp(e.target.value)}
            className="pl-10 bg-[rgba(0,0,0,0.2)] border-border/50 focus:border-[rgba(6,182,212,0.5)] transition-colors"
          />
          <Crosshair className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted group-focus-within:text-primary transition-colors" />
        </div>
        <Select value={reason} onValueChange={setReason}>
          <SelectTrigger className="w-full md:w-[200px] bg-[rgba(0,0,0,0.2)] border-border/50">
            <SelectValue placeholder="Reason" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="policy_violation">Policy Violation</SelectItem>
            <SelectItem value="ddos_attempt">DDoS Attempt</SelectItem>
            <SelectItem value="brute_force">Brute Force</SelectItem>
            <SelectItem value="manual">Manual Block</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex gap-4">
        <Button
          variant="destructive"
          onClick={handleBlock}
          isLoading={isLoading}
          disabled={!ip}
          className="flex-1 shadow-lg shadow-destructive/10"
          leftIcon={<Lock className="w-4 h-4" />}
        >
          Block IP (XDP)
        </Button>
        <Button
          variant="outline"
          className="flex-1 border-[rgba(16,185,129,0.3)] text-emerald-500 hover:bg-[rgba(16,185,129,0.1)]"
          onClick={handleUnblock}
          isLoading={isLoading}
          disabled={!ip}
          leftIcon={<Unlock className="w-4 h-4" />}
        >
          Unblock IP
        </Button>
      </div>

      <AnimatePresence>
        {lastAction && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="p-4 bg-surface-2 rounded-xl border border-border/50 text-[11px] font-mono relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 p-2 opacity-10">
              <Shield className="w-8 h-8" />
            </div>
            <div className={lastAction.success ? "text-emerald-400 font-bold" : "text-destructive font-bold"}>
              STATUS: {lastAction.message.toUpperCase()}
            </div>
            <div className="text-foreground-muted mt-1 tracking-tighter">DRIVER ACTION: {lastAction.action}</div>
            <div className="text-foreground-muted tracking-tighter">TIMESTAMP: {new Date(lastAction.timestamp).toLocaleTimeString()}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SpoofingScanner() {
  const [alerts, setAlerts] = useState<SpoofingAlert[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const { showSuccess, showError } = useToast();

  const runScan = async () => {
    setIsScanning(true);
    try {
      const res = await securityApi.checkSpoofing(60); // Last hour
      setAlerts(res);
      if (res.length === 0) showSuccess("Network Clean", 'No spoofing patterns detected in core fabric.');
      else showError("Threats Detected", `${res.length} potential spoofing threats require investigation.`);
    } catch {
      showError("Scan Error", 'Failed to initiate network-wide spoofing scan.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="space-y-6">
      <Button
        variant="outline"
        onClick={runScan}
        isLoading={isScanning}
        className="w-full h-auto py-6 text-base font-bold border-[rgba(6,182,212,0.3)] text-primary hover:bg-[rgba(6,182,212,0.05)] group"
        leftIcon={<Search className={`w-5 h-5 ${isScanning ? 'animate-spin' : ' transition-transform'}`} />}
      >
        {isScanning ? 'ORCHESTRATING SCAN...' : 'INITIATE SPOOFING SCAN (60M WINDOW)'}
      </Button>

      <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
        <AnimatePresence mode="popLayout">
          {alerts.map((alert, idx) => (
            <motion.div
              key={`${alert.mac_address}-${idx}`}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.1 }}
              className="bg-[rgba(0,0,0,0.2)] border border-destructive/20 rounded-xl p-4 flex gap-4 items-start group hover:border-destructive/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center text-destructive  transition-transform">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="text-destructive font-black text-xs tracking-widest">
                    {alert.spoof_type.replace('_', ' ')}
                  </div>
                  <Badge variant="destructive" className="text-[9px] px-1.5 py-0">{(alert.confidence_score * 100).toFixed(0)}% CONFIDENCE</Badge>
                </div>
                <div className="text-sm text-foreground font-bold">
                  Trusted MAC <span className="text-primary font-mono">{alert.mac_address}</span> conflict.
                </div>
                <p className="text-[10px] text-foreground-muted leading-relaxed">
                  {alert.details} • Detected on {alert.nas_ip_address}
                </p>
              </div>
            </motion.div>
          ))}
          {!isScanning && alerts.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-foreground-muted">
              <ShieldCheck className="w-12 h-12 mb-3 opacity-20" />
              <p className="text-xs font-bold tracking-widest">Zero Threats Detected</p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function PKISyncDashboard() {
  const [pkiStatus, setPkiStatus] = useState<PKIStatusResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [certPem, setCertPem] = useState('');
  const [keyPem, setKeyPem] = useState('');
  const [filterIp, setFilterIp] = useState('');
  const { showSuccess, showError, showWarning } = useToast();

  const loadStatus = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await pkiApi.getStatus();
      setPkiStatus(res);
    } catch {
      showError("Data Fetch Error", "Failed to load PKI sync status.");
    } finally {
      setIsLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadStatus(), 0);
    return () => window.clearTimeout(timer);
  }, [loadStatus]);

  const handleUpload = async () => {
    if (!certPem || !keyPem) {
      showWarning("Incomplete Fields", "Please paste both public certificate and private key.");
      return;
    }
    setIsUploading(true);
    try {
      await pkiApi.uploadManual('hotspot-politala', {
        certificate_pem: certPem.trim(),
        private_key_pem: keyPem.trim()
      });
      showSuccess("Deployment Successful", "Manual SSL certificate committed and staged for deployment.");
      setCertPem('');
      setKeyPem('');
      void loadStatus();
    } catch {
      showError("Deployment Failed", "Verification failed: make sure the certificate SAN is valid and the key matches.");
    } finally {
      setIsUploading(false);
    }
  };

  const getDaysRemaining = (endDateStr: string) => {
    const diff = new Date(endDateStr).getTime() - new Date().getTime();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
  };

  const isLogActive = (timestampStr: string) => {
    const diff = new Date().getTime() - new Date(timestampStr).getTime();
    return diff < 24 * 60 * 60 * 1000;
  };

  const filteredLogs = pkiStatus?.sync_logs.filter(log =>
    log.client_ip.toLowerCase().includes(filterIp.toLowerCase())
  ) || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-2xl bg-surface-1 border border-border/50 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 p-6 opacity-5">
            <FileText className="w-40 h-40" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-black tracking-widest text-foreground-muted">ACTIVE SSL CERTIFICATE</h3>
              {pkiStatus?.active_certificate ? (
                (() => {
                  const days = getDaysRemaining(pkiStatus.active_certificate.end_date);
                  return (
                    <Badge
                      variant={days > 30 ? "default" : days > 0 ? "secondary" : "destructive"}
                      className="text-xs px-2 py-0.5"
                    >
                      {days > 30 ? "SECURE & VALID" : days > 0 ? "EXPIRING SOON" : "EXPIRED"}
                    </Badge>
                  );
                })()
              ) : (
                <Badge variant="destructive" className="text-xs px-2 py-0.5">NOT DEPLOYED</Badge>
              )}
            </div>

            {pkiStatus?.active_certificate ? (
              <div className="space-y-4">
                <div>
                  <p className="text-2xl font-black text-white leading-tight">
                    {pkiStatus.active_certificate.subject_cn}
                  </p>
                  <p className="text-xs text-foreground-muted mt-1">
                    Issuer: <span className="text-foreground">{pkiStatus.active_certificate.issuer_cn}</span>
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/30">
                  <div className="flex items-center gap-3">
                    <Calendar className="w-4 h-4 text-primary" />
                    <div>
                      <p className="text-[10px] text-foreground-muted font-bold tracking-wider">VALIDITY PERIOD</p>
                      <p className="text-xs text-foreground font-bold font-mono">
                        {new Date(pkiStatus.active_certificate.start_date).toLocaleDateString()} - {new Date(pkiStatus.active_certificate.end_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <HardDrive className="w-4 h-4 text-primary" />
                    <div>
                      <p className="text-[10px] text-foreground-muted font-bold tracking-wider">TIME REMAINING</p>
                      <p className="text-xs text-foreground font-bold">
                        {getDaysRemaining(pkiStatus.active_certificate.end_date)} days remaining
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/30">
                  <p className="text-[10px] text-foreground-muted font-bold tracking-wider mb-1">DNS SAN (SUBJECT ALTERNATIVE NAMES)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {pkiStatus.active_certificate.sans.map(san => (
                      <span key={san} className="text-[10px] px-2 py-0.5 bg-[rgba(6,182,212,0.1)] text-primary rounded-md font-mono">
                        {san}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-border/30">
                  <p className="text-[10px] text-foreground-muted font-bold tracking-wider mb-1">SHA-256 FINGERPRINT</p>
                  <div className="p-2.5 bg-[rgba(0,0,0,0.3)] rounded-lg border border-border/30 text-[10px] font-mono break-all text-primary select-all">
                    {pkiStatus.active_certificate.fingerprint_sha256}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-8 flex flex-col items-center justify-center text-foreground-muted">
                <FileText className="w-12 h-12 mb-3 opacity-20" />
                <p className="text-xs font-bold tracking-widest">No Certificate Staged</p>
              </div>
            )}
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-6">
          <div>
            <h3 className="text-sm font-black tracking-widest text-foreground-muted mb-4">PKI GATEWAY LIMITS</h3>
            <div className="space-y-4">
              <div>
                <p className="text-[10px] font-black text-foreground-muted tracking-widest mb-1.5 flex items-center gap-1.5">
                  <Server className="w-3 h-3 text-primary" /> ALLOWED PUBLISHERS (STAGING)
                </p>
                <div className="flex flex-wrap gap-1">
                  {pkiStatus?.config.publisher_ips.map(ip => (
                    <span key={ip} className="text-[9px] px-2 py-0.5 bg-surface-2 rounded border border-border/30 font-mono text-white">
                      {ip}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black text-foreground-muted tracking-widest mb-1.5 flex items-center gap-1.5">
                  <Wifi className="w-3 h-3 text-primary" /> ALLOWED PULL ROUTERS (WAN/LAN)
                </p>
                <div className="flex flex-wrap gap-1 max-h-[80px] overflow-y-auto custom-scrollbar">
                  {pkiStatus?.config.allowed_ips.map(ip => (
                    <span key={ip} className="text-[9px] px-2 py-0.5 bg-surface-2 rounded border border-border/30 font-mono text-white">
                      {ip}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black text-foreground-muted tracking-widest mb-1 flex items-center gap-1.5">
                  <Key className="w-3 h-3 text-primary" /> REGISTERED PULL TOKENS
                </p>
                <div className="flex flex-wrap gap-1">
                  <span className="text-[9px] px-2 py-0.5 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded font-mono text-emerald-400">
                    {pkiStatus?.config.router_token_count ?? 0} credentials configured
                  </span>
                </div>
              </div>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={loadStatus}
            isLoading={isLoading}
            className="w-full mt-auto"
            leftIcon={<RefreshCw className="w-4 h-4" />}
          >
            REFRESH PKI STATE
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BentoCard
          title="Active Target Routers"
          subtitle="Real-time pull status from MikroTik Hotspot controllers"
          icon={Wifi}
          className="p-6 h-auto bg-surface-1 border-border/50 flex flex-col justify-between"
        >
          <div className="mt-6 flex-1 flex flex-col">
            <div className="relative group mb-4">
              <Input
                placeholder="Search Router IP..."
                value={filterIp}
                onChange={e => setFilterIp(e.target.value)}
                className="pl-10 bg-[rgba(0,0,0,0.2)] border-border/50 focus:border-[rgba(6,182,212,0.5)] transition-colors"
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground-muted group-focus-within:text-primary transition-colors" />
            </div>

            <div className="flex-1 space-y-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
              {filteredLogs.length > 0 ? (
                filteredLogs.map(log => (
                  <div key={log.client_ip} className="p-3 bg-[rgba(0,0,0,0.2)] border border-border/30 rounded-xl flex items-center justify-between hover:border-border/60 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${isLogActive(log.timestamp) ? 'bg-emerald-500 animate-pulse' : 'bg-foreground-muted'}`} />
                      <div>
                        <p className="text-sm font-bold text-white font-mono">{log.client_ip}</p>
                        <p className="text-[10px] text-foreground-muted">Last fetched: <span className="font-mono text-primary">{log.last_pulled_file}</span></p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] px-1.5 py-0.5 bg-surface-2 rounded border border-border/40 text-foreground font-mono">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                      <p className="text-[9px] text-foreground-muted mt-1">
                        {new Date(log.timestamp).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-12 flex flex-col items-center justify-center text-foreground-muted">
                  <Wifi className="w-10 h-10 mb-2 opacity-20" />
                  <p className="text-xs font-bold tracking-widest">No routers connected yet</p>
                </div>
              )}
            </div>
          </div>
        </BentoCard>

        <BentoCard
          title="Manual SSL Deployment"
          subtitle="Directly override and stage certificate via Web UI"
          icon={Upload}
          className="p-6 h-auto bg-surface-1 border-border/50"
        >
          <div className="mt-6 space-y-4">
            <div className="p-3.5 bg-destructive/10 border border-destructive/20 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-black text-destructive tracking-wide uppercase">Critical Override Notice</p>
                <p className="text-[10px] text-foreground-muted leading-relaxed mt-0.5">
                  Uploading manual keys overrides Let's Encrypt sync. Staged certificates must have DNS SAN matches for
                  <span className="font-bold text-white font-mono"> hotspot.politala.ac.id</span> and will deploy to target routers instantly.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-foreground-muted tracking-widest">PUBLIC CERTIFICATE (PEM FORMAT)</label>
              <textarea
                placeholder="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
                value={certPem}
                onChange={e => setCertPem(e.target.value)}
                className="w-full h-24 p-3 bg-[rgba(0,0,0,0.3)] rounded-xl border border-border/50 text-[10px] font-mono text-primary placeholder-foreground-muted/40 focus:border-primary/50 focus:outline-none transition-colors resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black text-foreground-muted tracking-widest">ENCRYPTED PRIVATE KEY (PEM FORMAT)</label>
              <textarea
                placeholder="-----BEGIN ENCRYPTED PRIVATE KEY-----\n...\n-----END ENCRYPTED PRIVATE KEY-----"
                value={keyPem}
                onChange={e => setKeyPem(e.target.value)}
                className="w-full h-24 p-3 bg-[rgba(0,0,0,0.3)] rounded-xl border border-border/50 text-[10px] font-mono text-primary placeholder-foreground-muted/40 focus:border-primary/50 focus:outline-none transition-colors resize-none"
              />
            </div>

            <Button
              variant="default"
              onClick={handleUpload}
              isLoading={isUploading}
              disabled={!certPem || !keyPem}
              className="w-full shadow-lg shadow-primary/10"
              leftIcon={<Upload className="w-4 h-4" />}
            >
              VALIDATE & COMMIT CERTIFICATE
            </Button>
          </div>
        </BentoCard>
      </div>

      <BentoCard
        title="Deployment History Logs"
        subtitle="Version stack history of active and inactive cryptographic payloads"
        icon={FileText}
        className="p-6 h-auto bg-surface-1 border-border/50"
      >
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/30">
                <th className="pb-3 text-[10px] font-black text-foreground-muted tracking-widest uppercase">SHA-256 Fingerprint</th>
                <th className="pb-3 text-[10px] font-black text-foreground-muted tracking-widest uppercase">Common Name</th>
                <th className="pb-3 text-[10px] font-black text-foreground-muted tracking-widest uppercase">Deployment Date</th>
                <th className="pb-3 text-[10px] font-black text-foreground-muted tracking-widest uppercase text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {pkiStatus?.versions && pkiStatus.versions.length > 0 ? (
                pkiStatus.versions.map((ver, idx) => (
                  <tr key={ver.fingerprint} className="border-b border-border/20 last:border-0 hover:bg-surface-2/10 transition-colors">
                    <td className="py-3.5 text-xs font-mono text-primary select-all max-w-[200px] truncate">{ver.fingerprint}</td>
                    <td className="py-3.5 text-xs font-bold text-white">{ver.details.subject_cn}</td>
                    <td className="py-3.5 text-xs text-foreground-muted">
                      {new Date(ver.created_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 text-right">
                      {idx === 0 ? (
                        <Badge variant="default" className="text-[9px] px-2 py-0.5 bg-emerald-500/10 border-emerald-500/20 text-emerald-500">ACTIVE</Badge>
                      ) : (
                        <Badge variant="outline" className="text-[9px] px-2 py-0.5 text-foreground-muted">SUPERSEDED</Badge>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-foreground-muted font-bold tracking-wide">
                    No historical logs found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </BentoCard>
    </div>
  );
}

// == Page ==

export default function SecurityOpsPage() {
  const [activeTab, setActiveTab] = useState<'mitigation' | 'pki'>('mitigation');

  return (
    <PageContainer>
      <PageHeader
        title="Security Operations"
        subtitle="Deep packet inspection, threat suppression, and SSL certificate PKI sync."
        icon={Shield}
        breadcrumbs={[{ label: 'Security' }, { label: 'Operations' }]}
        actions={
          <div className="flex items-center gap-3 px-4 py-2 bg-[rgba(16,185,129,0.1)] border border-[rgba(16,185,129,0.2)] rounded-xl">
            <RealtimeStatusDot status="online" size="sm" pulse />
            <span className="text-xs font-black text-emerald-500 tracking-widest">
              XDP Engine Active
            </span>
          </div>
        }
      />

      <div className="flex border-b border-border/40 mb-6">
        <button
          onClick={() => setActiveTab('mitigation')}
          className={`px-6 py-3 text-xs font-black tracking-widest transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'mitigation'
              ? 'border-primary text-primary bg-[rgba(6,182,212,0.03)]'
              : 'border-transparent text-foreground-muted hover:text-foreground hover:bg-surface-2/20'
          }`}
        >
          <Shield className="w-4 h-4" />
          THREAT MITIGATION
        </button>
        <button
          onClick={() => setActiveTab('pki')}
          className={`px-6 py-3 text-xs font-black tracking-widest transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'pki'
              ? 'border-primary text-primary bg-[rgba(6,182,212,0.03)]'
              : 'border-transparent text-foreground-muted hover:text-foreground hover:bg-surface-2/20'
          }`}
        >
          <FileText className="w-4 h-4" />
          PKI & SSL SYNC
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'mitigation' ? (
          <motion.div
            key="mitigation-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <BentoCard
                title="Kernel IP Suppression"
                subtitle="Direct eBPF/XDP blocking for low-latency mitigation"
                icon={ShieldAlert}
                className="p-6 h-auto bg-surface-1 border-border/50"
              >
                <div className="mt-6">
                  <XDPBlockControl />
                </div>
              </BentoCard>

              <BentoCard
                title="Intelligence Scanner"
                subtitle="Heuristic analysis for MAC spoofing and travel anomalies"
                icon={Eye}
                className="p-6 h-auto bg-surface-1 border-border/50"
              >
                <div className="mt-6">
                  <SpoofingScanner />
                </div>
              </BentoCard>
            </div>

            {/* Global Security Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
              <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                <p className="text-[10px] font-black text-foreground-muted tracking-widest">Active Filters</p>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-white">124</span>
                  <Zap className="w-5 h-5 text-yellow-400" />
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                <p className="text-[10px] font-black text-foreground-muted tracking-widest">DDoS Quashed</p>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-white">8.4k</span>
                  <Activity className="w-5 h-5 text-primary" />
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                <p className="text-[10px] font-black text-foreground-muted tracking-widest">Threat Level</p>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-emerald-500">Low</span>
                  <ShieldCheck className="w-5 h-5 text-emerald-500" />
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-surface-1 border border-border/50 flex flex-col gap-2">
                <p className="text-[10px] font-black text-foreground-muted tracking-widest">Audit Score</p>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-black text-white">98/100</span>
                  <AlertTriangle className="w-5 h-5 text-primary" />
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="pki-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
          >
            <PKISyncDashboard />
          </motion.div>
        )}
      </AnimatePresence>
    </PageContainer>
  );
}
