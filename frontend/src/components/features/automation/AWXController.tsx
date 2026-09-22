// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import React, { useState, useEffect, useCallback } from 'react';
import { Play, RotateCw, Activity, Server, FileText } from '@/lib/icons';
import automationService, { type AWXTemplate, type AWXJobStatus } from '@/services/automation-api';
import { toast } from 'react-hot-toast';
import Editor from '@monaco-editor/react';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Make template selection keyboard-operable and normalize the launch action.
// REASON  : AWX used a clickable div and a bespoke blue glowing launch button, which failed the shared enterprise interaction contract.
// IMPACT  : AWX controller selection and action presentation only; template, launch, polling, and output behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

export default function AWXController() {
 const [templates, setTemplates] = useState<AWXTemplate[]>([]);
 const [selectedTemplate, setSelectedTemplate] = useState<AWXTemplate | null>(null);
 const [extraVars, setExtraVars] = useState('{}');
 const [isRunning, setIsRunning] = useState(false);
 const [activeJobId, setActiveJobId] = useState<number | null>(null);
 const [jobStatus, setJobStatus] = useState<AWXJobStatus | null>(null);
 const [jobOutput, setJobOutput] = useState('');

 const loadTemplates = useCallback(async () => {
 try {
 const data = await automationService.listAWXTemplates();
 setTemplates(data);
 } catch {
 console.error('Failed to load AWX templates');
 }
 }, []);

 useEffect(() => {
 // eslint-disable-next-line react-hooks/set-state-in-effect
 void loadTemplates();
 }, [loadTemplates]);

 // Polling for active job
 useEffect(() => {
 if (!activeJobId) return;

 const poll = setInterval(async () => {
 try {
 const status = await automationService.getAWXJobStatus(activeJobId);
 setJobStatus(status);

 if (status.status === 'successful' || status.status === 'failed' || status.status === 'canceled') {
 setIsRunning(false);
 clearInterval(poll);
 if (status.can_view_stdout) {
 const out = await automationService.getAWXJobStdout(activeJobId);
 setJobOutput(out.stdout);
 }
 }
 } catch {
 // Silent fail on polling errors
 }
 }, 2000);

 return () => clearInterval(poll);
 }, [activeJobId]);

 const handleLaunch = async () => {
 if (!selectedTemplate) return;
 setIsRunning(true);
 setJobStatus(null);
 setJobOutput('');

 try {
 let vars = {};
 try {
 vars = JSON.parse(extraVars);
 } catch {
 toast.error('Invalid JSON variables');
 setIsRunning(false);
 return;
 }

 const res = await automationService.launchAWXJob(selectedTemplate.id, vars);
 toast.success(`Job launched: ID ${res.job_id}`);
 setActiveJobId(res.job_id);
 } catch {
 toast.error('Failed to launch job');
 setIsRunning(false);
 }
 };

 return (
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-[600px] lg:h-[600px]">
 {/* Template List */}
 <div className="bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-4 overflow-hidden flex flex-col">
 <h3 className="text-white font-medium mb-4 flex items-center gap-2">
 <Server size={18} className="text-blue-400" />
 Available Templates
 </h3>
 <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
 {templates.length === 0 ? (
 <div className="text-slate-500 text-center py-8">No templates found on AWX server.</div>
 ) : templates.map(t => (
 <button
 key={t.id}
 type="button"
 aria-pressed={selectedTemplate?.id === t.id}
 onClick={() => setSelectedTemplate(t)}
 className={`w-full p-3 text-left rounded-none border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${selectedTemplate?.id === t.id
 ? 'bg-surface-highlight border-border-strong'
 : 'bg-surface-1 border-border hover:border-border-strong hover:bg-surface-highlight'
 }`}
 >
 <div className="text-white font-medium text-sm">{t.name}</div>
 <div className="text-slate-500 text-xs mt-1 truncate">{t.description || 'No description'}</div>
 <div className="flex gap-2 mt-2">
 <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400 font-mono">{t.playbook}</span>
 </div>
 </button>
 ))}
 </div>
 </div>

 {/* Launch Config */}
 <div className="bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-4 overflow-hidden flex flex-col">
 <h3 className="text-white font-medium mb-4 flex items-center gap-2">
 <Activity size={18} className="text-indigo-400" />
 Launch Configuration
 </h3>

 {selectedTemplate ? (
 <div className="flex-1 flex flex-col gap-4">
 <div className="space-y-1">
 <label className="text-xs text-slate-400">Selected Template</label>
 <div className="text-white font-medium truncate">{selectedTemplate.name}</div>
 </div>

 <div className="flex-1 min-h-0 border border-slate-800 rounded-lg overflow-hidden flex flex-col">
 <div className="bg-slate-900 px-3 py-1 text-xs text-slate-400 border-b border-slate-800">
 Extra Variables (JSON)
 </div>
 <Editor
 height="100%"
 defaultLanguage="json"
 value={extraVars}
 onChange={(val) => setExtraVars(val || '{}')}
 theme="vs-dark"
 options={{
 minimap: { enabled: false },
 fontSize: 12,
 lineNumbers: 'off'
 }}
 />
 </div>

 <button
 type="button"
 onClick={handleLaunch}
 disabled={isRunning}
 className={`w-full h-9 rounded-none border font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isRunning
 ? 'border-border bg-surface-2 text-muted-foreground'
 : 'border-border-strong bg-action-primary text-action-primary-foreground hover:bg-action-primary/90'
 }`}
 >
 {isRunning ? <RotateCw className="animate-spin" size={16} /> : <Play size={16} fill="currentColor" />}
 {isRunning ? 'Running Job...' : 'Launch Job'}
 </button>
 </div>
 ) : (
 <div className="flex-1 flex items-center justify-center text-slate-600 italic">
 Select a template to configure
 </div>
 )}
 </div>

 {/* Job Output */}
 <div className="bg-[rgba(2,6,23,0.5)] border border-slate-800 rounded-xl p-4 overflow-hidden flex flex-col">
 <h3 className="text-white font-medium mb-4 flex items-center gap-2">
 <FileText size={18} className="text-emerald-400" />
 Job Output
 {activeJobId && <span className="text-xs bg-slate-800 px-2 py-0.5 rounded text-slate-400 ml-auto">ID: {activeJobId}</span>}
 </h3>

 <div className="flex-1 bg-[rgba(0,0,0,0.8)] rounded-lg p-3 font-mono text-xs overflow-auto custom-scrollbar relative">
 {jobStatus && (
 <div className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${jobStatus.status === 'successful' ? 'bg-[rgba(16,185,129,0.2)] text-emerald-400 border border-[rgba(16,185,129,0.3)]' :
 jobStatus.status === 'failed' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
 jobStatus.status === 'running' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30 animate-pulse' :
 'bg-[rgba(2,6,23,0.2)] text-slate-400'
 }`}>
 {jobStatus.status}
 </div>
 )}

 {jobOutput ? (
 <pre className="text-slate-300 whitespace-pre-wrap">{jobOutput}</pre>
 ) : activeJobId ? (
 <div className="text-slate-500 text-center mt-20">
 Waiting for output stream...
 {jobStatus?.status === 'running' && <div className="mt-2 text-blue-400 text-[10px]">Job is running on AWX Controller</div>}
 </div>
 ) : (
 <div className="text-slate-600 italic mt-20 text-center">
 No active job
 </div>
 )}
 </div>
 </div>
 </div>
 );
}
