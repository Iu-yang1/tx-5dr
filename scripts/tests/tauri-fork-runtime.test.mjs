import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FORK_RUNTIME_FILES, productionCodecIsolation, stageForkRuntime, verifyForkRuntimeFiles, verifyNoComparisonCodec } from '../tauri-fork-runtime.mjs';

test('stages the mandatory native codec without requiring contest tools', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-fork-runtime-'));
  try {
    const source = path.join(root, 'source');
    const dest = path.join(root, 'app');
    assert.throws(() => stageForkRuntime(source, dest), /Missing or empty/);
    for (const relative of FORK_RUNTIME_FILES) {
      const file = path.join(source, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, relative);
    }
    stageForkRuntime(source, dest);
    verifyForkRuntimeFiles(dest);
    for (const relative of FORK_RUNTIME_FILES) {
      assert.equal(fs.readFileSync(path.join(dest, relative), 'utf8'), relative);
    }
    fs.truncateSync(path.join(dest, FORK_RUNTIME_FILES[0]), 0);
    assert.throws(() => verifyForkRuntimeFiles(dest), /Missing or empty/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('production staging rejects a leaked legacy comparison package', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-no-legacy-'));
  try {
    fs.mkdirSync(path.join(root, 'node_modules', 'wsjtx-lib'), { recursive: true });
    assert.throws(() => verifyNoComparisonCodec(root), /Comparison-only codec leaked/);
    fs.rmSync(path.join(root, 'node_modules', 'wsjtx-lib'), { recursive: true });
    verifyNoComparisonCodec(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('esbuild plugin substitutes the two comparison entrypoints and rejects direct imports', () => {
  const resolvers = [], loaders = [];
  productionCodecIsolation().setup({
    onResolve: (opts, fn) => resolvers.push({ opts, fn }),
    onLoad: (opts, fn) => loaders.push({ opts, fn }),
  });
  for (const name of ['WSJTXDecodeWorkerCore', 'WSJTXEncodeComparisonBackend']) {
    const specifier = './' + name + '.js';
    const entry = resolvers.find(x => x.opts.filter.test(specifier)).fn({ path: specifier });
    const source = loaders.find(x => x.opts.namespace === entry.namespace).fn(entry);
    assert.match(source.contents, /not included in production/);
    assert.doesNotMatch(source.contents, /from ['"]wsjtx-lib/);
  }
  const reject = resolvers.find(x => x.opts.filter.test('wsjtx-lib')).fn({path:'wsjtx-lib'});
  assert.match(reject.errors[0].text, /Unexpected production/);
});

test('retains existing optional contest tools without making them a codec prerequisite', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-optional-contest-'));
  try {
    const source = path.join(root, 'source'), dest = path.join(root, 'app');
    const helper = 'packages/client-tools/src/n1mm-entry-agent.py';
    for (const rel of [...FORK_RUNTIME_FILES, helper]) {
      const file = path.join(source, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, rel);
    }
    stageForkRuntime(source, dest);
    verifyForkRuntimeFiles(dest);
    assert.equal(fs.readFileSync(path.join(dest, helper), 'utf8'), helper);
    assert.equal(fs.existsSync(path.join(dest, 'packages/client-tools/src/n1mm-winkey-proxy.py')), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
