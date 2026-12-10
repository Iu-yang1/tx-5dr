import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

/** Inspect the actual extracted installer payload, not staged build inputs. */
export function findPackagedResources(root) {
  const matches = [];
  const walk = dir => {
    if (!fs.existsSync(dir)) return;
    if (['app/packages/server/dist/index.js','app/packages/desktop-supervisor/dist/index.js','bin','models'].every(rel => fs.existsSync(path.join(dir, rel)))) { matches.push(dir); return; }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== 'node_modules') walk(path.join(dir, entry.name));
    }
  };
  walk(path.resolve(root));
  if (matches.length !== 1) throw new Error('Expected exactly one packaged desktop runtime in ' + root + ', found ' + matches.length);
  return matches[0];
}

/** Mount the final DMG read-only, copy its app exactly as installed, then detach.
 * Keep the mount outside extractionDir so a failed detach never leads to recursive
 * cleanup of a mounted volume. The copied app remains available for runtime smoke.
 */
export function extractDmgResources(installerDir, extractionDir, run) {
  const images = fs.readdirSync(installerDir).filter(name => name.endsWith('.dmg'));
  if (images.length !== 1) throw new Error('Expected exactly one DMG in ' + installerDir + ', found ' + images.length);
  const appPath = path.resolve(installerDir, images[0]);
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-dmg-mount-'));
  const installed = path.join(extractionDir, 'TX-5DR.app');
  let attached = false;
  try {
    run('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, appPath]);
    attached = true;
    const source = path.join(mount, 'TX-5DR.app');
    if (!fs.statSync(source).isDirectory()) throw new Error('Missing app in DMG');
    run('ditto', [source, installed]);
  } finally {
    if (attached) run('hdiutil', ['detach', mount]);
    if (fs.existsSync(mount)) fs.rmdirSync(mount);
  }
  return { appPath, resourcesDir: findPackagedResources(path.join(installed, 'Contents', 'Resources')) };
}
