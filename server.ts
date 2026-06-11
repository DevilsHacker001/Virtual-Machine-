import express from "express";
import path from "path";
import os from "os";
import { createServer as createViteServer } from "vite";
import fs from "fs";

interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
}

interface VmEvent {
  timestamp: number;
  message: string;
}

// Mock Data structure for VMs
interface VM {
  id: string;
  name: string;
  state: "Running" | "Shut Off" | "Paused" | "Starting" | "Stopping";
  cpu: number;
  ram: number;
  disk: number;
  os?: "ubuntu" | "windows";
  autostart?: boolean;
  securityLevel?: "standard" | "fortress";
  uptime?: number; // timestamp started
  snapshots?: Snapshot[];
  events?: VmEvent[];
  cpuUsage?: number;
  ramUsage?: number;
  publicIp?: string;
  adminScript?: string;
}

interface ActiveSession {
  sessionId: string;
  vmId: string;
  isGuest: boolean;
  ip: string;
  userAgent: string;
  lastActive: number;
}

const activeSessions: ActiveSession[] = [];

const DATA_FILE = path.join(process.cwd(), 'vms.json');

// Initial state
let vms: VM[] = [];
const saveState = () => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(vms, null, 2), 'utf-8');
};

const logVmEvent = (vm: VM, message: string) => {
  if (!vm.events) vm.events = [];
  vm.events.unshift({ timestamp: Date.now(), message });
  if (vm.events.length > 50) vm.events.pop();
};

if (fs.existsSync(DATA_FILE)) {
  try {
    vms = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (e) {
    console.error("Error reading vms.json", e);
  }
} 

if (vms.length === 0) {
  vms = [
    { id: "vm-1", name: "ubuntu-web-server", state: "Running", cpu: 4, ram: 8192, disk: 100, autostart: true, uptime: Date.now() - 1000 * 60 * 60 * 24, publicIp: "104.21.34." + Math.floor(Math.random()*255) },
    { id: "vm-2", name: "db-replica-01", state: "Shut Off", cpu: 8, ram: 16384, disk: 500, autostart: false, publicIp: "104.21.35." + Math.floor(Math.random()*255) },
    { id: "vm-3", name: "jumpbox", state: "Running", cpu: 1, ram: 1024, disk: 20, autostart: true, uptime: Date.now() - 1000 * 60 * 60 * 2, publicIp: "104.21.36." + Math.floor(Math.random()*255) },
    { id: "vm-4", name: "k8s-worker-1", state: "Running", cpu: 8, ram: 16384, disk: 200, autostart: false, uptime: Date.now() - 1000 * 60 * 60 * 48, publicIp: "104.21.37." + Math.floor(Math.random()*255) },
  ];
  saveState();
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // System status endpoint
  app.get("/api/system", (req, res) => {
    const totalMemBytes = os.totalmem();
    const freeMemBytes = os.freemem();
    const usedMemBytes = totalMemBytes - freeMemBytes;
    const memPercent = (usedMemBytes / totalMemBytes) * 100;
    
    // Fake disk metric 
    const diskTotal = 1000 * 1024 * 1024 * 1024; // 1TB
    const diskUsed = 345 * 1024 * 1024 * 1024; 
    
    // CPU load using loadavg (naive % approx for illustration)
    const cpus = os.cpus().length;
    const loadavg = os.loadavg()[0]; // 1 min load avg
    const cpuPercent = Math.min((loadavg / cpus) * 100, 100);

    // Provide some historical mock data so we can chart it out of the box
    const history = Array.from({length: 20}).map((_, i) => ({
        time: Date.now() - (20 - i) * 5000,
        cpu: Math.max(0, Math.min(100, cpuPercent + (Math.random() * 20 - 10))),
        ram: Math.max(0, Math.min(100, memPercent + (Math.random() * 5 - 2.5)))
    }));

    res.json({
      cpu_usage: cpuPercent,
      memory_usage: memPercent,
      disk_free_gb: (diskTotal - diskUsed) / (1024 ** 3),
      disk_used_gb: diskUsed / (1024 ** 3),
      os: os.type(),
      arch: os.arch(),
      history
    });
  });

  // VM Management endpoints
  app.get("/api/vms", (req, res) => {
    // Simulate dynamic resource usage for running VMs
    vms.forEach(vm => {
      if (vm.state === 'Running') {
        // Occasionally spike over 90
        const isSpiking = Math.random() < 0.1; 
        vm.cpuUsage = isSpiking ? 92 + Math.random() * 8 : 10 + Math.random() * 40;
        vm.ramUsage = (Math.random() < 0.1) ? 92 + Math.random() * 8 : 30 + Math.random() * 40;
      } else {
        vm.cpuUsage = 0;
        vm.ramUsage = 0;
      }
    });
    res.json(vms);
  });

  app.post("/api/vms/:id/start", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) {
      return res.status(404).json({ error: "VM not found" });
    }
    if (vm.state === "Running") {
      return res.json({ message: "Already running" });
    }
    vm.state = "Starting";
    logVmEvent(vm, "Received start command");
    saveState();
    // Simulate boot up
    setTimeout(() => {
        const target = vms.find((v) => v.id === req.params.id);
        if (target) {
            target.state = "Running";
            target.uptime = Date.now();
            target.publicIp = target.publicIp || "104.21." + Math.floor(Math.random()*255) + "." + Math.floor(Math.random()*255);
            logVmEvent(target, "System started successfully");
            saveState();
        }
    }, 2000);
    res.json({ message: `Sent start command to ${vm.name}` });
  });

  app.post("/api/vms/:id/save", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) {
      return res.status(404).json({ error: "VM not found" });
    }
    if (!vm.snapshots) vm.snapshots = [];
    const newSnapshot = {
      id: "snap-" + Math.random().toString(36).substr(2, 9),
      name: "Snapshot " + new Date().toLocaleString(),
      timestamp: Date.now()
    };
    vm.snapshots.unshift(newSnapshot);
    logVmEvent(vm, `Snapshot created: ${newSnapshot.name}`);
    saveState();
    // Mock save logic
    res.json({ message: `Snapshot created for ${vm.name}`, snapshot: newSnapshot });
  });

  app.delete("/api/vms/:id/snapshots/:snapshotId", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    if (vm.snapshots) {
        const snap = vm.snapshots.find(s => s.id === req.params.snapshotId);
        if (snap) {
            logVmEvent(vm, `Snapshot deleted: ${snap.name}`);
        }
        vm.snapshots = vm.snapshots.filter(s => s.id !== req.params.snapshotId);
        saveState();
    }
    res.json({ message: "Snapshot deleted successfully" });
  });

  app.post("/api/vms/:id/pause", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    if (vm.state !== "Running") return res.json({ message: "Can only pause a running VM" });
    vm.state = "Paused";
    logVmEvent(vm, "System paused");
    saveState();
    res.json({ message: `Paused ${vm.name}` });
  });

  app.post("/api/vms/:id/resume", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    if (vm.state !== "Paused") return res.json({ message: "Can only resume a paused VM" });
    vm.state = "Running";
    logVmEvent(vm, "System resumed from paused state");
    saveState();
    res.json({ message: `Resumed ${vm.name}` });
  });

  app.post("/api/vms/:id/reboot", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    if (vm.state !== "Running") return res.json({ message: "Can only reboot a running VM" });
    vm.state = "Stopping";
    logVmEvent(vm, "Initiated system reboot");
    saveState();
    setTimeout(() => {
        const target = vms.find((v) => v.id === req.params.id);
        if (target) {
            target.state = "Starting";
            saveState();
            setTimeout(() => {
                const target2 = vms.find((v) => v.id === req.params.id);
                if (target2) {
                    target2.state = "Running";
                    target2.uptime = Date.now();
                    logVmEvent(target2, "System reboot completed");
                    saveState();
                }
            }, 2000);
        }
    }, 2000);
    res.json({ message: `Rebooting ${vm.name}` });
  });

  app.post("/api/vms/:id/clone", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    const newVm: VM = {
      ...vm,
      id: "vm-" + Math.random().toString(36).substr(2, 9),
      name: vm.name + "-clone",
      state: "Shut Off",
      uptime: undefined,
      publicIp: "104.21." + Math.floor(Math.random()*255) + "." + Math.floor(Math.random()*255),
      events: [{ timestamp: Date.now(), message: "VM cloned successfully" }]
    };
    vms.push(newVm);
    logVmEvent(vm, `System cloned to ${newVm.name}`);
    saveState();
    res.json({ message: `Cloned ${vm.name}` });
  });

  app.post("/api/vms/:id/execute", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    const { script } = req.body;
    if (!script) return res.status(400).json({ error: "No script provided" });

    let output: string[] = [];
    const lines = script.split('\n');
    for (const line of lines) {
      const cmd = line.trim();
      if (!cmd || cmd.startsWith('#')) continue;
      if (cmd.startsWith('echo ')) { output.push(cmd.substring(5).replace(/["']/g, '')); }
      else if (cmd.startsWith('apt ') || cmd.startsWith('apt-get ')) { 
        output.push(`Reading package lists... Done\nBuilding dependency tree... Done\nInstalling dependencies... Done.`); 
      }
      else if (cmd === 'reboot' || cmd === 'shutdown') { output.push(`System is going down for ${cmd} NOW!`); }
      else if (cmd.startsWith('process')) { 
        output.push(`[System Process Engine]\nProcessing keywords: ${cmd.substring(8)}\nStatus: SUCCEEDED\nHash: ${Math.random().toString(36).substring(2, 10)}`); 
      }
      else { output.push(`bash: ${cmd.split(' ')[0]}: command not found`); }
    }
    
    // Save script content automatically
    vm.adminScript = script;
    saveState();

    res.json({ output: output.join('\n') });
  });

  app.post("/api/vms/:id/script", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) return res.status(404).json({ error: "VM not found" });
    const { script } = req.body;
    vm.adminScript = script;
    saveState();
    res.json({ message: "Script saved successfully" });
  });

  app.post("/api/vms/:id/stop", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) {
      return res.status(404).json({ error: "VM not found" });
    }
    if (vm.state === "Shut Off") {
      return res.json({ message: "Already stopped" });
    }
    vm.state = "Stopping";
    logVmEvent(vm, "Received stop command");
    saveState();
    
    // Simulate shutdown
    setTimeout(() => {
        const target = vms.find((v) => v.id === req.params.id);
        if (target) {
            target.state = "Shut Off";
            target.uptime = undefined;
            logVmEvent(target, "System successfully shut down");
            saveState();
        }
    }, 2000);
    
    res.json({ message: `Sent stop command to ${vm.name}` });
  });

  app.get("/api/vms/:id/console", (req, res) => {
    const vm = vms.find((v) => v.id === req.params.id);
    if (!vm) {
      return res.status(404).json({ error: "VM not found" });
    }

    const bootMessages = [
      "Linux version 5.15.0-x64 (buildd@lcy02-amd64-077) (gcc (Ubuntu 11.4.0-1ubuntu1~22.04) 11.4.0)",
      "Command line: BOOT_IMAGE=/boot/vmlinuz-5.15.0-x64 root=UUID=... ro quiet splash",
      "x86/fpu: Supporting XSAVE feature 0x001: 'x87 floating point registers'",
      "x86/fpu: Supporting XSAVE feature 0x002: 'SSE registers'",
      "signal: max sigframe size: 3376",
      "BIOS-provided physical RAM map:",
      "ACPI: Early table checksum verification disabled",
      "NX (Execute Disable) protection: active",
      "SMBIOS 2.8 present.",
      "DMI: QEMU Standard PC (i440FX + PIIX, 1996), BIOS 1.14.0-2 04/01/2014",
      "tsc: Fast TSC calibration using PIT",
      "tsc: Detected 2593.998 MHz processor",
      "Calibrating delay loop (skipped), value calculated using timer frequency.. 5187.99 BogoMIPS (lpj=10375996)",
      "pid_max: default: 32768 minimum: 301",
      "Mount-cache hash table entries: 16384 (order: 5, 131072 bytes, linear)",
      "Mountpoint-cache hash table entries: 16384 (order: 5, 131072 bytes, linear)",
      "CPU: Physical Processor ID: 0",
      "CPU: Processor Core ID: 0",
      "smpboot: Allowing 64 CPUs, 0 hotplug CPUs",
      "PM: RTC time: 10:24:00, date: 2023-10-27",
      "systemd[1]: Detected architecture x86-64.",
      `systemd[1]: Set hostname to <${vm.name}>.`,
      "systemd[1]: Reached target User and Group Name Lookups.",
      "systemd[1]: Created slice system-getty.slice.",
      "systemd[1]: Reached target Login Prompts.",
      "systemd[1]: Started Dispatch Password Requests to Console Directory Watch.",
      "systemd[1]: Reached target Local Encrypted Volumes.",
      "systemd[1]: Reached target Paths.",
      "systemd[1]: Started Forward Password Requests to Wall Directory Watch.",
      "systemd[1]: Reached target Slices.",
      "systemd[1]: Reached target Swap.",
      "systemd[1]: Reached target Timers.",
      "systemd[1]: Listening on udev Control Socket.",
      "systemd[1]: Listening on udev Kernel Socket.",
      "systemd[1]: Reached target Sockets.",
      "systemd[1]: Reached target Basic System.",
      "systemd[1]: Started kernel oops audit.",
      "systemd[1]: Started Update UTMP about System Boot/Shutdown.",
      "systemd[1]: Reached target Multi-User System.",
      "systemd[1]: Reached target Graphical Interface.",
      "systemd[1]: Startup finished in 1.234s (kernel) + 2.345s (userspace).",
      "Welcome to Ubuntu 22.04.3 LTS!",
      "",
      `${vm.name} login:`
    ];

    res.json({ logs: bootMessages });
  });

  app.post("/api/vms", (req, res) => {
    const { name, cpu, ram, disk, autostart, os, securityLevel } = req.body;
    if (!name || !cpu || !ram || !disk) {
      return res.status(400).json({ error: "Missing required VM properties" });
    }
    const newVm: VM = {
      id: "vm-" + Math.random().toString(36).substr(2, 9),
      name,
      cpu,
      ram,
      disk,
      os: os || "ubuntu",
      autostart: !!autostart,
      securityLevel: securityLevel || "standard",
      state: "Shut Off",
      publicIp: "104.21." + Math.floor(Math.random()*255) + "." + Math.floor(Math.random()*255),
      events: [{ timestamp: Date.now(), message: "VM provisioned successfully" }]
    };
    vms.push(newVm);
    saveState();
    res.json({ message: "VM created successfully", vm: newVm });
  });

  app.delete("/api/vms/:id", (req, res) => {
      vms = vms.filter(v => v.id !== req.params.id);
      saveState();
      res.json({ message: "VM deleted" });
  });

  app.post("/api/host/shutdown", (req, res) => {
    const { confirm } = req.query;
    if (confirm !== "true") {
      return res.status(400).json({ error: "Confirmation required" });
    }
    res.json({ message: "Host shutdown initiated. Connection lost." });
    // Not actually shutting down the container
  });

  app.post("/api/sessions/heartbeat", (req, res) => {
    const { sessionId, vmId, isGuest } = req.body;
    if (!sessionId || !vmId) {
      return res.status(400).json({ error: "Missing required properties" });
    }
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const userAgent = req.headers['user-agent'] || 'unknown';

    let session = activeSessions.find(s => s.sessionId === sessionId);
    if (session) {
        session.lastActive = Date.now();
        session.vmId = vmId;
        session.isGuest = !!isGuest;
    } else {
        activeSessions.push({
            sessionId,
            vmId,
            isGuest: !!isGuest,
            ip: ip.toString().split(',')[0].trim(), // To handle multiple IPs in x-forwarded-for
            userAgent: userAgent.toString(),
            lastActive: Date.now()
        });
    }

    // Clean up old sessions (> 30s)
    const now = Date.now();
    for (let i = activeSessions.length - 1; i >= 0; i--) {
        if (now - activeSessions[i].lastActive > 30000) {
            activeSessions.splice(i, 1);
        }
    }

    res.json({ success: true, activeCount: activeSessions.length });
  });

  app.get("/api/sessions", (req, res) => {
    // Clean up old sessions (> 30s)
    const now = Date.now();
    for (let i = activeSessions.length - 1; i >= 0; i--) {
        if (now - activeSessions[i].lastActive > 30000) {
            activeSessions.splice(i, 1);
        }
    }
    res.json(activeSessions);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
