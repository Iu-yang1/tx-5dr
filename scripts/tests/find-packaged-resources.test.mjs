import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findPackagedResources } from '../find-packaged-resources.mjs';

test('finds only a complete extracted desktop runtime, rejecting missing and ambiguous payloads', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-extract-'));
  try {
    assert.throws(() => findPackagedResources(root), /found 0/);
    function fixture(dir) {
      for (const file of ['app/packages/server/dist/index.js', 'app/packages/desktop-supervisor/dist/index.js']) {
        fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive:true}); fs.writeFileSync(path.join(dir,file), '');
      }
      for (const sub of ['bin','models']) fs.mkdirSync(path.join(dir,sub));
    }
    const payload = path.join(root,'usr/lib/TX-5DR'); fixture(payload);
    assert.equal(findPackagedResources(root), payload);
    fixture(path.join(root,'duplicate'));
    assert.throws(() => findPackagedResources(root), /found 2/);
  } finally { fs.rmSync(root, {recursive:true,force:true}); }
});
