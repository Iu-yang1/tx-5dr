import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { planRuntimeDependencies, stageRuntimeDependencies, auditRuntimeDependencies } from '../runtime-dependency-closure.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-dependency-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'source');
  const app = path.join(root, 'app');
  fs.mkdirSync(app, { recursive: true });
  function pkg(rel, name, version, deps = {}, code = 'module.exports = ' + JSON.stringify(version), extra = {}) {
    const dir = path.join(source, rel);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, version, main: 'index.js', dependencies: deps, ...extra }));
    fs.writeFileSync(path.join(dir, 'index.js'), code);
    return dir;
  }
  return { source, app, pkg };
}

test('root readable-stream variant contributes dependencies absent from workspace variant', t => {
  const { source, app, pkg } = fixture(t);
  const nested = pkg('packages/server/node_modules/readable-stream', 'readable-stream', '4.0.0');
  pkg('node_modules/readable-stream', 'readable-stream', '2.0.0', { 'process-nextick-args': '*' }, "module.exports = require('process-nextick-args')");
  pkg('node_modules/process-nextick-args', 'process-nextick-args', '2.0.0');
  const roots = planRuntimeDependencies(source, [['readable-stream', nested]]);
  assert.ok(roots.has('process-nextick-args'));
  stageRuntimeDependencies(source, app, roots);
  assert.equal(createRequire(path.join(app, 'index.js'))('readable-stream'), '2.0.0');
  assert.deepEqual(auditRuntimeDependencies(app), { packages: 2, edges: 1 });
});

test('workspace-local package keeps exact nested dependency when root version differs', t => {
  const { source, app, pkg } = fixture(t);
  const wrapper = pkg('packages/server/node_modules/wrapper', 'wrapper', '1.0.0', { shared: '*' }, "module.exports = require('shared')");
  pkg('packages/server/node_modules/shared', 'shared', '1.0.0');
  pkg('node_modules/shared', 'shared', '2.0.0');
  const roots = planRuntimeDependencies(source, [['wrapper', wrapper]]);
  stageRuntimeDependencies(source, app, roots);
  const req = createRequire(path.join(app, 'index.js'));
  assert.equal(req('shared'), '2.0.0');
  assert.equal(req('wrapper'), '1.0.0');
  assert.equal(auditRuntimeDependencies(app).packages, 3);
});

test('audit detects missing transitive dependency even when entry package exists', t => {
  const { source, app, pkg } = fixture(t);
  const root = pkg('node_modules/wrapper', 'wrapper', '1.0.0', { missing: '*' });
  assert.throws(() => planRuntimeDependencies(source, [['wrapper', root]]), /missing installed dependency/i);
  fs.cpSync(root, path.join(app, 'node_modules/wrapper'), { recursive: true });
  assert.throws(() => auditRuntimeDependencies(app), /missing required dependency missing/);
});

test('optional platform package may be absent and dependency cycles terminate', t => {
  const { source, app, pkg } = fixture(t);
  const a = pkg('node_modules/a', 'a', '1.0.0', { b: '*' }, undefined, { optionalDependencies: { 'foreign-binary': '*' } });
  pkg('node_modules/b', 'b', '1.0.0', { a: '*' });
  const roots = planRuntimeDependencies(source, [['a', a]]);
  assert.equal(roots.size, 2);
  stageRuntimeDependencies(source, app, roots);
  assert.deepEqual(auditRuntimeDependencies(app), { packages: 2, edges: 2 });
});

test('scoped package dependencies are audited without using ancestor node_modules', t => {
  const { source, app, pkg } = fixture(t);
  const scoped = pkg('node_modules/@scope/wrapper', '@scope/wrapper', '1.0.0', { missing: '*' });
  fs.cpSync(scoped, path.join(app, 'node_modules/@scope/wrapper'), { recursive: true });
  assert.throws(() => auditRuntimeDependencies(app), /@scope.*wrapper.*missing/);
});

test('staged native library aliases do not depend on the original build directory', { skip: process.platform === 'win32' }, t => {
  const { source, app, pkg } = fixture(t);
  const root = pkg('node_modules/native', 'native', '1.0.0');
  const dir = path.join(root, 'build', 'Release');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'lib.so.8.0'), 'native');
  fs.symlinkSync('lib.so.8.0', path.join(dir, 'lib.so.8'));
  fs.symlinkSync(path.join(dir, 'lib.so.8'), path.join(dir, 'lib.so'));
  stageRuntimeDependencies(source, app, planRuntimeDependencies(source, [['native', root]]));
  fs.rmSync(source, { recursive: true, force: true });
  const installed = path.join(app, 'node_modules/native/build/Release');
  for (const name of ['lib.so', 'lib.so.8', 'lib.so.8.0']) {
    assert.equal(fs.lstatSync(path.join(installed, name)).isSymbolicLink(), false);
    assert.equal(fs.readFileSync(path.join(installed, name), 'utf8'), 'native');
  }
});
