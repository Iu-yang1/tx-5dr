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

test('desktop package identity is prepared before build and checked before staging', () => {
  const workflow = read('.github/workflows/app-release.yml');
  assert.match(workflow, /node scripts\/build-app-local-ci\.mjs/);
  assert.doesNotMatch(workflow, /run: node scripts\/verify-app-build-identity\.mjs --distribution app/);
  assert.doesNotMatch(workflow, /run: yarn build\s*$/m);
  const script = read('scripts/build-app-local-ci.mjs');
  const prepare = script.indexOf("'scripts/prepare-app-release.mjs'");
  const build = script.indexOf("run('yarn', ['build']");
  const verify = script.indexOf("'scripts/verify-app-build-identity.mjs'");
  const stage = script.indexOf("'scripts/prepare-app-resources.mjs'");
  assert.ok(prepare >= 0 && prepare < build && build < verify && verify < stage);
});
