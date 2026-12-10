import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findPackagedResources, extractDmgResources } from '../find-packaged-resources.mjs';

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

test('DMG smoke uses the mounted installer and detaches on success or copy failure', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-dmg-test-'));
  try {
    const installers = path.join(root, 'dmg');
    const dest = path.join(root, 'installed');
    fs.mkdirSync(installers);
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(installers, 'candidate.dmg'), '');
    const events = [];
    let failCopy = false;
    const run = (cmd, args) => {
      events.push(cmd + ':' + (cmd === 'hdiutil' ? args[0] : 'copy'));
      if (cmd === 'hdiutil' && args[0] === 'attach') {
        assert.ok(args.includes('-readonly'));
        fs.mkdirSync(path.join(args[args.indexOf('-mountpoint') + 1], 'TX-5DR.app'));
      } else if (cmd === 'ditto') {
        if (failCopy) throw new Error('copy failed');
        const resources = path.join(args[1], 'Contents', 'Resources');
        for (const rel of ['app/packages/server/dist/index.js', 'app/packages/desktop-supervisor/dist/index.js']) {
          const file = path.join(resources, rel);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, '');
        }
        for (const rel of ['bin', 'models']) fs.mkdirSync(path.join(resources, rel));
      } else if (cmd === 'hdiutil' && args[0] === 'detach') {
        fs.rmdirSync(path.join(args[1], 'TX-5DR.app'));
      } else throw new Error('unexpected command ' + cmd);
    };
    assert.equal(extractDmgResources(installers, dest, run).resourcesDir,
      path.join(dest, 'TX-5DR.app', 'Contents', 'Resources'));
    assert.deepEqual(events, ['hdiutil:attach', 'ditto:copy', 'hdiutil:detach']);
    events.length = 0;
    failCopy = true;
    assert.throws(() => extractDmgResources(installers, dest, run), /copy failed/);
    assert.deepEqual(events, ['hdiutil:attach', 'ditto:copy', 'hdiutil:detach']);
    fs.writeFileSync(path.join(installers, 'second.dmg'), '');
    assert.throws(() => extractDmgResources(installers, dest, run), /found 2/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
