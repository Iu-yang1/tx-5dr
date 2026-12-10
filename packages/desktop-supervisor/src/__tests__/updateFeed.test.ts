import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DesktopUpdateFeed } from '../updateFeed.js';
import { BUILD_INFO } from '../generated/buildInfo.js';

const servers: http.Server[] = [];
const dirs: string[] = [];

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  while (servers.length > 0) {
    const srv = servers.pop()!;
    await new Promise<void>(resolve => srv.close(() => resolve()));
  }
  while (dirs.length > 0) {
    const dir = dirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

async function startMockUpdateServer(manifest: Record<string, unknown>): Promise<string> {
  const server = http.createServer((req, res) => {
    if (req.url?.includes('/latest.json')) {
      const body = JSON.stringify(manifest);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(body);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  servers.push(server);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return `http://127.0.0.1:${port}`;
}

describe('DesktopUpdateFeed', () => {
  it('uses only the fork release feed when no mirror is configured', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tx5dr-fork-feed-'));
    dirs.push(dir);
    vi.stubEnv('TX5DR_UPDATE_BASE_URL', '');
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const feed = new DesktopUpdateFeed({ getChannel: () => 'release', saveChannel: () => {},
      isPackaged: true, configDir: dir, platform: 'win32', arch: 'x64' });
    const status = await feed.checkForUpdates();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('https://github.com/Iu-yang1/tx-5dr/releases/latest/download/latest.json', expect.anything());
    expect(status.availability).toBe('empty');
  });
  it('checks manifest with canonical app target/distribution and validates install requests', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tx5dr-update-feed-'));
    dirs.push(dir);
    let savedChannel: 'release' | 'nightly' = BUILD_INFO.channel === 'release' ? 'nightly' : 'release';

    const baseUrl = await startMockUpdateServer({
      schema_version: 1,
      product: 'app',
      channel: savedChannel,
      tag: 'v9.9.9',
      version: '9.9.9',
      commit: 'a'.repeat(40),
      published_at: '2026-12-07T00:00:00Z',
      release_notes: 'Test release notes',
      assets: [
        {
          name: 'TX-5DR-9.9.9-macos-arm64.app.tar.gz',
          url: 'https://dl.tx5dr.com/tx-5dr/app/builds/9.9.9/TX-5DR-9.9.9-macos-arm64.app.tar.gz',
          size: 1024,
          sha256: 'b'.repeat(64),
          platform: 'macos',
          arch: 'arm64',
          package_type: 'tar.gz',
          tauri_update: {
            supported: true,
            target: 'tauri-macos',
            installerFamily: 'mac-tar',
            signature: 'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWdu',
          },
        },
      ],
    });

    const feed = new DesktopUpdateFeed({
      getChannel: () => savedChannel,
      saveChannel: (ch) => { savedChannel = ch; },
      isPackaged: true,
      updaterKeyConfigured: true,
      configDir: dir,
      baseUrl,
      platform: 'darwin',
      arch: 'arm64',
    });

    const status = await feed.checkForUpdates();
    expect(status.target).toBe('app');
    expect(status.distribution).toBe('app');
    expect(status.updateAvailable).toBe(true);
    expect(status.latestVersion).toBe('9.9.9');
    expect(status.autoUpdateSupported).toBe(true);
    expect(status.identity).toBeTruthy();

    expect(() => feed.resolveInstallPayload({ identity: status.identity!, allowDowngrade: false }))
      .toThrow('downgrade_confirmation_required');

    const payload = feed.resolveInstallPayload({ identity: status.identity!, allowDowngrade: true });
    expect(payload.version).toBe('9.9.9');
    expect(payload.signature).toBe('dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWdu');

    const unsignedHost = new DesktopUpdateFeed({
      getChannel: () => savedChannel, saveChannel: () => {},
      isPackaged: true, updaterKeyConfigured: false, configDir: dir,
      baseUrl, platform: 'darwin', arch: 'arm64',
    });
    const manualOnly = await unsignedHost.checkForUpdates();
    expect(manualOnly.downloadOptions).toHaveLength(1);
    expect(manualOnly.autoUpdateSupported).toBe(false);
    expect(manualOnly.autoUpdateReason).toBe('missing_updater_public_key');
    expect(() => unsignedHost.resolveInstallPayload({ identity: manualOnly.identity!, allowDowngrade: true })).toThrow('update_not_checked');
  });
  it('does not offer Electron or another architecture as a Tauri update', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tx5dr-update-runtime-'));
    dirs.push(dir);
    const base = { schema_version: 1, product: 'app', channel: 'release', tag: 'v99.0.0',
      version: '99.0.0', commit: 'c'.repeat(40), published_at: '2026-12-10T00:00:00Z' };
    const asset = { name: 'desktop.exe', url: 'https://example.invalid/desktop.exe',
      size: 1024, sha256: 'd'.repeat(64), platform: 'windows', arch: 'x64', package_type: 'exe' };
    for (const manifest of [
      { ...base, desktop_runtime: 'electron', assets: [asset] },
      { ...base, assets: [asset] },
      { ...base, desktop_runtime: 'tauri', assets: [{ ...asset, arch: 'arm64' }] },
      { ...base, desktop_runtime: 'tauri', assets: [asset] },
    ]) {
      const baseUrl = await startMockUpdateServer(manifest);
      const feed = new DesktopUpdateFeed({ getChannel: () => 'release', saveChannel: () => {},
        isPackaged: true, configDir: dir, baseUrl, platform: 'win32', arch: 'x64' });
      const status = await feed.checkForUpdates();
      const compatible = 'desktop_runtime' in manifest && manifest.desktop_runtime === 'tauri' && manifest.assets[0].arch === 'x64';
      expect(status.downloadOptions).toHaveLength(compatible ? 1 : 0);
      expect(status.downloadUrl).toBe(compatible ? asset.url : null);
      expect(status.autoUpdateSupported).toBe(false);
      expect(() => feed.resolveInstallPayload({ identity: status.identity!, allowDowngrade: true })).toThrow('update_not_checked');
    }
  });

});
