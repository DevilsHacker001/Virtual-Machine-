export interface Snapshot {
  id: string;
  name: string;
  timestamp: number;
}

export interface VmEvent {
  timestamp: number;
  message: string;
}

export interface VM {
  id: string;
  name: string;
  state: "Running" | "Shut Off" | "Paused" | "Starting" | "Stopping";
  cpu: number;
  ram: number;
  disk: number;
  os?: "ubuntu" | "windows";
  autostart?: boolean;
  securityLevel?: "standard" | "fortress";
  uptime?: number;
  snapshots?: Snapshot[];
  events?: VmEvent[];
  cpuUsage?: number;
  ramUsage?: number;
  publicIp?: string;
  adminScript?: string;
}

export interface SystemStats {
  cpu_usage: number;
  memory_usage: number;
  disk_free_gb: number;
  disk_used_gb: number;
  os: string;
  arch: string;
  history: Array<{ time: number; cpu: number; ram: number }>;
}

export interface ActiveSession {
  sessionId: string;
  vmId: string;
  isGuest: boolean;
  ip: string;
  userAgent: string;
  lastActive: number;
}
