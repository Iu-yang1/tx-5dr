import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFileLogWriter, installProxyConsoleLogger } from '../proxyLogging.js';

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('client-tools file logging', () => {
  it('bounds active and rotated files even when migrating an oversized legacy log', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx5dr-proxy-log-'));
    dirs.push(dir);
    const log = path.join(dir, 'client-tools.log');
    fs.writeFileSync(log, Buffer.alloc(2048));
    const write = createFileLogWriter(log, 256);
    write('ERROR', ['legacy migration']);
    expect(fs.statSync(log + '.1').size).toBe(256);
    for (let index = 0; index < 30; index++) write('ERROR', ['x'.repeat(200)]);
    expect(fs.readdirSync(dir).sort()).toEqual(['client-tools.log', 'client-tools.log.1', 'client-tools.log.2']);
    for (const file of fs.readdirSync(dir)) expect(fs.statSync(path.join(dir, file)).size).toBeLessThanOrEqual(256);
    expect(fs.readFileSync(log, 'utf8')).toContain('[ERROR]');
  });

  it('logs once per call when a console pipe throws or emits EPIPE', () => {
    const stdout = Object.assign(new EventEmitter(), { writable: true });
    const stderr = Object.assign(new EventEmitter(), { writable: true });
    const brokenWrite = vi.fn(() => { throw Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }); });
    const goodWrite = vi.fn();
    const target = { log: goodWrite, info: goodWrite, warn: brokenWrite, error: brokenWrite, debug: goodWrite };
    const file = vi.fn();
    installProxyConsoleLogger(file, target, stdout, stderr);
    target.error('first');
    target.warn('second');
    expect(brokenWrite).toHaveBeenCalledTimes(1);
    stderr.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    stdout.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    target.log('third');
    expect(goodWrite).not.toHaveBeenCalled();
    expect(file.mock.calls).toEqual([['ERROR', ['first']], ['WARN', ['second']], ['INFO', ['third']]]);
  });
});
