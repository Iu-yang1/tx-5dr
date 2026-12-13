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
  const conf = JSON.parse(await readFile(new URL('../../packages/tauri-app/src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  assert.equal(mac.minimum_system_version, conf.bundle.macOS.minimumSystemVersion);
  assert.equal(windows.minimum_system_version, undefined);
  assert.equal(mac.tauri_update.signature, 'signature');
  assert.equal(mac.tauri_update.installerFamily, 'mac-tar');
  assert.equal(mac.auto_update, undefined);
  assert.equal(windows.tauri_update, undefined);
  assert.equal(windows.auto_update, undefined);
});

test('unsigned GitHub-only packages keep hashes and do not advertise automatic updates', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'tx5dr-github-only-'));
  try {
    const assets = path.join(dir, 'assets');
    await mkdir(assets);
    const name = 'TX-5DR-v1.0.9-windows-x64-setup.exe';
    await writeFile(path.join(assets, name), 'unsigned');
    const output = path.join(dir, 'manifest.json');
    const prefix = 'Iu-yang1/tx-5dr/releases/download/v1.0.9';
    execFileSync(process.execPath, [script, '--product', 'app', '--desktop-runtime', 'tauri',
      '--channel', 'release', '--tag', 'v1.0.9', '--version', '1.0.9', '--commit', 'a'.repeat(40),
      '--published-at', '2026-12-10T00:00:00Z', '--base-url', 'https://github.com', '--object-prefix', prefix,
      '--github-base-url', 'https://github.com', '--github-object-prefix', prefix, '--cn-source', 'github',
      '--global-source', 'github', '--assets-dir', assets, '--output', output]);
    const [asset] = JSON.parse(await readFile(output, 'utf8')).assets;
    for (const key of ['url', 'url_cn', 'url_global', 'url_github', 'url_oss']) {
      assert.equal(asset[key], 'https://github.com/' + prefix + '/' + name);
    }
    assert.match(asset.sha256, /^[a-f0-9]{64}$/);
    assert.equal(asset.size, 8);
    assert.equal(asset.tauri_update, undefined);
    assert.equal(asset.auto_update, undefined);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('fork release workflows do not require external signing or OSS secrets', async () => {
  const workflows = ['app-release.yml', 'release.yml', 'retry-release-publication.yml', 'server-release.yml', 'tauri-migration-acceptance.yml'];
  for (const workflow of workflows) {
    const source = await readFile(new URL('../../.github/workflows/' + workflow, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /secrets\.(?:TAURI_SIGNING_PRIVATE_KEY|TAURI_UPDATER_PUBKEY|APPLE_CERTIFICATE_BASE64|APPLE_CERTIFICATE_PASSWORD|APPLE_ID|APPLE_APP_SPECIFIC_PASSWORD|APPLE_TEAM_ID|ALIYUN_ACCESS_KEY_ID|ALIYUN_ACCESS_KEY_SECRET|OSS_BUCKET|OSS_ENDPOINT|OSS_BASE_URL)\b/);
    assert.doesNotMatch(source, /scripts\/install-ossutil\.sh/);
  }
  const publisher = await readFile(new URL('../publish-release.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(publisher, /process\.env\.OSS_/);
  assert.match(publisher, /GitHub asset digest mismatch/);
  assert.match(publisher, /Immutable asset conflict/);
});
