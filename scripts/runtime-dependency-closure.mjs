import fs from 'node:fs';
import path from 'node:path';

// Resolve an installed package from its actual importer, bounded by the
// source/staged root. Never fall through to the build machine's ancestors.
export function findInstalledPackage(root, importer, name) {
  const boundary = path.resolve(root);
  let cursor = path.resolve(importer);
  while (cursor === boundary || cursor.startsWith(boundary + path.sep)) {
    if (path.basename(cursor) !== 'node_modules') {
      const candidate = path.join(cursor, 'node_modules', name);
      if (fs.existsSync(path.join(candidate, 'package.json'))) return candidate;
    }
    if (cursor === boundary) break;
    cursor = path.dirname(cursor);
  }
  return null;
}

function manifest(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
}

function dependencies(pkg) {
  const optional = pkg.optionalDependencies || {};
  return [
    ...Object.keys(pkg.dependencies || {}).filter(name => !(name in optional)).map(name => [name, true]),
    ...Object.keys(optional).map(name => [name, false]),
    ...Object.keys(pkg.peerDependencies || {}).filter(name => !(name in optional) && !(name in (pkg.dependencies || {}))).map(name => [name, false]),
  ];
}

function samePackage(left, right) {
  return left && right && fs.realpathSync(left) === fs.realpathSync(right);
}

// esbuild externalizes by name, while Yarn installs by instance. Close over
// the exact root instances that will be copied, not just the first instance
// reached from a workspace. A newly discovered root variant can add edges.
export function planRuntimeDependencies(sourceRoot, seeds, include = () => true) {
  const roots = new Map();
  const queue = [];
  const visited = new Set();
  function add(name, source) {
    if (!include(name)) return;
    const actual = fs.realpathSync(source);
    const key = name + '\0' + actual;
    if (visited.has(key)) return;
    visited.add(key);
    queue.push({ name, source });
    if (!roots.has(name)) {
      const preferred = findInstalledPackage(sourceRoot, sourceRoot, name) || source;
      roots.set(name, preferred);
      add(name, preferred);
    }
  }
  for (const [name, source] of seeds) add(name, source);
  for (let i = 0; i < queue.length; i++) {
    const { source } = queue[i];
    for (const [name, required] of dependencies(manifest(source))) {
      if (!include(name)) continue;
      const child = findInstalledPackage(sourceRoot, source, name);
      if (child) add(name, child);
      else if (required) throw new Error('Missing installed dependency ' + name + ' from ' + source);
    }
  }
  return roots;
}

// Copy the selected roots first. For each importer, preserve its installed
// dependency resolution by creating a local nested instance if hoisting
// would otherwise change the version. Do not copy unrelated dev trees.
export function stageRuntimeDependencies(sourceRoot, appRoot, roots, include = () => true) {
  const sources = new Map();
  const pending = [];
  function copy(source, destination) {
    const actual = fs.realpathSync(source);
    if (sources.has(destination)) {
      if (sources.get(destination) !== actual) throw new Error('Dependency placement conflict: ' + destination);
      return;
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    // Resolve native SONAME links explicitly. Node cpSync can retain nested
    // symlinks on some Node 22 builds even with dereference enabled.
    const copyResolved = (src, dst, ancestors = new Set(), top = false) => {
      const real = fs.realpathSync(src);
      if (!fs.statSync(real).isDirectory()) {
        fs.copyFileSync(real, dst);
        return;
      }
      if (ancestors.has(real)) throw new Error('Circular runtime dependency link: ' + src);
      ancestors.add(real);
      fs.mkdirSync(dst, { recursive: true });
      for (const name of fs.readdirSync(real)) {
        if (top && name === 'node_modules') continue;
        copyResolved(path.join(real, name), path.join(dst, name), ancestors);
      }
      ancestors.delete(real);
    };
    copyResolved(source, destination, new Set(), true);
    sources.set(destination, actual);
    pending.push({ source, destination });
  }
  for (const [name, source] of roots) copy(source, path.join(appRoot, 'node_modules', name));
  for (let i = 0; i < pending.length; i++) {
    const { source, destination } = pending[i];
    for (const [name, required] of dependencies(manifest(source))) {
      if (!include(name)) continue;
      const child = findInstalledPackage(sourceRoot, source, name);
      if (!child) {
        if (required) throw new Error('Missing installed dependency ' + name + ' from ' + source);
        continue;
      }
      const resolved = findInstalledPackage(appRoot, destination, name);
      if (resolved && samePackage(sources.get(resolved), child)) continue;
      copy(child, path.join(destination, 'node_modules', name));
    }
  }
  return sources.size;
}

// Bundled Host workspaces have synthetic manifests; audit actual external
// package manifests, including nested versions. Optional platform packages
// are intentionally allowed to be absent.
export function auditRuntimeDependencies(appRoot) {
  const errors = [];
  let packages = 0;
  let edges = 0;
  const boundary = fs.realpathSync(appRoot);
  function visitModules(nm, rootLevel = false) {
    if (!fs.existsSync(nm)) return;
    for (const entry of fs.readdirSync(nm, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      if (rootLevel && entry.name === '@tx5dr') continue;
      const dir = path.join(nm, entry.name);
      if (entry.name.startsWith('@')) {
        visitModules(dir);
        continue;
      }
      if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
      packages++;
      for (const [name, required] of dependencies(manifest(dir))) {
        if (!required) continue;
        edges++;
        const resolved = findInstalledPackage(appRoot, dir, name);
        if (!resolved || !fs.realpathSync(resolved).startsWith(boundary + path.sep)) {
          errors.push(path.relative(appRoot, dir) + ' -> missing required dependency ' + name);
        }
      }
      visitModules(path.join(dir, 'node_modules'));
    }
  }
  visitModules(path.join(appRoot, 'node_modules'), true);
  if (errors.length) throw new Error('External npm dependency closure FAILED:\n' + errors.join('\n'));
  return { packages, edges };
}
