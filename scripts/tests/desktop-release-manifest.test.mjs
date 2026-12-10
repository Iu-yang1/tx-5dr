import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../generate-oss-manifest.mjs', import.meta.url));
async function fixture(runtime, assets) {
  const dir = await mkdtemp(path.join(tmpdir(), 'tx5dr-manifest-'));
  try {
    const assetDir = path.join(dir, 'assets');
    await mkdir(assetDir);
    for (const [name, data] of Object.entries(assets)) await writeFile(path.join(assetDir, name), data);
    const out = path.join(dir, 'manifest.json');
    execFileSync(process.execPath, [script, '--product', 'app', '--desktop-runtime', runtime,
      '--channel', 'release', '--tag', 'v1.0.2', '--version', '1.0.2', '--commit', 'fixture',
      '--published-at', '2026-12-10T00:00:00Z', '--base-url', 'https://example.invalid',
      '--object-prefix', 'app/fixture', '--assets-dir', assetDir, '--output', out]);
    const manifest = JSON.parse(await readFile(out, 'utf8'));
    assert.equal(manifest.desktop_runtime, runtime);
    return manifest.assets;
  } finally { await rm(dir, { recursive: true, force: true }); }
}
test('legacy Electron metadata remains isolated', async () => {
  const [asset] = await fixture('electron', {'TX-5DR-v1.0.2-windows-x64.exe': 'binary', 'TX-5DR-v1.0.2-windows-x64.exe.blockmap': 'map'});
  assert.equal(asset.auto_update.target, 'nsis');
  assert.equal(asset.tauri_update, undefined);
});
test('Tauri signature and unsigned candidate assets do not advertise Electron updates', async () => {
  const assets = await fixture('tauri', {'TX-5DR-v1.0.2-macos-arm64.tar.gz': 'archive', 'TX-5DR-v1.0.2-macos-arm64.tar.gz.sig': 'signature', 'TX-5DR-v1.0.2-windows-x64.exe': 'unsigned'});
  assert.equal(assets.length, 2);
  const mac = assets.find(a => a.platform === 'macos');
  const windows = assets.find(a => a.platform === 'windows');
  assert.equal(mac.package_type, 'tar.gz');
  assert.equal(mac.tauri_update.signature, 'signature');
  assert.equal(mac.tauri_update.installerFamily, 'mac-tar');
  assert.equal(mac.auto_update, undefined);
  assert.equal(windows.tauri_update, undefined);
  assert.equal(windows.auto_update, undefined);
});
