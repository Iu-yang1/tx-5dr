import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  buildChildRuntimeEnv,
  buildNativeModuleCheckExitResult,
  buildNativeModuleSpawnFailureResult,
  isDegradableNativeModuleCheckFailure,
} from '../nativeRuntime.js';

const RESOURCES_ROOT = path.join(path.sep, 'opt', 'TX-5DR', 'resources');

describe('native runtime child environment', () => {
  it('does not put wsjtx-lib prebuilds on Linux LD_LIBRARY_PATH', () => {
    const env = buildChildRuntimeEnv({
      platform: 'linux',
      resourcesRoot: RESOURCES_ROOT,
      triplet: 'linux-x64',
      currentEnv: { LD_LIBRARY_PATH: '/usr/local/lib' } as NodeJS.ProcessEnv,
    });

    expect(env.LD_LIBRARY_PATH).toBe([
      path.join(RESOURCES_ROOT, 'native'),
      '/usr/local/lib',
    ].join(':'));
    expect(env.LD_LIBRARY_PATH).not.toContain('wsjtx-lib');
    expect(env.NODE_PATH).toBe(path.join(RESOURCES_ROOT, 'app', 'node_modules'));
    expect(env.TX5DR_MFSK_NATIVE_PATH).toBe(path.join(RESOURCES_ROOT, 'app', 'packages', 'mfsk-native', 'mfsk-native.node'));
  });

  it('does not add comparison-only wsjtx-lib paths on macOS', () => {
    const env = buildChildRuntimeEnv({
      platform: 'darwin',
      resourcesRoot: RESOURCES_ROOT,
      triplet: 'darwin-arm64',
      currentEnv: { DYLD_LIBRARY_PATH: '/opt/local/lib' } as NodeJS.ProcessEnv,
    });

    expect(env.DYLD_LIBRARY_PATH).toBe([
      path.join(RESOURCES_ROOT, 'native'),
      '/opt/local/lib',
    ].join(':'));
  });
});

describe('native module check result handling', () => {
  it('converts Windows spawn EFTYPE into a diagnostic rather than throwing', () => {
    const nodeExe = 'D:\\TX5DR\\resources\\bin\\win32-x64\\node.exe';
    const error = Object.assign(new Error('spawn EFTYPE'), { code: 'EFTYPE' });
    const result = buildNativeModuleSpawnFailureResult(nodeExe, error);

    expect(result.success).toBe(false);
    expect(result.crashedModule).toBeNull();
    expect(result.timeout).toBe(false);
    expect(result.modules).toEqual([{
      name: 'portable-node-runtime',
      ok: false,
      error: expect.stringContaining('spawn EFTYPE'),
    }]);
    expect(result.modules[0].error).toContain(nodeExe);
    expect(isDegradableNativeModuleCheckFailure(result)).toBe(false);
  });


  it('treats parsed module failures as unsuccessful even when the checker exits cleanly', () => {
    const result = buildNativeModuleCheckExitResult({
      code: 0,
      signal: null,
      lastChecking: null,
      modules: [
        { name: 'serialport', ok: true },
        { name: 'audify', ok: false, error: 'GLIBCXX_3.4.32 not found' },
      ],
    });

    expect(result.success).toBe(false);
    expect(result.crashedModule).toBeNull();
    expect(isDegradableNativeModuleCheckFailure(result)).toBe(false);
  });

  it('allows node-datachannel failures to remain degradable', () => {
    const result = buildNativeModuleCheckExitResult({
      code: 0,
      signal: null,
      lastChecking: null,
      modules: [
        { name: 'audify', ok: true },
        { name: 'node-datachannel', ok: false, error: 'optional transport failed' },
      ],
    });

    expect(result.success).toBe(false);
    expect(isDegradableNativeModuleCheckFailure(result)).toBe(true);
  });

  it('keeps MFSK available when only the optional FT8RS receiver fails', () => {
    const result = buildNativeModuleCheckExitResult({ code: 0, signal: null, lastChecking: null, modules: [
      { name: 'mfsk-native', ok: true }, { name: '@boybook/ft8rs-node', ok: false, error: 'receiver unavailable' },
    ] });
    expect(isDegradableNativeModuleCheckFailure(result)).toBe(true);
    expect(isDegradableNativeModuleCheckFailure({ ...result, modules: [{ name: 'mfsk-native', ok: false }] })).toBe(false);
  });

  it('allows onnxruntime-node to degrade only on Intel macOS (darwin-x64)', () => {
    const result = buildNativeModuleCheckExitResult({
      code: 0,
      signal: null,
      lastChecking: null,
      modules: [
        { name: 'audify', ok: true },
        { name: 'onnxruntime-node', ok: false, error: "Cannot find module '../bin/napi-v6/darwin/x64/onnxruntime_binding.node'" },
      ],
    });

    expect(result.success).toBe(false);
    expect(isDegradableNativeModuleCheckFailure(result, 'darwin', 'x64')).toBe(true);
    expect(isDegradableNativeModuleCheckFailure(result, 'darwin', 'arm64')).toBe(false);
    expect(isDegradableNativeModuleCheckFailure(result, 'win32', 'x64')).toBe(false);
  });
});
