#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findPackagedResources, extractDmgResources } from './find-packaged-resources.mjs';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAURI_DIR = path.join(PROJECT_ROOT, 'packages', 'tauri-app', 'src-tauri');

const METADATA_FILES = [
  'package.json',
  'packages/desktop-supervisor/package.json',
  'packages/tauri-app/package.json',
  'packages/tauri-app/src-tauri/tauri.conf.json',
  'packages/tauri-app/src-tauri/Cargo.toml',
  'packages/tauri-app/src-tauri/Cargo.lock',
  'packages/server/src/generated/buildInfo.json',
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith('--')) args[key] = 'true';
    else { args[key] = next; i += 1; }
  }
  return args;
}

function run(cmd, args, options = {}) {
  console.log(`\n==> ${cmd} ${args.join(' ')}`);
  const isWinCmd = process.platform === 'win32' && !path.isAbsolute(cmd) && !cmd.endsWith('.exe');
  execFileSync(cmd, args, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    shell: isWinCmd,
    ...options,
  });
}

function verifyPackagedMacosRpaths(nodeModulesDir) {
  const findBinaries = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...findBinaries(full));
      else if (entry.name.endsWith('.node') || entry.name.endsWith('.dylib')) out.push(full);
    }
    return out;
  };
  const binaries = findBinaries(nodeModulesDir);
  const failed = [];
  for (const bin of binaries) {
    const output = execSync(`otool -l '${bin.replace(/'/g, `'\\''`)}'`, { encoding: 'utf8' });
    const rpaths = Array.from(output.matchAll(/^\s*path\s+(.+?)\s+\(offset\s+\d+\)$/gm), m => m[1]);
    const dupes = [...new Set(rpaths.filter((rp, i) => rpaths.indexOf(rp) !== i))];
    if (dupes.length > 0) failed.push(`${bin}: ${dupes.join(', ')}`);
  }
  if (failed.length > 0) {
    throw new Error(`Duplicate LC_RPATH detected in packaged binaries:\n${failed.join('\n')}`);
  }
  console.log(`Verified 0 duplicate LC_RPATH across ${binaries.length} macOS native binaries.`);
}

function locatePackagedResources(platform, extractionDir, bundle = 'deb') {
  const bundleDir = path.join(TAURI_DIR, 'target', 'release', 'bundle');
  if (platform === 'darwin') {
    return extractDmgResources(path.join(bundleDir, 'dmg'), extractionDir, run);
  }
  const installerDir = path.join(bundleDir, platform === 'win32' ? 'nsis' : bundle);
  const suffix = platform === 'win32' ? '-setup.exe' : bundle === 'appimage' ? '.AppImage' : `.${bundle}`;
  const installers = fs.readdirSync(installerDir).filter(name => name.endsWith(suffix));
  if (installers.length !== 1) throw new Error('Expected exactly one installer in ' + installerDir + ': ' + installers.join(', '));
  const appPath = path.join(installerDir, installers[0]);
  if (platform === 'win32') run('7z', ['x', '-y', '-o' + extractionDir, appPath]);
  else if (platform === 'linux' && bundle === 'deb') run('dpkg-deb', ['-x', appPath, extractionDir]);
  else if (platform === 'linux' && bundle === 'rpm') run('bash', ['-o', 'pipefail', '-c', 'rpm2cpio "$1" | cpio -id --quiet', 'extract-rpm', appPath], { cwd: extractionDir });
  else if (platform === 'linux' && bundle === 'appimage') run(appPath, ['--appimage-extract'], { cwd: extractionDir });
  else throw new Error('Unsupported installer platform: ' + platform);
  return { appPath, resourcesDir: findPackagedResources(extractionDir) };
}

async function smokePackagedSupervisor(resourcesDir, nodeBin) {
  const { spawn } = await import('node:child_process');
  const os = await import('node:os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-supervisor-smoke-'));
  const entry = path.join(resourcesDir, 'app', 'packages', 'desktop-supervisor', 'dist', 'index.js');

  try {
    const child = spawn(nodeBin, [entry], {
      env: {
        ...process.env,
        NODE_ENV: 'production',
        TX5DR_PACKAGED: '1',
        APP_RESOURCES: resourcesDir,
        NODE_PATH: path.join(resourcesDir, 'app', 'node_modules'),
        TX5DR_CONFIG_DIR: path.join(tmpDir, 'config'),
        TX5DR_DATA_DIR: path.join(tmpDir, 'data'),
        TX5DR_LOGS_DIR: path.join(tmpDir, 'logs'),
        TX5DR_CACHE_DIR: path.join(tmpDir, 'cache'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const handshake = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('Packaged desktop-supervisor handshake timed out'));
      }, 15_000);
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const idx = buf.indexOf('\n');
        if (idx >= 0) {
          clearTimeout(timer);
          try {
            resolve(JSON.parse(buf.slice(0, idx).trim()));
          } catch (err) {
            reject(err);
          }
        }
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Packaged desktop-supervisor exited early with code ${code}`));
      });
    });

    const healthResp = await fetch(`http://127.0.0.1:${handshake.port}/health`, {
      headers: { authorization: `Bearer ${handshake.token}` },
    });
    if (!healthResp.ok) throw new Error(`Supervisor /health returned ${healthResp.status}`);
    const health = await healthResp.json();
    console.log(`Packaged desktop-supervisor handshake & health passed (version=${health.buildInfo.version})`);

    await fetch(`http://127.0.0.1:${handshake.port}/shutdown`, {
      method: 'POST',
      headers: { authorization: `Bearer ${handshake.token}` },
    });
    await new Promise((resolve) => {
      child.once('exit', () => resolve());
      setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* ignore */ } resolve(); }, 3000);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const platform = args.platform || process.platform;
  const arch = args.arch || process.arch;
  const triplet = `${platform}-${arch}`;
  if (platform !== process.platform || arch !== process.arch) throw new Error('Desktop native bundle must be built on the target platform/architecture');
  const skipChecks = args['skip-checks'] === 'true';
  const keepMetadata = args['keep-metadata'] === 'true';
  const channel = args.channel || 'release';

  const snapshots = new Map();
  for (const rel of METADATA_FILES) {
    snapshots.set(rel, fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8'));
  }

  const extractionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-installer-'));
  try {
    if (!skipChecks) {
      run('yarn', ['check:versions']);
      run('yarn', ['check:i18n']);
    }

    const headSha = execSync('git rev-parse HEAD', { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim();
    const commitTimestamp = execSync(`git show -s --format=%cI ${headSha}`, { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim();
    const buildStamp = execSync(`node scripts/host-version.mjs --build-stamp-of ${headSha}`, { cwd: PROJECT_ROOT, encoding: 'utf8' }).trim();
    const sourceVersion = JSON.parse(snapshots.get('package.json')).version;

    const prepArgs = [
      'scripts/prepare-app-release.mjs',
      '--channel', channel,
      '--commit', headSha,
      '--build-timestamp', commitTimestamp,
      '--build-stamp', buildStamp,
    ];
    if (channel === 'release') {
      prepArgs.push('--version', sourceVersion);
    }
    run(process.execPath, prepArgs, { env: { ...process.env, TZ: 'UTC' } });

    run(process.execPath, ['scripts/build-mfsk-native.mjs']);
    run('yarn', ['build', '--filter=!@tx5dr/electron-main', '--filter=!@tx5dr/electron-preload'], { env: { ...process.env, NODE_ENV: 'production' } });
    run(process.execPath, ['scripts/verify-app-build-identity.mjs', '--distribution', 'app']);
    if (args['prepackage-tests'] === 'true') {
      run('yarn', ['workspace', '@tx5dr/desktop-supervisor', 'test']);
      run('yarn', ['workspace', '@tx5dr/server', 'exec', 'vitest', 'run', '--pool=forks', '--maxWorkers=2',
        'src/decode/__tests__/mfsk-worker-path.test.ts', 'src/decode/__tests__/MfskNativeAdapter.test.ts',
        'src/decode/__tests__/MfskMultimodeRuntime.test.ts', 'src/decode/__tests__/MfskLiveRxService.test.ts',
        'src/decode/__tests__/MfskNativeTxService.test.ts', 'src/plugin/__tests__/PluginManager.standard-qso.test.ts',
        'src/websocket/__tests__/WSServer.test.ts', 'src/subsystems/__tests__/TransmissionPipeline.test.ts',
        'src/scripts/__tests__/check-native-modules.test.ts', 'src/diagnostics/__tests__/DiagnosticLogUploadService.test.ts',
        'src/observability/__tests__/TelemetryService.test.ts']);
      run('yarn', ['workspace', '@tx5dr/web', 'exec', 'vitest', 'run',
        'src/services/radioService.spectrum.test.ts', 'src/utils/pluginLocales.action.test.ts',
        'src/utils/renderGlobeCard.test.ts', 'src/utils/liveDecodeCard.test.ts', 'src/utils/receptionPointCard.test.ts',
        'src/components/logbook/LiveTargetCard.test.tsx']);
    }
    run(process.execPath, ['scripts/prepare-app-resources.mjs', '--platform', platform, '--arch', arch]);

    // Stage-only CI exercises the same isolated runtime before spending time
    // on Rust linking and installer creation; the matrix still tests real installers.
    if (args['stage-only'] === 'true') {
      const resourcesDir = path.join(TAURI_DIR, 'staged-resources');
      run(process.execPath, ['scripts/smoke-packaged-server.mjs', path.join(resourcesDir, 'app'), path.join(resourcesDir, 'bin', triplet, platform === 'win32' ? 'node.exe' : 'node')], {
        env: { ...process.env, SOURCE_SHA: headSha },
      });
      return;
    }

    if (args['prepackage-tests'] === 'true') {
      run('cargo', ['test', '--locked', '--manifest-path', 'packages/tauri-app/src-tauri/Cargo.toml']);
    }

    // Prevent stale installers from satisfying acceptance after an incremental build.
    fs.rmSync(path.join(TAURI_DIR, 'target', 'release', 'bundle'), { recursive: true, force: true });
    const tauriBuildArgs = [
      'workspace',
      '@tx5dr/tauri-app',
      'tauri',
      'build',
      '--config',
      'src-tauri/tauri.bundle.conf.json',
    ];
    if (args.bundles) {
      tauriBuildArgs.push('--bundles', args.bundles);
    } else if (platform === 'darwin') {
      tauriBuildArgs.push('--bundles', 'app,dmg');
    } else if (platform === 'win32') {
      tauriBuildArgs.push('--bundles', 'nsis');
    } else if (platform === 'linux') {
      tauriBuildArgs.push('--bundles', 'deb');
    }
    run('yarn', tauriBuildArgs, { env: { ...process.env, NODE_ENV: 'production' } });

    const bundles = platform === 'linux' ? (args.bundles || 'deb').split(',') : ['deb'];
    for (const bundle of bundles) {
      const bundleExtraction = path.join(extractionDir, bundle);
      fs.mkdirSync(bundleExtraction);
      const { appPath, resourcesDir } = locatePackagedResources(platform, bundleExtraction, bundle);
      const appRoot = path.join(resourcesDir, 'app');
      const nodeExe = platform === 'win32' ? 'node.exe' : 'node';
      const nodeBin = path.join(resourcesDir, 'bin', triplet, nodeExe);

      const requiredPaths = [
        nodeBin,
        path.join(appRoot, 'packages', 'mfsk-native', 'mfsk-native.node'),
        path.join(resourcesDir, 'models', 'deepcw', 'model.onnx'),
        path.join(resourcesDir, 'models', 'deepcw', 'model.onnx.json'),
        path.join(appRoot, 'packages', 'desktop-supervisor', 'dist', 'index.js'),
        path.join(appRoot, 'packages', 'server', 'dist', 'index.js'),
        path.join(appRoot, 'packages', 'web', 'dist', 'index.html'),
        path.join(appRoot, 'packages', 'client-tools', 'src', 'proxy.js'),
        path.join(appRoot, 'packages', 'client-tools', 'src', 'remote-gateway.js'),
      ];
      for (const reqPath of requiredPaths) {
        if (!fs.existsSync(reqPath)) {
          throw new Error(`Missing required packaged path: ${reqPath}`);
        }
      }
      console.log(`All ${requiredPaths.length} required packaged paths verified.`);

      if (platform === 'darwin') {
        verifyPackagedMacosRpaths(path.join(appRoot, 'node_modules'));
      }

      run(process.execPath, ['scripts/smoke-packaged-server.mjs', appRoot, nodeBin], {
        env: { ...process.env, SOURCE_SHA: headSha },
      });

      await smokePackagedSupervisor(resourcesDir, nodeBin);

      console.log(`\nLocal CI build and verification SUCCEEDED!`);
      console.log(`Packaged app: ${appPath}`);
    }
  } finally {
    fs.rmSync(extractionDir, { recursive: true, force: true });
    if (!keepMetadata) {
      for (const [rel, content] of snapshots.entries()) {
        fs.writeFileSync(path.join(PROJECT_ROOT, rel), content, 'utf8');
      }
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exit(1);
});
