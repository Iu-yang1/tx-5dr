import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = relative => readFileSync(new URL('../../' + relative, import.meta.url), 'utf8');

test('Tauri is the only desktop build workspace and no Electron builder is installed', () => {
  const root = JSON.parse(read('package.json'));
  assert.equal(root.main, undefined);
  for (const task of ['build', 'lint', 'test']) assert.equal(root.scripts[task], 'turbo run ' + task);
  for (const dependency of ['electron', 'electron-builder', '@electron/rebuild']) {
    assert.equal(root.devDependencies?.[dependency], undefined);
  }
  assert.doesNotMatch(read('yarn.lock'), /"@tx5dr\/electron-(?:main|preload)@|"electron@npm:|"electron-builder@npm:|"@electron\/rebuild@npm:/);
  assert.doesNotMatch(read('Dockerfile'), /COPY packages\/electron-(?:main|preload)\//);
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

test('Linux package smoke uses the same archive reader for desktop and server RPMs', () => {
  assert.match(read('scripts/build-app-local-ci.mjs'), /run\('bsdtar', \['-xf', appPath, '-C', extractionDir\]\)/);
  assert.match(read('.github/workflows/server-release.yml'), /bsdtar -xf "\$RPM_FILE" -C "\$EXTRACT_DIR"/);
  for (const workflow of ['app-release.yml', 'server-release.yml']) {
    assert.match(read('.github/workflows/' + workflow), /libarchive-tools/);
  }
});
