import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ProcessMemorySample } from './memoryPressure.js';

type ProcessMemory = ProcessMemorySample['processes'][number];
type Scope = NonNullable<ProcessMemorySample['webviewScope']>;
interface ProcessRow extends ProcessMemory {
  parentPid: number;
}
const exec = promisify(execFile);

/** Descendant matching uses the native host PID, never a global renderer name alone. */
export function selectWebviewProcesses(rows: ProcessRow[], hostPid: number): ProcessMemory[] {
  const children = new Map<number, ProcessRow[]>();
  for (const row of rows) {
    const siblings = children.get(row.parentPid) ?? [];
    siblings.push(row);
    children.set(row.parentPid, siblings);
  }
  const seen = new Set([hostPid]);
  const queue = [hostPid];
  const result: ProcessMemory[] = [];
  for (let i = 0; i < queue.length; i += 1) {
    for (const row of children.get(queue[i]) ?? []) {
      if (seen.has(row.pid)) continue;
      seen.add(row.pid);
      queue.push(row.pid);
      if (row.type.startsWith('webview-')) {
        const { pid, type, privateKiB, workingSetKiB } = row;
        result.push({ pid, type, privateKiB, workingSetKiB });
      }
    }
  }
  return result.sort((a, b) => a.pid - b.pid);
}

export function parseLinuxProcessTable(text: string): ProcessRow[] {
  return text.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/);
    if (!match) return [];
    const name = path.basename(match[4]);
    const type = /^WebKitWebProc/i.test(name) ? 'webview-renderer'
      : /^WebKit(?:NetworkPr|GPUProc)/i.test(name) ? 'webview-auxiliary' : 'other';
    return [{ pid: Number(match[1]), parentPid: Number(match[2]), workingSetKiB: Number(match[3]), privateKiB: null, type }];
  });
}

export function parseWindowsProcessTable(text: string): ProcessRow[] {
  const value: unknown = JSON.parse(text);
  const rows: unknown[] = Array.isArray(value) ? value : value ? [value] : [];
  return rows.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    if (row.ProcessId == null || row.ParentProcessId == null || row.WorkingSetSize == null) return [];
    const pid = Number(row.ProcessId), parentPid = Number(row.ParentProcessId);
    const rss = Number(row.WorkingSetSize);
    const privateBytes = row.PrivatePageCount == null ? null : Number(row.PrivatePageCount);
    if (!Number.isSafeInteger(pid) || pid <= 0 || !Number.isSafeInteger(parentPid) || parentPid < 0 || !Number.isFinite(rss) || rss < 0) return [];
    const type = row.Kind === 'renderer' ? 'webview-renderer' : row.Kind === 'webview2' ? 'webview-auxiliary' : 'other';
    return [{ pid, parentPid, type, workingSetKiB: Math.round(rss / 1024),
      privateKiB: privateBytes !== null && Number.isFinite(privateBytes) && privateBytes >= 0 ? Math.round(privateBytes / 1024) : null }];
  });
}

export function parseLinuxPrivateKiB(text: string): number | null {
  const clean = text.match(/^Private_Clean:\s+(\d+)\s+kB$/m);
  const dirty = text.match(/^Private_Dirty:\s+(\d+)\s+kB$/m);
  return clean && dirty ? Number(clean[1]) + Number(dirty[1]) : null;
}

export async function sampleWebviewProcesses(hostPid: number, platform = process.platform): Promise<{ scope: Scope; processes: ProcessMemory[] }> {
  if (platform !== 'win32' && platform !== 'linux') return { scope: 'unsupported', processes: [] };
  if (!Number.isSafeInteger(hostPid) || hostPid <= 0) return { scope: 'unavailable', processes: [] };
  const options = { timeout: 10_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true };
  let rows: ProcessRow[];
  if (platform === 'win32') {
    // The command line is used only for classification inside PowerShell. It is
    // never returned or logged (URLs or arguments could contain credentials).
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const command = "$ErrorActionPreference='Stop'; $rows = @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,WorkingSetSize,PrivatePageCount,@{Name='Kind';Expression={if($_.Name -ieq 'msedgewebview2.exe'){if($_.CommandLine -match '--type=renderer(?:\\s|$)'){'renderer'}else{'webview2'}}else{'other'}}}); ConvertTo-Json -InputObject $rows -Compress";
    const { stdout } = await exec(powershell, ['-NoProfile', '-NonInteractive', '-Command', command], options);
    rows = parseWindowsProcessTable(stdout);
  } else {
    const { stdout } = await exec('ps', ['-eo', 'pid=,ppid=,rss=,comm='], options);
    rows = parseLinuxProcessTable(stdout);
  }
  if (!rows.some(row => row.pid === hostPid)) return { scope: 'unavailable', processes: [] };
  const processes = selectWebviewProcesses(rows, hostPid);
  if (platform === 'linux') {
    await Promise.all(processes.map(async row => {
      try {
        row.privateKiB = parseLinuxPrivateKiB(await fs.readFile('/proc/' + row.pid + '/smaps_rollup', 'utf8'));
      } catch {
        // A process may have exited or access to its private counters may be denied.
      }
    }));
  }
  return { scope: 'host-descendants', processes };
}

// WKWebView's native PID list is supplied by the authenticated host, not by the
// browser or a name-based global scan. The process table only supplies counters.
export function normalizeRendererPids(value: unknown): number[] {
  if (!Array.isArray(value) || value.length > 256 || value.some(pid => !Number.isSafeInteger(pid) || pid <= 1)) {
    throw new Error('invalid_renderer_pids');
  }
  return [...new Set(value as number[])];
}

export function parseMacosRendererMemory(text: string, pids: number[]): ProcessMemory[] {
  const wanted = new Set(pids);
  const seen = new Set<number>();
  return text.split(/\r?\n/).flatMap(line => {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/);
    if (!match) return [];
    const pid = Number(match[1]), rss = Number(match[2]);
    // A renderer can exit between the native PID query and ps. Check its
    // process identity as well, to avoid counting an unrelated reused PID.
    if (!wanted.has(pid) || seen.has(pid) || !/WebKit\.WebContent|WebKitWebProcess|\/WebContent$/i.test(match[3])) return [];
    seen.add(pid);
    return [{ pid, type: 'webview-renderer', workingSetKiB: rss, privateKiB: null }];
  }).sort((a, b) => a.pid - b.pid);
}

export async function sampleMacosRendererMemory(pids: number[] | null): Promise<{ scope: Scope; processes: ProcessMemory[] }> {
  if (pids === null) return { scope: 'unsupported', processes: [] };
  if (!pids.length) return { scope: 'native-webview-pids', processes: [] };
  const { stdout } = await exec('/bin/ps', ['-axo', 'pid=,rss=,comm='], { timeout: 10_000, maxBuffer: 8 * 1024 * 1024 });
  return { scope: 'native-webview-pids', processes: parseMacosRendererMemory(stdout, pids) };
}
