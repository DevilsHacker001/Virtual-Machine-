/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { Activity, Server, Cpu, HardDrive, Plus, Power, Trash2, MemoryStick, Play, Square, Loader2, Save, Terminal, X, RefreshCw, RotateCw, Pause, Copy, CheckCircle, AlertTriangle, Info, Monitor, Layout, FileText, Clock, Camera, History, ExternalLink, Lock, Search, LogOut, Globe, Calculator, Folder, Upload, Download, File, ArrowLeft, ArrowRight, Shield } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { SystemStats, VM, ActiveSession } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [vms, setVms] = useState<VM[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const sessionIdRef = useRef<string>(Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15));
  const [isCreating, setIsCreating] = useState(false);
  const [vmToDelete, setVmToDelete] = useState<VM | null>(null);
  const [newVmConfig, setNewVmConfig] = useState<{name: string, cpu: number, ram: number, disk: number, autostart: boolean, os: 'ubuntu' | 'windows', securityLevel: 'standard' | 'fortress'}>({ name: '', cpu: 2, ram: 4096, disk: 50, autostart: false, os: 'ubuntu', securityLevel: 'standard' });
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [consoleVm, setConsoleVm] = useState<VM | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // SSH Terminal State
  const [sshVm, setSshVm] = useState<VM | null>(null);
  const [terminalHistory, setTerminalHistory] = useState<{type: 'input' | 'output', text: string}[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Desktop Environment State
  const [desktopVm, setDesktopVm] = useState<VM | null>(null);
  const [desktopApp, setDesktopApp] = useState<'terminal' | 'editor' | 'browser' | 'calculator' | 'files' | null>(null);
  const [vmFiles, setVmFiles] = useState<{name: string, size: number, type: string, url: string}[]>([]);
  const [browserUrl, setBrowserUrl] = useState('https://en.wikipedia.org/wiki/Main_Page');
  const [browserInput, setBrowserInput] = useState('https://en.wikipedia.org/wiki/Main_Page');
  const [browserHistory, setBrowserHistory] = useState<string[]>(['https://en.wikipedia.org/wiki/Main_Page']);
  const [browserHistoryIndex, setBrowserHistoryIndex] = useState(0);
  const [editorText, setEditorText] = useState('');
  const [editorOutput, setEditorOutput] = useState('Waiting for execution...');
  const [showShutdownConfirm, setShowShutdownConfirm] = useState(false);
  const [shutdownPassword, setShutdownPassword] = useState('');
  const [snapshotVm, setSnapshotVm] = useState<VM | null>(null);
  const [detailsTab, setDetailsTab] = useState<'snapshots' | 'activity'>('snapshots');

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [isGuestPreview, setIsGuestPreview] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Parse external link connection
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    
    // Check general guest access
    if (params.get('guest') === 'true') {
      setIsGuestPreview(true);
    }
    
    // Check specific VM connect
    const connectId = params.get('connect');
    if (connectId && vms.length > 0 && !desktopVm) {
      const match = vms.find(v => v.id === connectId);
      if (match && match.state === 'Running') {
        setDesktopVm(match);
        setIsGuestPreview(true);
      }
    }
  }, [vms, desktopVm]);

  // Load editor text when opened
  useEffect(() => {
    if (desktopVm && desktopApp === 'editor') {
       if (desktopVm.adminScript) {
         setEditorText(desktopVm.adminScript);
       } else {
         setEditorText('# Script Editor\n# Write your commands or keywords here to process them\necho "Initializing system..."\nprocess data_pipeline_01');
       }
    }
  }, [desktopVm, desktopApp]);

  // Continuous save for editor script
  useEffect(() => {
    if (desktopVm && desktopApp === 'editor' && !isGuestPreview) {
      const timer = setTimeout(() => {
        fetch(`/api/vms/${desktopVm.id}/script`, {
           method: 'POST',
           headers: { 'Content-Type': 'application/json' },
           body: JSON.stringify({ script: editorText })
        }).catch(e => console.error("Failed to save script", e));
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [editorText, desktopVm, desktopApp, isGuestPreview]);

  // Resource monitoring state
  const highUsageTracker = useRef<Record<string, { cpuSince?: number, ramSince?: number, alertedCpu?: boolean, alertedRam?: boolean }>>({});

  // Real-time ticking for uptime
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalHistory]);

  // Keep snapshot modal updated if vms data changes
  useEffect(() => {
    if (snapshotVm) {
      const updated = vms.find(v => v.id === snapshotVm.id);
      if (updated) {
        setSnapshotVm(updated);
      }
    }
  }, [vms]);

  // Fetch data
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };


  const fetchData = async () => {
    try {
      const [statsRes, vmsRes, sessionsRes] = await Promise.all([
        fetch('/api/system', { headers: { 'Accept': 'application/json' } }),
        fetch('/api/vms', { headers: { 'Accept': 'application/json' } }),
        fetch('/api/sessions', { headers: { 'Accept': 'application/json' } })
      ]);
      
      if (!statsRes.ok || !vmsRes.ok) {
        return;
      }
      
      const statsText = await statsRes.text();
      const vmsText = await vmsRes.text();
      const sessionsText = sessionsRes.ok ? await sessionsRes.text() : '[]';
      
      let newStats, newVms, newSessions;
      try {
        newStats = JSON.parse(statsText);
        newVms = JSON.parse(vmsText);
        newSessions = JSON.parse(sessionsText);
      } catch (parseError) {
        return;
      }
      
      setStats(newStats);
      setVms(newVms);
      if (newSessions) setActiveSessions(newSessions);
      setLastUpdated(new Date());

      // Monitor VM resource utilization
      const nowMs = Date.now();
      newVms.forEach((vm: VM) => {
        if (vm.state === 'Running') {
          const trackerObj = highUsageTracker.current[vm.id] || {};
          let isHighCpu = vm.cpuUsage && vm.cpuUsage > 90;
          let isHighRam = vm.ramUsage && vm.ramUsage > 90;

          // Track CPU
          if (isHighCpu) {
            if (!trackerObj.cpuSince) trackerObj.cpuSince = nowMs;
            else if (nowMs - trackerObj.cpuSince >= 5000 && !trackerObj.alertedCpu) {
              showToast(`Warning: High CPU usage on ${vm.name} (>90%) for over 5 seconds.`, 'error');
              trackerObj.alertedCpu = true;
            }
          } else {
            trackerObj.cpuSince = undefined;
            trackerObj.alertedCpu = false;
          }

          // Track RAM
          if (isHighRam) {
            if (!trackerObj.ramSince) trackerObj.ramSince = nowMs;
            else if (nowMs - trackerObj.ramSince >= 5000 && !trackerObj.alertedRam) {
              showToast(`Warning: High RAM usage on ${vm.name} (>90%) for over 5 seconds.`, 'error');
              trackerObj.alertedRam = true;
            }
          } else {
            trackerObj.ramSince = undefined;
            trackerObj.alertedRam = false;
          }

          highUsageTracker.current[vm.id] = trackerObj;
        } else {
          delete highUsageTracker.current[vm.id];
        }
      });

    } catch (e) {
      console.error('Failed to fetch data', e);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, []);

  // Heartbeat for Active Sessions
  useEffect(() => {
    if (desktopVm) {
       const pingSession = () => {
          fetch('/api/sessions/heartbeat', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify({
                sessionId: sessionIdRef.current,
                vmId: desktopVm.id,
                isGuest: isGuestPreview && !isAuthenticated
             })
          }).catch(() => {});
       };
       pingSession(); // Initial ping
       const interval = setInterval(pingSession, 10000);
       return () => clearInterval(interval);
    }
  }, [desktopVm, isGuestPreview, isAuthenticated]);

  const handleAction = async (id: string, action: string, method = 'POST') => {
    try {
      const res = await fetch(`/api/vms/${id}/${action}`, { method });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || `Action ${action} successful`, 'success');
      } else {
        showToast(data.error || `Failed to ${action}`, 'error');
      }
      fetchData();
    } catch (e) {
      showToast(`Error executing ${action}`, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/vms/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Instance deleted", 'success');
      }
      fetchData();
    } catch (e) {
      showToast("Error deleting instance", 'error');
    }
  };

  const handleHostShutdown = async () => {
    if (shutdownPassword !== 'devil001') {
      showToast("Incorrect password. Shutdown aborted.", 'error');
      setShutdownPassword('');
      return;
    }
    try {
      const res = await fetch(`/api/host/shutdown?confirm=true`, { method: 'POST' });
      const data = await res.json();
      showToast(data.message || "Host is shutting down...", 'success');
      setShowShutdownConfirm(false);
      setShutdownPassword('');
    } catch (e) {
      showToast("Error executing host shutdown", 'error');
    }
  };

  const handleOpenConsole = async (vm: VM) => {
    setConsoleVm(vm);
    setConsoleLogs(["Connecting to serial console..."]);
    try {
      const res = await fetch(`/api/vms/${vm.id}/console`);
      const data = await res.json();
      if (data.logs) {
        setConsoleLogs(data.logs);
      }
    } catch (e) {
      setConsoleLogs(["Failed to connect to console."]);
    }
  };

  const handleRefreshConsole = async () => {
    if (!consoleVm) return;
    setConsoleLogs(["Refreshing logs..."]);
    try {
      const res = await fetch(`/api/vms/${consoleVm.id}/console`);
      const data = await res.json();
      if (data.logs) {
        setConsoleLogs(data.logs);
      }
    } catch (e) {
      setConsoleLogs(["Failed to connect to console."]);
    }
  };

  const handleOpenSsh = (vm: VM) => {
    setSshVm(vm);
    setTerminalHistory([
      { type: 'output', text: `Connecting to ${vm.name} at 192.168.1.${Math.floor(Math.random() * 200) + 10}...` },
      { type: 'output', text: `Welcome to Ubuntu 22.04.3 LTS (GNU/Linux 5.15.0-x64)` },
      { type: 'output', text: ` * Documentation:  https://help.ubuntu.com` },
      { type: 'output', text: ` * Management:     https://landscape.canonical.com` },
      { type: 'output', text: ` * Support:        https://ubuntu.com/advantage` }
    ]);
    setTerminalInput('');
  };

  const handleTerminalCommand = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const cmd = terminalInput.trim();
      setTerminalInput('');
      const prompt = `root@${sshVm?.name}:~# `;
      
      setTerminalHistory(prev => [...prev, { type: 'input', text: prompt + cmd }]);
      
      if (!cmd) return;

      setTimeout(() => {
        let output = '';
        switch (cmd.toLowerCase()) {
          case 'help':
            output = 'Available commands: help, ls, pwd, whoami, uptime, ping, clear, exit';
            break;
          case 'ls':
            output = 'bin  boot  dev  etc  home  lib  lib64  media  mnt  opt  proc  root  run  sbin  srv  sys  tmp  usr  var';
            break;
          case 'pwd':
            output = '/root';
            break;
          case 'whoami':
            output = 'root';
            break;
          case 'uptime':
            output = ` ${new Date().toLocaleTimeString()} up 1 day, load average: 0.01, 0.02, 0.00`;
            break;
          case 'ping':
            output = 'ping: usage error: Destination address required';
            break;
          case 'clear':
            setTerminalHistory([]);
            return;
          case 'exit':
            setSshVm(null);
            return;
          default:
            output = `bash: ${cmd}: command not found`;
        }
        setTerminalHistory(prev => [...prev, { type: 'output', text: output }]);
      }, 300);
    }
  };

  const handleDeleteSnapshot = async (vmId: string, snapshotId: string) => {
    try {
      const res = await fetch(`/api/vms/${vmId}/snapshots/${snapshotId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || "Snapshot deleted", 'success');
        setSnapshotVm(prev => {
          if (prev && prev.id === vmId) {
            return {
              ...prev,
              snapshots: prev.snapshots?.filter(s => s.id !== snapshotId)
            };
          }
          return prev;
        });
      } else {
        showToast(data.error || "Failed to delete snapshot", 'error');
      }
      fetchData();
    } catch (e) {
      showToast("Error deleting snapshot", 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVmConfig.name) return;
    
    await fetch('/api/vms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newVmConfig)
    });
    
    showToast(`Instance provisioned successfully`, 'success');
    setIsCreating(false);
    setNewVmConfig({ name: '', cpu: 2, ram: 4096, disk: 50, autostart: false, os: 'ubuntu' });
    fetchData();
  };

  const formatUptime = (ms?: number, state?: string) => {
    if (state === 'Starting') return 'Booting...';
    if (state === 'Stopping') return 'Shutting down...';
    if (!ms || state !== 'Running') return '-';
    
    const seconds = Math.floor((now - ms) / 1000);
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    
    return `${h}h ${m}m ${s}s`;
  };

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center font-mono bg-[#0c0c0e]">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  if (!isAuthenticated && !isGuestPreview) {
    return (
      <div className="min-h-screen bg-[#060608] flex items-center justify-center p-4">
        <div className="bg-[#111113] p-8 rounded-2xl border border-white/5 w-full max-w-sm shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-500 to-indigo-500"></div>
          <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-6 mx-auto">
            <Lock className="w-6 h-6 text-red-500" />
          </div>
          <h1 className="text-xl text-center text-white font-medium mb-2 tracking-wide">Admin Gateway</h1>
          <p className="text-zinc-500 text-sm text-center mb-8">System authorization required to access master controls and source code.</p>
          <form onSubmit={(e) => {
            e.preventDefault();
            if (loginPassword === 'devil001') {
              setIsAuthenticated(true);
              showToast("Authentication successful", "success");
            } else {
              showToast("Access Denied: Incorrect password", "error");
            }
          }}>
            <input 
              type="password"
              value={loginPassword}
              onChange={e => setLoginPassword(e.target.value)}
              className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white mb-6 focus:outline-none focus:border-red-500 transition-colors font-mono tracking-widest text-center"
              placeholder="••••••••"
              autoFocus
            />
            <button type="submit" className="w-full bg-white text-black hover:bg-zinc-200 font-medium py-3 rounded-lg transition-colors shadow-lg">
              Unlock Gateway
            </button>
            <button
              type="button"
              onClick={() => setIsGuestPreview(true)}
              className="w-full mt-4 text-sm text-zinc-500 hover:text-white transition-colors"
            >
              View as Guest
            </button>
          </form>
        </div>
        
        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-2 fade-in duration-200">
            <div className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl border backdrop-blur-md",
              toast.type === 'success' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
              toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-400" :
              "bg-blue-500/10 border-blue-500/20 text-blue-400"
            )}>
              {toast.type === 'success' && <CheckCircle className="w-5 h-5" />}
              {toast.type === 'error' && <AlertTriangle className="w-5 h-5" />}
              {toast.type === 'info' && <Info className="w-5 h-5" />}
              <span className="text-sm font-medium">{toast.message}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  const renderDesktopOs = () => {
    const isWindows = desktopVm?.os === 'windows';
    
    return (
    <div 
      className={cn(
        "fixed inset-0 z-[100] flex overflow-hidden text-white font-sans selection:bg-purple-500/30",
        isWindows 
          ? "bg-gradient-to-br from-[#005a9e] to-[#0078d4]" 
          : "bg-gradient-to-br from-[#4c1535] via-[#2f1b41] to-[#111111]"
      )}
    >
      {/* Top Bar for Linux, hidden in Windows */}
      {!isWindows && (
      <div className="absolute top-0 w-full h-7 bg-black/60 shadow-md backdrop-blur-md flex items-center justify-between px-4 z-20 text-sm">
        <div className="flex space-x-4 font-medium text-zinc-300 items-center">
          <span className="cursor-default hover:text-white transition-colors flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            NexusOS Admin
          </span>
          {desktopVm?.securityLevel === 'fortress' && (
             <span className="flex items-center gap-1.5 text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/30">
               <Shield className="w-3.5 h-3.5" /> IPS Active
             </span>
          )}
          {desktopVm?.publicIp && (
             <button
                 className="text-xs font-mono text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-0.5 rounded transition-colors"
                 title="Open in new tab"
                 onClick={() => window.open(`?connect=${desktopVm.id}${isGuestPreview && !isAuthenticated ? '&guest=true' : ''}`, '_blank')}
             >
                 IP: {desktopVm.publicIp}
             </button>
          )}
        </div>
        <div className="flex items-center text-zinc-300 font-medium">
          <span>{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="flex items-center gap-3 text-zinc-300">
          {isGuestPreview && !isAuthenticated && (
             <button onClick={() => {
                const pwd = window.prompt("Enter admin password to unlock:");
                if (pwd === "devil001") {
                   setIsAuthenticated(true);
                   setIsGuestPreview(false);
                } else if (pwd !== null) {
                   alert("Incorrect password");
                }
             }} className="flex items-center gap-1.5 hover:text-indigo-400 transition-colors bg-indigo-500/10 px-2 py-1 rounded" title="Unlock Admin Capabilities">
               <Lock className="w-3.5 h-3.5" />
               <span className="text-xs">Admin Access</span>
             </button>
          )}
          {(!isGuestPreview || isAuthenticated) && (
             <button onClick={() => {
                if (window.confirm(`Are you sure you want to delete ${desktopVm?.name}?`)) {
                   fetch(`/api/vms/${desktopVm?.id}`, { method: 'DELETE' }).then(() => {
                      window.location.href = '/';
                   });
                }
             }} className="hover:text-red-400 transition-colors flex items-center gap-1.5 bg-red-500/10 px-2 py-1 rounded" title="Delete Virtual Machine">
               <Trash2 className="w-3.5 h-3.5" />
               <span className="text-xs">Delete VM</span>
             </button>
          )}
          <button onClick={() => { 
             const url = new URL(window.location.href);
             url.searchParams.delete('connect');
             window.history.replaceState({}, document.title, url.toString());
             setDesktopVm(null); 
             setDesktopApp(null); 
          }} className="hover:text-red-400 transition-colors" title="Logout of Desktop">
            <Power className="w-4 h-4" />
          </button>
        </div>
      </div>
      )}

      {/* Linux Dock */}
      {!isWindows && (
      <div className="absolute left-0 top-0 h-full w-14 bg-black/40 backdrop-blur-md shadow-2xl flex flex-col items-center pt-10 pb-4 gap-2 z-10 border-r border-white/5">
        <button 
          onClick={() => setDesktopApp('terminal')} 
          className={cn("p-2 rounded-xl mt-2 transition-all group relative", desktopApp === 'terminal' ? "bg-white/20" : "hover:bg-white/10")}
          title="Terminal"
        >
          <div className="w-8 h-8 flex items-center justify-center bg-zinc-800 rounded-lg border border-zinc-600/50 group-hover:scale-105 transition-transform">
            <Terminal className="w-5 h-5 text-zinc-100" />
          </div>
          {desktopApp === 'terminal' && <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-1.5 bg-purple-400 rounded-r-md"></div>}
        </button>
        <button 
          onClick={() => setDesktopApp('editor')} 
          className={cn("p-2 rounded-xl transition-all group relative", desktopApp === 'editor' ? "bg-white/20" : "hover:bg-white/10")}
          title="Text Editor & Processor"
        >
          <div className="w-8 h-8 flex items-center justify-center bg-blue-700 rounded-lg border border-blue-500/50 group-hover:scale-105 transition-transform">
            <FileText className="w-5 h-5 text-blue-100" />
          </div>
          {desktopApp === 'editor' && <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-1.5 bg-purple-400 rounded-r-md"></div>}
        </button>
        <button 
          onClick={() => setDesktopApp('browser')} 
          className={cn("p-2 rounded-xl transition-all group relative", desktopApp === 'browser' ? "bg-white/20" : "hover:bg-white/10")}
          title="Web Browser"
        >
          <div className="w-8 h-8 flex items-center justify-center bg-orange-600 rounded-lg border border-orange-500/50 group-hover:scale-105 transition-transform">
            <Globe className="w-5 h-5 text-white" />
          </div>
          {desktopApp === 'browser' && <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-1.5 bg-purple-400 rounded-r-md"></div>}
        </button>
        <button 
          onClick={() => setDesktopApp('calculator')} 
          className={cn("p-2 rounded-xl transition-all group relative", desktopApp === 'calculator' ? "bg-white/20" : "hover:bg-white/10")}
          title="Calculator"
        >
          <div className="w-8 h-8 flex items-center justify-center bg-emerald-600 rounded-lg border border-emerald-500/50 group-hover:scale-105 transition-transform">
            <Calculator className="w-5 h-5 text-white" />
          </div>
          {desktopApp === 'calculator' && <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-1.5 bg-purple-400 rounded-r-md"></div>}
        </button>
        <button 
          onClick={() => setDesktopApp('files')} 
          className={cn("p-2 rounded-xl transition-all group relative", desktopApp === 'files' ? "bg-white/20" : "hover:bg-white/10")}
          title="File Manager"
        >
          <div className="w-8 h-8 flex items-center justify-center bg-amber-600 rounded-lg border border-amber-500/50 group-hover:scale-105 transition-transform">
            <Folder className="w-5 h-5 text-white" />
          </div>
          {desktopApp === 'files' && <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-1 h-1.5 bg-purple-400 rounded-r-md"></div>}
        </button>
      </div>
      )}

      {/* Workspace content */}
      <div className={cn("flex-1 w-full h-full relative", isWindows ? "pb-12" : "pt-10 pl-20 p-6")}>
        
        {desktopVm?.securityLevel === 'fortress' && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-0 opacity-40 mix-blend-screen pointer-events-none flex flex-col items-center">
            <Shield className="w-64 h-64 text-emerald-500 blur-3xl animate-pulse" />
            <div className="text-emerald-400 font-mono text-sm tracking-[0.2em] uppercase bg-black/40 px-4 py-1 rounded border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
              Fortress Defense Active // Zero-Trust // Next-Gen IPS // Anti-Malware
            </div>
          </div>
        )}

        {desktopApp === 'browser' && desktopVm && (
          <div className="absolute top-10 left-20 w-[800px] h-[600px] bg-white rounded-lg shadow-2xl border border-black/20 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className={cn("h-10 flex items-center justify-between px-4 cursor-default", isWindows ? "bg-zinc-200" : "bg-[#2d2d2d]")}>
              <span className={cn("text-sm font-medium tracking-wide flex items-center gap-2", isWindows ? "text-zinc-800" : "text-zinc-200")}>
                <Globe className="w-4 h-4" /> Web Browser
              </span>
              <button onClick={() => setDesktopApp(null)} className={cn("p-1 rounded-full transition-colors", isWindows ? "hover:bg-red-500 hover:text-white text-zinc-600" : "hover:bg-white/10 text-zinc-400 hover:text-white")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            
            {/* Address Bar */}
            <div className={cn("flex items-center gap-2 p-2 border-b", isWindows ? "bg-zinc-100 border-zinc-300" : "bg-[#333333] border-[#1e1e1e]")}>
               <div className="flex items-center gap-1">
                 <button 
                   onClick={() => {
                     if (browserHistoryIndex > 0) {
                       const newIndex = browserHistoryIndex - 1;
                       setBrowserHistoryIndex(newIndex);
                       setBrowserUrl(browserHistory[newIndex]);
                       setBrowserInput(browserHistory[newIndex]);
                     }
                   }}
                   disabled={browserHistoryIndex === 0}
                   className={cn("p-1.5 rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed", isWindows ? "text-zinc-600 hover:bg-black/10" : "text-zinc-300 hover:bg-white/10")} 
                   title="Back"
                 >
                   <ArrowLeft className="w-4 h-4" />
                 </button>
                 <button 
                   onClick={() => {
                     if (browserHistoryIndex < browserHistory.length - 1) {
                       const newIndex = browserHistoryIndex + 1;
                       setBrowserHistoryIndex(newIndex);
                       setBrowserUrl(browserHistory[newIndex]);
                       setBrowserInput(browserHistory[newIndex]);
                     }
                   }}
                   disabled={browserHistoryIndex === browserHistory.length - 1}
                   className={cn("p-1.5 rounded transition-colors disabled:opacity-30 disabled:cursor-not-allowed", isWindows ? "text-zinc-600 hover:bg-black/10" : "text-zinc-300 hover:bg-white/10")} 
                   title="Forward"
                 >
                   <ArrowRight className="w-4 h-4" />
                 </button>
                 <button 
                   onClick={() => setBrowserUrl(browserUrl + (browserUrl.includes('#') ? '&' : '#') + 'refresh=' + Date.now())} 
                   className={cn("p-1.5 rounded transition-colors", isWindows ? "text-zinc-600 hover:bg-black/10" : "text-zinc-300 hover:bg-white/10")} 
                   title="Refresh"
                 >
                   <RotateCw className="w-4 h-4" />
                 </button>
               </div>
               <form 
                 onSubmit={(e) => {
                   e.preventDefault();
                   let url = browserInput.trim();
                   if (!url) return;
                   
                   // Check if it's a URL or search query
                   if (url.match(/^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/)) {
                     if (!url.startsWith('http')) {
                       url = 'https://' + url;
                     }
                   } else {
                     // Wikipedia search layout as it allows framing
                     url = `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(url)}`;
                   }
                   
                   if (url !== browserUrl) {
                     setBrowserInput(url);
                     setBrowserUrl(url);
                     
                     setBrowserHistory(prev => {
                       const newHistory = prev.slice(0, browserHistoryIndex + 1);
                       newHistory.push(url);
                       return newHistory;
                     });
                     setBrowserHistoryIndex(prev => prev + 1);
                   }
                 }}
                 className="flex-1 flex"
               >
                 <input 
                   type="text" 
                   value={browserInput}
                   onChange={e => setBrowserInput(e.target.value)}
                   placeholder="Search or enter web address"
                   className={cn(
                     "w-full px-3 py-1.5 text-sm rounded-full outline-none transition-colors", 
                     isWindows 
                       ? "bg-white border text-zinc-800 focus:border-blue-400 focus:ring-1 focus:ring-blue-400 border-zinc-300" 
                       : "bg-[#222222] text-zinc-100 border border-transparent focus:bg-[#1a1a1a] focus:border-[#444444]"
                   )}
                 />
               </form>
            </div>

            <div className="flex-1 bg-white">
               <iframe src={browserUrl} className="w-full h-full border-0" title="Browser View"></iframe>
            </div>
          </div>
        )}

        {desktopApp === 'calculator' && desktopVm && (
          <div className="absolute top-24 left-32 w-[320px] h-[480px] bg-zinc-100 rounded-lg shadow-2xl border border-black/20 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className={cn("h-10 flex items-center justify-between px-4 cursor-default", isWindows ? "bg-zinc-200" : "bg-[#2d2d2d]")}>
              <span className={cn("text-sm font-medium tracking-wide", isWindows ? "text-zinc-800" : "text-zinc-200")}>Calculator</span>
              <button onClick={() => setDesktopApp(null)} className={cn("p-1 rounded-full transition-colors", isWindows ? "hover:bg-red-500 hover:text-white text-zinc-600" : "hover:bg-white/10 text-zinc-400 hover:text-white")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-zinc-100 flex flex-col p-4 text-zinc-800">
               <div className="h-20 bg-white rounded border border-zinc-300 text-right text-4xl p-4 mb-4 font-mono shadow-inner">0</div>
               <div className="grid grid-cols-4 gap-2 flex-1">
                 {['C','/','*','-','7','8','9','+','4','5','6','=','1','2','3','0','.','Del'].map((btn, i) => (
                    <button key={i} className="bg-white hover:bg-zinc-200 border border-zinc-300 rounded shadow-sm text-lg font-medium transition-colors">
                      {btn}
                    </button>
                 ))}
               </div>
            </div>
          </div>
        )}

        {desktopApp === 'files' && desktopVm && (
          <div className="absolute top-16 left-32 w-[700px] h-[500px] bg-zinc-100 rounded-lg shadow-2xl border border-black/20 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className={cn("h-10 flex items-center justify-between px-4 cursor-default", isWindows ? "bg-zinc-200" : "bg-[#2d2d2d]")}>
              <span className={cn("text-sm font-medium tracking-wide flex items-center gap-2", isWindows ? "text-zinc-800" : "text-zinc-200")}>
                <Folder className="w-4 h-4" /> File Explorer
              </span>
              <button onClick={() => setDesktopApp(null)} className={cn("p-1 rounded-full transition-colors", isWindows ? "hover:bg-red-500 hover:text-white text-zinc-600" : "hover:bg-white/10 text-zinc-400 hover:text-white")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex bg-zinc-200 border-b border-zinc-300 p-2 gap-2">
               <label className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-zinc-300 rounded hover:bg-zinc-50 text-sm font-medium text-zinc-700 cursor-pointer transition-colors shadow-sm">
                 <Upload className="w-4 h-4" /> Upload
                 <input 
                   type="file" 
                   className="hidden" 
                   onChange={(e) => {
                     const file = e.target.files?.[0];
                     if(file) {
                       const newFile = {
                         name: file.name,
                         size: file.size,
                         type: file.type || 'application/octet-stream',
                         url: URL.createObjectURL(file)
                       };
                       setVmFiles(prev => [...prev, newFile]);
                     }
                     e.target.value = '';
                   }} 
                 />
               </label>
            </div>
            <div className="flex-1 bg-white p-4 overflow-y-auto">
               {vmFiles.length === 0 ? (
                 <div className="flex flex-col items-center justify-center h-full text-zinc-400">
                   <Folder className="w-12 h-12 mb-3 text-zinc-300" />
                   <p>This folder is empty.</p>
                 </div>
               ) : (
                 <div className="grid grid-cols-4 md:grid-cols-5 gap-4">
                   {vmFiles.map((file, i) => (
                     <div key={i} className="flex flex-col items-center p-3 rounded hover:bg-zinc-100 group transition-colors text-center cursor-default">
                       <File className="w-10 h-10 text-indigo-400 mb-2" />
                       <span className="text-xs text-zinc-700 truncate w-full font-medium mb-1" title={file.name}>{file.name}</span>
                       <span className="text-[10px] text-zinc-500">{(file.size / 1024).toFixed(1)} KB</span>
                       
                       {/* Download Action */}
                       <a 
                         href={file.url} 
                         download={file.name}
                         className="absolute opacity-0 group-hover:opacity-100 mt-16 bg-white border border-zinc-300 shadow-lg p-1.5 rounded-full text-zinc-700 hover:text-indigo-600 transition-all z-10"
                         title="Download"
                         onClick={(e) => e.stopPropagation()}
                       >
                         <Download className="w-3.5 h-3.5" />
                       </a>
                     </div>
                   ))}
                 </div>
               )}
            </div>
          </div>
        )}

        {desktopApp === 'editor' && desktopVm && (
          <div className="absolute top-10 left-20 w-[800px] h-[600px] bg-[#1e1e1e] rounded-lg shadow-2xl border border-white/10 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className={cn("h-10 flex items-center justify-between px-4 cursor-default selection:bg-transparent", isWindows ? "bg-zinc-200 text-zinc-800" : "bg-[#2d2d2d] text-zinc-200")}>
              <span className="text-sm font-medium tracking-wide">Notepad</span>
              <button onClick={() => setDesktopApp(null)} className={cn("p-1 transition-colors rounded-full", isWindows ? "hover:bg-red-500 hover:text-white text-zinc-600" : "hover:bg-white/10 text-zinc-400 hover:text-white")}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {!isWindows ? (
              <div className="flex-1 flex overflow-hidden">
                <div className="flex-1 flex flex-col">
                  <div className="h-8 bg-[#1e1e1e] border-b border-white/5 flex items-center px-4">
                     <span className="text-xs text-zinc-500 font-mono">script.sh</span>
                  </div>
                  <textarea 
                    value={editorText} 
                    onChange={e => setEditorText(e.target.value)} 
                    className={cn("flex-1 bg-transparent p-4 outline-none font-mono text-sm resize-none leading-relaxed text-zinc-300 disabled:opacity-50")} 
                    spellCheck={false}
                  />
                </div>
                <div className="w-[300px] bg-[#181818] border-l border-white/5 flex flex-col">
                  <div className="p-3 border-b border-white/5 flex justify-between items-center bg-[#252526]">
                    <span className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">Process Log</span>
                    <button 
                      onClick={async () => {
                          setEditorOutput('Processing keywords & scripts...');
                          try {
                            const res = await fetch(`/api/vms/${desktopVm.id}/execute`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({script: editorText})});
                            const data = await res.json();
                            setEditorOutput(data.output || 'No output');
                          } catch (e) {
                            setEditorOutput('Connection Error: Failed to execute script.');
                          }
                      }} 
                      className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-white px-3 py-1.5 rounded text-xs flex items-center gap-1.5 font-medium transition-colors shadow-lg"
                    >
                      <Play className="w-3 h-3 fill-current" /> Run
                    </button>
                  </div>
                  <div className="flex-1 p-4 font-mono text-xs text-emerald-400 whitespace-pre-wrap overflow-y-auto">
                    {editorOutput}
                  </div>
                </div>
              </div>
            ) : (
                <textarea 
                  value={editorText} 
                  onChange={e => setEditorText(e.target.value)} 
                  className={cn("flex-1 bg-white p-4 outline-none font-sans text-sm resize-none text-black selection:bg-blue-200")} 
                  spellCheck={false}
                  placeholder="Type your notes here..."
                />
            )}
          </div>
        )}

        {desktopApp === 'terminal' && desktopVm && (
          <div className="absolute top-20 left-40 w-[600px] h-[400px] rounded-lg shadow-2xl border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 bg-black/90 backdrop-blur border-white/10">
            <div className={cn("h-8 flex items-center justify-between px-4 cursor-default border-b border-white/5", isWindows ? "bg-white text-zinc-800" : "bg-[#1a0513]")}>
              <span className={cn("text-xs font-medium", isWindows ? "text-zinc-800" : "text-zinc-300")}>{isWindows ? 'Command Prompt' : `root@${desktopVm.name}: ~`}</span>
              <button onClick={() => setDesktopApp(null)} className={cn("p-1 transition-colors rounded-full", isWindows ? "hover:bg-red-500 hover:text-white text-zinc-600" : "hover:bg-white/10 text-zinc-400 hover:text-white")}>
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex-1 p-4 font-mono text-sm text-zinc-100 cursor-text bg-black" onClick={() => document.getElementById('desktop-terminal-input')?.focus()}>
              <div className={isWindows ? "text-zinc-300 mb-2" : "text-emerald-400 mb-2"}>
                {isWindows ? "Microsoft Windows [Version 10.0.20348.1]\n(c) Microsoft Corporation. All rights reserved." : "Welcome to Ubuntu 22.04 LTS Desktop."}
              </div>
              <div className="flex items-center">
                <span className={cn("mr-2 font-bold", isWindows ? "text-zinc-300" : "text-emerald-400")}>
                  {isWindows ? "C:\\Users\\Administrator>" : `root@${desktopVm.name}:~#`}
                </span>
                  <input
                    id="desktop-terminal-input"
                    type="text"
                    onKeyDown={(e) => {
                      if(e.key === 'Enter') {
                         e.currentTarget.value = '';
                      }
                    }}
                    className="flex-1 bg-transparent outline-none font-mono caret-white text-white"
                    autoFocus
                    autoComplete="off"
                    spellCheck="false"
                  />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Windows Taskbar */}
      {isWindows && (
      <div className="absolute bottom-0 w-full h-12 bg-white/10 backdrop-blur-xl border-t border-white/20 flex items-center px-2 z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.2)]">
        <div className="flex items-center justify-center w-full gap-2">
           <button 
             className="p-1.5 hover:bg-white/10 rounded transition-colors group relative"
             title="Start"
           >
             <div className="w-8 h-8 flex items-center justify-center text-blue-400 group-hover:scale-105 transition-transform">
               <svg viewBox="0 0 88 88" className="w-5 h-5 fill-current"><path d="M0 12.402l35.687-4.86.016 34.423-35.67.203-.033-29.766zm35.67 33.529l.016 34.453L0 75.498V45.748l35.67.183zm4.326-39.027L87.314 0v41.527l-47.318.376V6.904zm47.318 39.05L87.314 88l-47.318-6.66-.016-35.146 47.318-.24z"/></svg>
             </div>
           </button>
           <div className="w-px h-6 bg-white/20 mx-1"></div>
           <button 
             onClick={() => setDesktopApp('browser')} 
             className={cn("p-1.5 rounded transition-all group relative", desktopApp === 'browser' ? "bg-white/20 shadow-inner" : "hover:bg-white/10")}
             title="Internet Explorer / Edge"
           >
             <div className="w-8 h-8 flex items-center justify-center text-blue-300 group-hover:scale-105 transition-transform">
               <Globe className="w-5 h-5" />
             </div>
             {desktopApp === 'browser' && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-white/50 rounded-t-md"></div>}
           </button>
           <button 
             onClick={() => setDesktopApp('terminal')} 
             className={cn("p-1.5 rounded transition-all group relative", desktopApp === 'terminal' ? "bg-white/20 shadow-inner" : "hover:bg-white/10")}
             title="Command Prompt"
           >
             <div className="w-8 h-8 flex items-center justify-center text-zinc-100 group-hover:scale-105 transition-transform">
               <Terminal className="w-5 h-5" />
             </div>
             {desktopApp === 'terminal' && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-white/50 rounded-t-md"></div>}
           </button>
           <button 
             onClick={() => setDesktopApp('editor')} 
             className={cn("p-1.5 rounded transition-all group relative", desktopApp === 'editor' ? "bg-white/20 shadow-inner" : "hover:bg-white/10")}
             title="Notepad"
           >
             <div className="w-8 h-8 flex items-center justify-center text-yellow-300 group-hover:scale-105 transition-transform">
               <FileText className="w-5 h-5" />
             </div>
             {desktopApp === 'editor' && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-white/50 rounded-t-md"></div>}
           </button>
           <button 
             onClick={() => setDesktopApp('calculator')} 
             className={cn("p-1.5 rounded transition-all group relative", desktopApp === 'calculator' ? "bg-white/20 shadow-inner" : "hover:bg-white/10")}
             title="Calculator"
           >
             <div className="w-8 h-8 flex items-center justify-center text-zinc-300 group-hover:scale-105 transition-transform">
               <Calculator className="w-5 h-5" />
             </div>
             {desktopApp === 'calculator' && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-white/50 rounded-t-md"></div>}
           </button>
           <button 
             onClick={() => setDesktopApp('files')} 
             className={cn("p-1.5 rounded transition-all group relative", desktopApp === 'files' ? "bg-white/20 shadow-inner" : "hover:bg-white/10")}
             title="File Explorer"
           >
             <div className="w-8 h-8 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
               <Folder className="w-5 h-5" />
             </div>
             {desktopApp === 'files' && <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-white/50 rounded-t-md"></div>}
           </button>
        </div>
        
        {/* Taskbar Right side (Tray) */}
        <div className="absolute right-2 h-full flex items-center gap-3 px-2 text-white/90 text-xs text-right">
           {desktopVm?.securityLevel === 'fortress' && (
              <div className="flex items-center text-emerald-400 mr-2" title="Fortress Mode: Protected">
                 <Shield className="w-4 h-4 fill-emerald-500/20" />
              </div>
           )}
           <div className="flex flex-col items-end justify-center pointer-events-none">
             <span>{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
             <span>{new Date().toLocaleDateString('en-US')}</span>
           </div>
           <button onClick={() => { 
             const url = new URL(window.location.href);
             url.searchParams.delete('connect');
             window.history.replaceState({}, document.title, url.toString());
             setDesktopVm(null); 
             setDesktopApp(null); 
           }} className="hover:text-red-400 transition-colors ml-2" title="Logout of Desktop">
             <Power className="w-4 h-4" />
           </button>
        </div>

      </div>
      )}
    </div>
    );
  };

  if (isGuestPreview && desktopVm) {
    return renderDesktopOs();
  }

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-zinc-300 font-sans p-6 md:p-10 selection:bg-indigo-500/30">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-2 fade-in duration-200">
            <div className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl border backdrop-blur-md",
              toast.type === 'success' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
              toast.type === 'error' ? "bg-red-500/10 border-red-500/20 text-red-400" :
              "bg-blue-500/10 border-blue-500/20 text-blue-400"
            )}>
              {toast.type === 'success' && <CheckCircle className="w-5 h-5" />}
              {toast.type === 'error' && <AlertTriangle className="w-5 h-5" />}
              {toast.type === 'info' && <Info className="w-5 h-5" />}
              <span className="text-sm font-medium">{toast.message}</span>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="flex items-end justify-between border-b border-white/10 pb-6">
          <div>
            <h1 className="text-3xl font-medium text-zinc-100 tracking-tight flex items-center gap-3">
              <Server className="w-8 h-8 text-indigo-400" />
              Nexus Cloud
            </h1>
            <p className="text-zinc-500 mt-2 font-mono text-xs uppercase tracking-widest flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              System Online • {stats.os} {stats.arch} • Ping {lastUpdated.getSeconds()}s
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            {isGuestPreview && !isAuthenticated ? (
               <>
                 <button onClick={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.set('guest', 'true');
                    navigator.clipboard.writeText(url.toString());
                    showToast("Guest link copied to clipboard", "success");
                 }} className="flex items-center gap-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                   <Copy className="w-4 h-4" /> Guest Link
                 </button>
                 <button onClick={() => {
                    setIsAuthenticated(false);
                    setIsGuestPreview(false);
                    const url = new URL(window.location.href);
                    url.searchParams.delete('guest');
                    window.history.replaceState({}, document.title, url.toString());
                 }} className="flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                   <LogOut className="w-4 h-4" /> Log Out
                 </button>
               </>
            ) : (
                <>
                  <button onClick={() => {
                      const dataStr = JSON.stringify(vms, null, 2);
                      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
                      const exportFileDefaultName = `nexus-backup-${new Date().toISOString().split('T')[0]}.json`;

                      const linkElement = document.createElement('a');
                      linkElement.setAttribute('href', dataUri);
                      linkElement.setAttribute('download', exportFileDefaultName);
                      linkElement.click();
                      showToast("Full system backup exported", "success");
                  }} className="flex items-center gap-2 bg-[#18181b] hover:bg-white/10 text-zinc-300 border border-white/10 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    <Download className="w-4 h-4" /> Backup
                  </button>
                  <button onClick={() => {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('guest');
                      navigator.clipboard.writeText(url.toString());
                      showToast("Admin link copied to clipboard", "success");
                  }} className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    <Lock className="w-4 h-4" /> Admin Link
                  </button>
                  <button onClick={() => {
                      const url = new URL(window.location.href);
                      url.searchParams.set('guest', 'true');
                      navigator.clipboard.writeText(url.toString());
                      showToast("Guest link copied to clipboard", "success");
                  }} className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    <Copy className="w-4 h-4" /> Guest Link
                  </button>
                  <button 
                    onClick={() => setIsCreating(true)}
                    className="flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Provision VM
                  </button>
                  <button onClick={() => {
                      setIsAuthenticated(false);
                      setIsGuestPreview(false);
                      const url = new URL(window.location.href);
                      url.searchParams.delete('guest');
                      window.history.replaceState({}, document.title, url.toString());
                  }} className="flex items-center gap-2 bg-zinc-800 hover:bg-red-500/20 text-zinc-300 hover:text-red-500 px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    <LogOut className="w-4 h-4" /> Log Out
                  </button>
                  <button 
                    onClick={() => setShowShutdownConfirm(true)}
                    title="Shutter Off (Host Shutdown)"
                    className="flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  >
                    <Power className="w-4 h-4" />
                  </button>
                </>
            )}
          </div>
        </header>

        {/* Create Modal */}
        {isCreating && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-[#18181b] border border-white/10 p-6 rounded-xl w-full max-w-md shadow-2xl">
              <h2 className="text-xl font-medium text-white mb-6 tracking-tight">Provision Instance</h2>
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5">Instance Name</label>
                  <input 
                    type="text" 
                    value={newVmConfig.name}
                    onChange={(e) => setNewVmConfig({...newVmConfig, name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')})}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 font-mono text-sm"
                    placeholder="web-server-01"
                    required
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5">vCPUs</label>
                    <input 
                      type="number" min="1" max="1024"
                      value={newVmConfig.cpu}
                      onChange={(e) => setNewVmConfig({...newVmConfig, cpu: parseInt(e.target.value)})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5">Memory (MB)</label>
                    <input 
                      type="number" step="1024" min="1024" max="2048000"
                      value={newVmConfig.ram}
                      onChange={(e) => setNewVmConfig({...newVmConfig, ram: parseInt(e.target.value)})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5">Storage (GB)</label>
                    <input 
                      type="number" min="10"
                      value={newVmConfig.disk}
                      onChange={(e) => setNewVmConfig({...newVmConfig, disk: parseInt(e.target.value)})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5">Operating System</label>
                    <select
                      value={newVmConfig.os}
                      onChange={(e) => setNewVmConfig({...newVmConfig, os: e.target.value as 'ubuntu' | 'windows'})}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-indigo-500 text-sm"
                    >
                      <option value="ubuntu">Ubuntu 22.04 LTS</option>
                      <option value="windows">Windows Server 2022</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-400 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5" /> Cyber Security Defense
                  </label>
                  <select 
                    value={newVmConfig.securityLevel}
                    onChange={(e) => setNewVmConfig({...newVmConfig, securityLevel: e.target.value as 'standard' | 'fortress'})}
                    className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-emerald-500 text-sm"
                  >
                    <option value="standard">Standard Protection</option>
                    <option value="fortress">Fortress Mode (Anti-Malware, IPS, Zero-Trust)</option>
                  </select>
                </div>

                <div className="flex items-center mt-2">
                  <input
                    type="checkbox"
                    id="autostart"
                    checked={newVmConfig.autostart}
                    onChange={(e) => setNewVmConfig({...newVmConfig, autostart: e.target.checked})}
                    className="w-4 h-4 bg-black/40 border border-white/10 rounded text-indigo-500 focus:ring-indigo-500 focus:ring-1 focus:outline-none"
                  />
                  <label htmlFor="autostart" className="ml-2 text-sm text-zinc-300">
                    Auto-start on Host Boot
                  </label>
                </div>

                <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-white/10">
                  <button type="button" onClick={() => setIsCreating(false)} className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-lg transition-colors">
                    Deploy
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Telemetry Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
           {/* CPU Card */}
           <div className="bg-[#18181b] border border-white/5 rounded-xl p-5 shadow-sm">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2 text-zinc-400">
                  <Cpu className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-medium text-sm">Host CPU</h3>
                </div>
                <span className="font-mono text-xl font-medium text-white">{stats.cpu_usage.toFixed(1)}%</span>
              </div>
              
              <div className="h-16 w-full -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.history}>
                    <defs>
                      <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#818cf8" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#818cf8" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="cpu" stroke="#818cf8" fillOpacity={1} fill="url(#colorCpu)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
           </div>

           {/* RAM Card */}
           <div className="bg-[#18181b] border border-white/5 rounded-xl p-5 shadow-sm">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2 text-zinc-400">
                  <MemoryStick className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-medium text-sm">Host Memory</h3>
                </div>
                <span className="font-mono text-xl font-medium text-white">{stats.memory_usage.toFixed(1)}%</span>
              </div>
              
              <div className="h-16 w-full -ml-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stats.history}>
                    <defs>
                      <linearGradient id="colorRam" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34d399" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#34d399" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="ram" stroke="#34d399" fillOpacity={1} fill="url(#colorRam)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
           </div>

           {/* Disk Card */}
           <div className="bg-[#18181b] border border-white/5 rounded-xl p-5 shadow-sm flex flex-col justify-between">
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2 text-zinc-400">
                  <HardDrive className="w-5 h-5 text-amber-400" />
                  <h3 className="font-medium text-sm">Storage Pool</h3>
                </div>
                <span className="font-mono text-xl font-medium text-white">{stats.disk_used_gb.toFixed(0)} GB</span>
              </div>
              
              <div className="space-y-2">
                <div className="flex justify-between text-xs text-zinc-500 font-mono">
                  <span>Used</span>
                  <span>{(stats.disk_used_gb + stats.disk_free_gb).toFixed(0)} GB Total</span>
                </div>
                <div className="w-full bg-black/50 rounded-full h-2 overflow-hidden">
                  <div 
                    className="bg-amber-400 h-2 rounded-full" 
                    style={{ width: `${(stats.disk_used_gb / (stats.disk_used_gb + stats.disk_free_gb)) * 100}%` }}
                  ></div>
                </div>
              </div>
           </div>
        </div>

        {/* VM Instances Table / Cards */}
        <div className="mt-8">
          <div className="flex items-center justify-between mb-4">
             <h2 className="text-lg font-medium tracking-tight text-zinc-100 flex items-center gap-2">
                <Activity className="w-5 h-5 text-zinc-400" />
                Virtual Machines ({vms.length})
             </h2>
             <div className="relative">
               <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
               <input 
                 type="text" 
                 placeholder="Search by name..." 
                 value={searchQuery}
                 onChange={(e) => setSearchQuery(e.target.value)}
                 className="pl-9 pr-4 py-2 bg-black/40 border border-white/10 rounded-lg text-sm text-white focus:outline-none focus:border-indigo-500/50 w-64 transition-colors"
               />
             </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vms.filter(vm => vm.name.toLowerCase().includes(searchQuery.toLowerCase())).map(vm => (
              <div key={vm.id} className="bg-[#18181b] border border-white/5 rounded-xl p-5 hover:border-white/10 transition-colors group relative overflow-hidden">
                
                {vm.state === 'Running' && (
                  <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-[50px] -z-10 rounded-full"></div>
                )}

                <div className="flex justify-between items-start mb-6">
                  <div>
                    <h3 className="text-base font-medium text-white flex items-center gap-2">
                      <span className="text-[10px] bg-white/10 text-zinc-300 px-1.5 py-0.5 rounded-sm uppercase tracking-wider font-semibold">
                        {vm.os === 'windows' ? 'Win' : 'Ubu'}
                      </span>
                      {vm.name}
                      {vm.autostart && (
                        <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 rounded-sm border border-indigo-500/20 uppercase tracking-wider ml-1" title="Auto-starts on Boot">
                          Auto
                        </span>
                      )}
                      {vm.securityLevel === 'fortress' && (
                         <span className="flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-sm border border-emerald-500/20 uppercase tracking-wider ml-1" title="Fortress Security Mode (Anti-Malware, IPS)">
                           <Shield className="w-3 h-3" /> Protected
                         </span>
                      )}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={cn(
                        "w-2 h-2 rounded-full",
                        vm.state === 'Running' ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : 
                        vm.state === 'Shut Off' ? "bg-zinc-600" : "bg-amber-500 animate-pulse"
                      )}></span>
                      <span className="font-mono text-xs uppercase tracking-widest text-zinc-400">
                        {vm.state}
                      </span>
                      {vm.publicIp && vm.state === 'Running' && (
                        <>
                          <span className="text-zinc-600 px-1">•</span>
                          <button onClick={(e) => {
                            e.stopPropagation();
                            window.open(`?connect=${vm.id}${isGuestPreview && !isAuthenticated ? '&guest=true' : ''}`, '_blank');
                          }} className="font-mono text-xs text-indigo-400 hover:text-indigo-300 hover:underline transition-colors" title="Access via IP">
                            IP: {vm.publicIp}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isAuthenticated && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {vm.state === 'Running' && (
                          <>
                            <button onClick={() => window.open(`?connect=${vm.id}`, '_blank')} className="p-2 bg-indigo-500/10 hover:bg-indigo-500/30 rounded-lg text-indigo-400 transition-colors" title="External Web Access Link">
                              <ExternalLink className="w-4 h-4" />
                            </button>
                            <button onClick={() => setDesktopVm(vm)} className="p-2 bg-purple-500/20 hover:bg-purple-500/40 rounded-lg text-purple-400 border border-purple-500/20 hover:border-purple-500/40 transition-colors" title="Linux Desktop Environment">
                              <Layout className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleOpenSsh(vm)} className="p-2 bg-indigo-500/20 hover:bg-indigo-500/40 rounded-lg text-indigo-400 border border-indigo-500/20 hover:border-indigo-500/40 transition-colors" title="Web Terminal (SSH)">
                              <Monitor className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleOpenConsole(vm)} className="p-2 bg-black/40 hover:bg-black/60 rounded-lg text-zinc-300 hover:text-white transition-colors" title="Serial Console">
                              <Terminal className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleAction(vm.id, 'save')} className="p-2 bg-black/40 hover:bg-blue-500/20 rounded-lg text-blue-400 transition-colors" title="Take Snapshot">
                              <Camera className="w-4 h-4" />
                            </button>
                            <button onClick={() => {
                              // Find the full VM state from the list to ensure we have latest snapshots
                              const fullVm = vms.find(v => v.id === vm.id) || vm;
                              setSnapshotVm(fullVm);
                            }} className="p-2 bg-black/40 hover:bg-zinc-500/20 rounded-lg text-zinc-400 hover:text-white transition-colors" title="View Details">
                              <History className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleAction(vm.id, 'pause')} className="p-2 bg-black/40 hover:bg-black/60 rounded-lg text-zinc-400 hover:text-white transition-colors" title="Pause">
                              <Pause className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleAction(vm.id, 'reboot')} className="p-2 bg-black/40 hover:bg-black/60 rounded-lg text-indigo-400 transition-colors" title="Reboot">
                              <RotateCw className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {vm.state === 'Paused' && (
                          <>
                            <button onClick={() => handleAction(vm.id, 'resume')} className="p-2 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg text-blue-400 transition-colors" title="Resume">
                              <Play className="w-4 h-4 ml-0.5" />
                            </button>
                          </>
                        )}
                        {vm.state === 'Shut Off' && (
                          <>
                            <button onClick={() => handleAction(vm.id, 'clone')} className="p-2 bg-black/40 hover:bg-black/60 rounded-lg text-indigo-400 transition-colors" title="Clone Instance">
                              <Copy className="w-4 h-4" />
                            </button>
                          </>
                        )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-4 mt-auto">
                  <div>
                    <span className="block text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Compute</span>
                    <span className="font-mono text-xs text-zinc-300">{vm.cpu} vCPU</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Memory</span>
                    <span className="font-mono text-xs text-zinc-300">{(vm.ram / 1024).toFixed(1)} GB</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Storage</span>
                    <span className="font-mono text-xs text-zinc-300">{vm.disk} GB</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-zinc-500 uppercase tracking-widest mb-1">Uptime & State</span>
                    <span className="font-mono text-xs text-zinc-300">{formatUptime(vm.uptime, vm.state)}</span>
                  </div>
                </div>

                {(isAuthenticated || vm.state === 'Running') && (
                  <div className="mt-5 pt-4 border-t border-white/5 flex items-center justify-between">
                     <div className="flex gap-2">
                       {vm.state === 'Running' && (
                         <button onClick={() => setDesktopVm(vm)} className="flex items-center gap-1.5 px-4 py-2 bg-purple-500/10 text-purple-400 hover:bg-purple-500 hover:text-white rounded-lg text-xs font-semibold transition-all border border-purple-500/20 shadow-lg shadow-purple-500/10">
                           <Layout className="w-3.5 h-3.5" /> Use VM
                         </button>
                       )}
                       {isAuthenticated && (
                         <>
                           {vm.state !== 'Running' ? (
                             <button onClick={() => handleAction(vm.id, 'start')} className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500 hover:text-emerald-950 rounded-lg text-xs font-semibold transition-all border border-emerald-500/20">
                               <Play className="w-3.5 h-3.5" /> Run
                             </button>
                           ) : (
                             <button onClick={() => handleAction(vm.id, 'stop')} className="flex items-center gap-1.5 px-4 py-2 bg-amber-500/10 text-amber-400 hover:bg-amber-500 hover:text-amber-950 rounded-lg text-xs font-semibold transition-all border border-amber-500/20">
                               <Square className="w-3.5 h-3.5" /> Stop
                             </button>
                           )}
                         </>
                       )}
                     </div>
                     {isAuthenticated && (
                       <button onClick={() => setVmToDelete(vm)} className="flex items-center gap-1.5 px-4 py-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-red-950 rounded-lg text-xs font-semibold transition-all border border-red-500/20">
                         <Trash2 className="w-3.5 h-3.5" /> Delete
                       </button>
                     )}
                  </div>
                )}
              </div>
            ))}

            {vms.length === 0 && (
              <div className="col-span-2 py-12 flex flex-col items-center justify-center border border-dashed border-white/10 rounded-xl bg-black/20">
                <Server className="w-10 h-10 text-zinc-600 mb-4" />
                <p className="text-zinc-400 font-medium tracking-tight">No instances provisioned</p>
                <p className="text-zinc-600 text-sm mt-1">Deploy a new virtual machine to get started.</p>
              </div>
            )}
          </div>
        </div>

        {/* Active Guest Sessions */}
        <div className="mt-8 mb-12">
          <div className="flex items-center justify-between mb-4">
             <h2 className="text-lg font-medium tracking-tight text-zinc-100 flex items-center gap-2">
                <Globe className="w-5 h-5 text-blue-400" />
                Active Connections ({activeSessions.length})
             </h2>
          </div>
          
          <div className="bg-[#18181b] border border-white/5 rounded-xl overflow-hidden shadow-sm">
             {activeSessions.length === 0 ? (
                <div className="py-10 text-center text-zinc-500 text-sm">
                   No active connections observed right now.
                </div>
             ) : (
                <table className="w-full text-left text-sm text-zinc-400">
                  <thead className="bg-[#1f1f23] text-xs font-medium text-zinc-300 uppercase tracking-widest">
                    <tr>
                      <th className="px-6 py-4">Guest IP</th>
                      <th className="px-6 py-4">Target VM</th>
                      <th className="px-6 py-4">Session Info</th>
                      <th className="px-6 py-4">Last Active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {activeSessions.map((session, idx) => {
                      const tgtVm = vms.find(v => v.id === session.vmId);
                      return (
                         <tr key={idx} className="hover:bg-white/5 transition-colors">
                           <td className="px-6 py-4 font-mono text-zinc-300">{session.ip}</td>
                           <td className="px-6 py-4">
                             {tgtVm ? (
                               <div className="flex items-center gap-2">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                  <span className="font-medium text-zinc-200">{tgtVm.name}</span>
                               </div>
                             ) : (
                               <span className="text-zinc-500 italic">Unknown ({session.vmId})</span>
                             )}
                           </td>
                           <td className="px-6 py-4">
                             <div className="flex flex-col gap-1">
                               <span className="text-xs">{session.isGuest ? 'Guest Access' : 'Admin'}</span>
                               <span className="text-[10px] text-zinc-500 truncate max-w-[200px]" title={session.userAgent}>{session.userAgent}</span>
                             </div>
                           </td>
                           <td className="px-6 py-4 text-xs font-mono">
                             {Math.floor((Date.now() - session.lastActive) / 1000)}s ago
                           </td>
                         </tr>
                      );
                    })}
                  </tbody>
                </table>
             )}
          </div>
        </div>

        {/* Delete Confirmation Modal */}
        {vmToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-[#18181b] border border-red-500/20 p-6 rounded-xl w-full max-w-sm shadow-2xl">
              <div className="flex items-center gap-3 mb-2">
                <Trash2 className="w-5 h-5 text-red-500" />
                <h2 className="text-xl font-medium text-white tracking-tight">Decommission Instance</h2>
              </div>
              <p className="text-sm text-zinc-400 mb-6 mt-2">Are you sure you want to delete <span className="text-white font-mono bg-white/5 px-1 py-0.5 rounded">{vmToDelete.name}</span>? This action cannot be undone and all data will be permanently lost.</p>
              <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
                <button onClick={() => setVmToDelete(null)} className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors">
                  Cancel
                </button>
                <button onClick={() => {
                  handleDelete(vmToDelete.id);
                  setVmToDelete(null);
                }} className="px-4 py-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white text-sm font-medium rounded-lg transition-colors border border-red-500/20 hover:border-red-500">
                  Delete Instance
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Serial Console Modal */}
        {consoleVm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c0c0e] border border-white/20 p-1 rounded-xl w-full max-w-4xl shadow-2xl flex flex-col h-[70vh]">
              <div className="flex items-center justify-between p-3 border-b border-white/10 bg-[#18181b] rounded-t-lg">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-zinc-400" />
                  <h2 className="text-sm font-medium text-white tracking-tight">Serial Console: {consoleVm.name}</h2>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={handleRefreshConsole} className="flex items-center gap-1.5 px-3 py-1 bg-white/5 hover:bg-white/10 text-xs text-zinc-300 font-medium rounded-md transition-colors border border-white/5 hover:border-white/10">
                    <RefreshCw className="w-3 h-3" />
                    Refresh Logs
                  </button>
                  <button onClick={() => setConsoleVm(null)} className="p-1 rounded text-zinc-500 hover:text-white hover:bg-white/10 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 font-mono text-xs text-emerald-400 whitespace-pre-wrap selection:bg-emerald-400/30">
                {consoleLogs.join('\n')}
              </div>
            </div>
          </div>
        )}

        {/* SSH Web Terminal Modal */}
        {sshVm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c0c0e] border border-indigo-500/30 p-1 rounded-xl w-full max-w-4xl shadow-2xl flex flex-col h-[70vh]">
              <div className="flex items-center justify-between p-3 border-b border-white/10 bg-[#18181b] rounded-t-lg">
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-indigo-400" />
                  <h2 className="text-sm font-medium text-white tracking-tight">SSH Access: root@{sshVm.name}</h2>
                </div>
                <div className="flex items-center gap-3">
                  <button onClick={() => setTerminalHistory([])} className="flex items-center gap-1.5 px-3 py-1 bg-white/5 hover:bg-white/10 text-xs text-zinc-300 font-medium rounded-md transition-colors border border-white/5 hover:border-white/10">
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                  <button onClick={() => setSshVm(null)} className="p-1 rounded text-zinc-500 hover:text-white hover:bg-white/10 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 font-mono text-sm text-zinc-300 whitespace-pre-wrap selection:bg-indigo-500/30 bg-[#0a0a0c]" onClick={() => document.getElementById('terminal-input')?.focus()}>
                {terminalHistory.map((line, i) => (
                  <div key={i} className={cn("leading-relaxed", line.type === 'input' ? 'text-white' : 'text-zinc-400')}>
                    {line.text}
                  </div>
                ))}
                <div className="flex items-center mt-1">
                  <span className="text-emerald-400 mr-2">root@{sshVm.name}:~#</span>
                  <input
                    id="terminal-input"
                    type="text"
                    value={terminalInput}
                    onChange={e => setTerminalInput(e.target.value)}
                    onKeyDown={handleTerminalCommand}
                    className="flex-1 bg-transparent outline-none text-white font-mono caret-white"
                    autoFocus
                    autoComplete="off"
                    spellCheck="false"
                  />
                </div>
                <div ref={terminalEndRef} />
              </div>
            </div>
          </div>
        )}

        {/* Desktop OS Simulation for Admin */}
        {desktopVm && renderDesktopOs()}

        {/* Shutdown Confirm Modal */}
        {showShutdownConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c0c0e] border border-red-500/30 p-6 rounded-xl w-full max-w-sm shadow-2xl relative">
              <div className="absolute top-4 right-4 text-zinc-500 hover:text-white cursor-pointer" onClick={() => setShowShutdownConfirm(false)}>
                <X className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-medium text-white mb-2 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-500" />
                Host Shutdown
              </h2>
              <p className="text-zinc-400 text-sm mb-4">
                Are you sure you want to shut down the host system? All running virtual machines will be stopped forcefully.
              </p>
              <div className="mb-6">
                <label className="block text-xs font-medium text-zinc-400 mb-1">Authorization Password</label>
                <input 
                  type="password" 
                  value={shutdownPassword}
                  onChange={(e) => setShutdownPassword(e.target.value)}
                  placeholder="Enter administrator password..."
                  required
                  className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-colors"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button onClick={() => setShowShutdownConfirm(false)} className="px-4 py-2 text-sm text-zinc-400 hover:text-white transition-colors">
                  Cancel
                </button>
                <button onClick={handleHostShutdown} className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                  Shutdown Host
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VM Details Modal */}
        {snapshotVm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-[#0c0c0e] border border-white/10 p-6 rounded-xl w-full max-w-2xl shadow-2xl relative flex flex-col max-h-[80vh]">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-lg font-medium text-white flex items-center gap-2">
                    <Server className="w-5 h-5 text-indigo-400" />
                    Instance: {snapshotVm.name}
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">Manage system state and view recent activity.</p>
                </div>
                <button onClick={() => setSnapshotVm(null)} className="p-1 rounded text-zinc-500 hover:text-white hover:bg-white/10 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-6 border-b border-white/10 mb-4 px-2">
                <button 
                  onClick={() => setDetailsTab('snapshots')}
                  className={cn("pb-3 text-sm font-medium transition-colors border-b-2", detailsTab === 'snapshots' ? "border-indigo-400 text-indigo-400" : "border-transparent text-zinc-400 hover:text-white")}
                >
                  <span className="flex items-center gap-2">
                    <History className="w-4 h-4" /> Snapshots
                  </span>
                </button>
                <button 
                  onClick={() => setDetailsTab('activity')}
                  className={cn("pb-3 text-sm font-medium transition-colors border-b-2", detailsTab === 'activity' ? "border-indigo-400 text-indigo-400" : "border-transparent text-zinc-400 hover:text-white")}
                >
                  <span className="flex items-center gap-2">
                    <Activity className="w-4 h-4" /> Activity Log
                  </span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pr-2">
                {detailsTab === 'snapshots' ? (
                  <>
                    {(!snapshotVm.snapshots || snapshotVm.snapshots.length === 0) ? (
                      <div className="text-center py-10 bg-[#18181b] rounded-lg border border-white/5 border-dashed">
                        <Camera className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
                        <h3 className="text-sm font-medium text-zinc-300">No snapshots</h3>
                        <p className="text-xs text-zinc-500 mt-1">Take a snapshot from the VM actions menu.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {snapshotVm.snapshots.map(snap => (
                          <div key={snap.id} className="bg-[#18181b] border border-white/5 p-4 rounded-lg flex items-center justify-between group hover:border-white/10 transition-colors">
                            <div>
                              <div className="text-sm font-medium text-zinc-200">{snap.name}</div>
                              <div className="text-xs text-zinc-500 mt-1 font-mono">{new Date(snap.timestamp).toLocaleString()}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-indigo-400/50 uppercase tracking-wider font-medium px-2 mr-2">RAM & Disk</span>
                              <button onClick={() => handleDeleteSnapshot(snapshotVm.id, snap.id)} className="p-2 text-zinc-500 hover:text-red-400 bg-white/5 hover:bg-red-500/10 rounded-md transition-colors" title="Delete Snapshot">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {(!snapshotVm.events || snapshotVm.events.length === 0) ? (
                      <div className="text-center py-10 bg-[#18181b] rounded-lg border border-white/5 border-dashed">
                        <Activity className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
                        <h3 className="text-sm font-medium text-zinc-300">No activity yet</h3>
                        <p className="text-xs text-zinc-500 mt-1">Events will appear here as the instance is managed.</p>
                      </div>
                    ) : (
                      <div className="space-y-3 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-white/5 before:to-transparent">
                        {snapshotVm.events.map((event, i) => (
                          <div key={i} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                            <div className="flex items-center justify-center w-10 h-10 rounded-full border border-white/10 bg-[#18181b] group-hover:border-indigo-500/50 text-indigo-400 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10 transition-colors">
                              <div className="w-2 h-2 rounded-full bg-indigo-400 group-hover:bg-indigo-300 transition-colors" />
                            </div>
                            <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-[#18181b] border border-white/5 p-4 rounded-lg hover:border-white/10 transition-colors">
                              <div className="flex flex-col gap-1">
                                <div className="text-sm font-medium text-zinc-200">{event.message}</div>
                                <time className="font-mono text-xs text-zinc-500">{new Date(event.timestamp).toLocaleString()}</time>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

