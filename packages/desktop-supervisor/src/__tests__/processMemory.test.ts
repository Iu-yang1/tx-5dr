import { describe, expect, it } from 'vitest';
import { parseLinuxProcessTable, parseWindowsProcessTable, selectWebviewProcesses, parseLinuxPrivateKiB, sampleWebviewProcesses, parseMacosRendererMemory, normalizeRendererPids } from '../processMemory.js';

describe('desktop WebView process attribution', () => {
  it('follows descendants and excludes renderers owned by other applications', () => {
    const rows = parseLinuxProcessTable('10 1 1024 tx5dr\n11 10 2048 wrapper\n12 11 4096 WebKitWebProces\n13 1 8192 WebKitWebProcess\n14 10 512 WebKitNetworkPr\n');
    expect(selectWebviewProcesses(rows, 10)).toEqual([
      { pid: 12, type: 'webview-renderer', privateKiB: null, workingSetKiB: 4096 },
      { pid: 14, type: 'webview-auxiliary', privateKiB: null, workingSetKiB: 512 },
    ]);
  });
  it('converts Windows byte counters to KiB and preserves unknown private memory', () => {
    const rows = parseWindowsProcessTable(JSON.stringify([
      { ProcessId: 1, ParentProcessId: 0, WorkingSetSize: 2048, PrivatePageCount: 1024, Kind: 'other' },
      { ProcessId: 2, ParentProcessId: 1, WorkingSetSize: '4096', PrivatePageCount: '2048', Kind: 'renderer' },
      { ProcessId: 3, ParentProcessId: 2, WorkingSetSize: 1024, PrivatePageCount: null, Kind: 'webview2' },
      { ProcessId: 4, ParentProcessId: 99, WorkingSetSize: 8192, Kind: 'renderer' },
    ]));
    expect(selectWebviewProcesses(rows, 1)).toEqual([
      { pid: 2, type: 'webview-renderer', workingSetKiB: 4, privateKiB: 2 },
      { pid: 3, type: 'webview-auxiliary', workingSetKiB: 1, privateKiB: null },
    ]);
  });
  it('reports Linux private pages and unsupported attribution honestly', async () => {
    expect(parseLinuxPrivateKiB('Private_Clean:        10 kB\nPrivate_Dirty:        20 kB\n')).toBe(30);
    expect(parseLinuxPrivateKiB('Rss: 10 kB\n')).toBeNull();
    expect(await sampleWebviewProcesses(123, 'darwin')).toEqual({ scope: 'unsupported', processes: [] });
    expect(await sampleWebviewProcesses(NaN, 'linux')).toEqual({ scope: 'unavailable', processes: [] });
  });
});

it('attributes macOS XPC RSS only to native WebView PIDs and deduplicates shared processes', () => {
  const pids = normalizeRendererPids([12, 12, 15, 16]);
  expect(pids).toEqual([12, 15, 16]);
  const text = '12 4096 /System/Library/.../com.apple.WebKit.WebContent\n13 8192 com.apple.WebKit.WebContent\n15 512 unrelated\n16 3072 /System/Library/.../WebContent\n12 4096 com.apple.WebKit.WebContent\n';
  expect(parseMacosRendererMemory(text, pids)).toEqual([
    { pid: 12, type: 'webview-renderer', workingSetKiB: 4096, privateKiB: null },
    { pid: 16, type: 'webview-renderer', workingSetKiB: 3072, privateKiB: null },
  ]);
  expect(() => normalizeRendererPids(['12'])).toThrow('invalid_renderer_pids');
  expect(() => normalizeRendererPids([0])).toThrow('invalid_renderer_pids');
});
