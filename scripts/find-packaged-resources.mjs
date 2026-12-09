import fs from 'node:fs';
import path from 'node:path';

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
