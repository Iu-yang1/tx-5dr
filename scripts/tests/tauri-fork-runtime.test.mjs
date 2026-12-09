import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FORK_RUNTIME_FILES, stageForkRuntime, verifyForkRuntimeFiles } from '../tauri-fork-runtime.mjs';

test('stages fork codec and N1MM tools in their canonical layout', () => {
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
