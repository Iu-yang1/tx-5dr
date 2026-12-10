import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = relative => readFileSync(new URL('../../' + relative, import.meta.url), 'utf8');

test('the default Host tasks exclude retired Electron workspaces', () => {
  const { scripts } = JSON.parse(read('package.json'));
  for (const task of ['build', 'lint', 'test']) {
    assert.match(scripts[task], new RegExp('^turbo run ' + task + '\\b'));
    for (const name of ['electron-main', 'electron-preload']) {
      assert.ok(scripts[task].includes("--filter='!@tx5dr/" + name + "'"), task + ': ' + name);
    }
  }
});

test('Docker shell-form RUN instructions parse under POSIX sh', () => {
  const dockerfile = read('Dockerfile');
  const instructions = dockerfile.replace(/\\\r?\n/g, ' ').split(/\r?\n/)
    .filter(line => line.startsWith('RUN ') && !line.startsWith('RUN ['));
  assert.ok(instructions.length > 0);
  for (const instruction of instructions) {
    execFileSync('sh', ['-n', '-c', instruction.slice(4)], { stdio: 'pipe' });
  }
});
