import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { DEGRADABLE_NATIVE_MODULES, NATIVE_MODULES, runNativeModulePreflight, isDirectEntryRun } from '../check-native-modules.js';

describe('native module preflight list', () => {
  it('includes onnxruntime-node so Windows VC runtime issues surface at startup', () => {
    expect(NATIVE_MODULES).toContain('onnxruntime-node');
    expect(NATIVE_MODULES).toContain('mfsk-native');
    expect(NATIVE_MODULES).not.toContain('wsjtx-lib');
  });

  it('preflights rasterwave as a degradable image-radio feature', () => {
    expect(NATIVE_MODULES).toContain('rasterwave-node');
    expect(DEGRADABLE_NATIVE_MODULES.has('rasterwave-node')).toBe(true);
  });

  it('returns success when all modules import', async () => {
    const lines: string[] = [];
    const ok = await runNativeModulePreflight({
      importer: async () => ({}),
      writeLine: (line) => lines.push(line),
    });

    expect(ok).toBe(true);
    expect(lines).toContain('DONE');
    expect(lines.some((line) => line.startsWith('FAIL:'))).toBe(false);
  });

  it('returns failure when a required module import fails', async () => {
    const lines: string[] = [];
    const ok = await runNativeModulePreflight({
      importer: async (moduleName) => {
        if (moduleName === 'audify') {
          throw new Error('GLIBCXX_3.4.32 not found');
        }
        return {};
      },
      writeLine: (line) => lines.push(line),
    });

    expect(ok).toBe(false);
    expect(lines).toContain('FAIL:audify:GLIBCXX_3.4.32 not found');
    expect(lines).toContain('DONE');
  });

  it('returns success when only a degradable module import fails', async () => {
    const lines: string[] = [];
    const ok = await runNativeModulePreflight({
      importer: async (moduleName) => {
        if (moduleName === 'node-datachannel') {
          throw new Error('optional realtime transport failed');
        }
        return {};
      },
      writeLine: (line) => lines.push(line),
    });

    expect(ok).toBe(true);
    expect(lines).toContain('FAIL:node-datachannel:optional realtime transport failed');
    expect(lines).toContain('DONE');
  });

  it('allows onnxruntime-node to degrade only on Intel macOS (darwin-x64)', async () => {
    const failOnnx = async (moduleName: string) => {
      if (moduleName === 'onnxruntime-node') {
        throw new Error("Cannot find module '../bin/napi-v6/darwin/x64/onnxruntime_binding.node'");
      }
      return {};
    };

    const darwinX64Lines: string[] = [];
    const darwinX64Ok = await runNativeModulePreflight({
      importer: failOnnx,
      writeLine: (line) => darwinX64Lines.push(line),
      platform: 'darwin',
      arch: 'x64',
    });
    expect(darwinX64Ok).toBe(true);
    expect(darwinX64Lines.some((line) => line.startsWith('FAIL:onnxruntime-node:'))).toBe(true);

    const winX64Ok = await runNativeModulePreflight({
      importer: failOnnx,
      writeLine: () => {},
      platform: 'win32',
      arch: 'x64',
    });
    expect(winX64Ok).toBe(false);

    const darwinArm64Ok = await runNativeModulePreflight({
      importer: failOnnx,
      writeLine: () => {},
      platform: 'darwin',
      arch: 'arm64',
    });
    expect(darwinArm64Ok).toBe(false);

    const linuxX64Ok = await runNativeModulePreflight({
      importer: failOnnx,
      writeLine: () => {},
      platform: 'linux',
      arch: 'x64',
    });
    expect(linuxX64Ok).toBe(false);
  });
});

describe('packaged native preflight entry identity', () => {
  it('runs for a symlinked entry but not unrelated paths or imports', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'tx5dr-native-entry-'));
    try {
      const actual = path.join(dir, 'check.mjs');
      const alias = path.join(dir, 'alias.mjs');
      writeFileSync(actual, '');
      const url = pathToFileURL(actual).href;
      expect(isDirectEntryRun(actual, url)).toBe(true);
      expect(isDirectEntryRun(path.join(dir, 'missing.mjs'), url)).toBe(false);
      if (process.platform !== 'win32') {
        symlinkSync(actual, alias);
        expect(isDirectEntryRun(alias, url)).toBe(true);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
