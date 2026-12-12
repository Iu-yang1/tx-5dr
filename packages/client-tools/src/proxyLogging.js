import fs from 'node:fs';
import path from 'node:path';

const MAX_LOG_BYTES = 10 * 1024 * 1024;

function formatLogArgs(args) {
  return args.map(arg => {
    if (arg instanceof Error) return arg.stack || arg.message;
    if (typeof arg === 'object' && arg !== null) {
      try { return JSON.stringify(arg); } catch { return String(arg); }
    }
    return String(arg);
  }).join(' ');
}

/** Three bounded files including the active file. Never report a log error via console. */
export function createFileLogWriter(logFile, maxBytes = MAX_LOG_BYTES) {
  return (level, args) => {
    if (!logFile) return;
    try {
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      const record = Buffer.from(`[${new Date().toISOString()}] [${level.padEnd(5)}] ${formatLogArgs(args)}\n`);
      const bytes = record.length > maxBytes
        ? Buffer.concat([record.subarray(0, maxBytes - 1), Buffer.from('\n')])
        : record;
      const size = fs.statSync(logFile, { throwIfNoEntry: false })?.size ?? 0;
      if (size + bytes.length > maxBytes && size > 0) {
        fs.rmSync(logFile + '.2', { force: true });
        if (fs.existsSync(logFile + '.1')) fs.renameSync(logFile + '.1', logFile + '.2');
        // A legacy unbounded file must not become an unbounded archive.
        if (size > maxBytes) fs.truncateSync(logFile, maxBytes);
        fs.renameSync(logFile, logFile + '.1');
      }
      fs.appendFileSync(logFile, bytes);
    } catch {
      // Disk errors must never re-enter the console or fatal-error handler.
    }
  };
}

/** Keep file logging alive even when the inherited pipe has gone away. */
export function installProxyConsoleLogger(writeFileLog, target, stdout, stderr) {
  const failed = new Set();
  for (const stream of [stdout, stderr]) {
    stream.on('error', () => { failed.add(stream); });
  }
  const methods = { log: 'INFO', info: 'INFO', warn: 'WARN', error: 'ERROR', debug: 'DEBUG' };
  for (const [method, level] of Object.entries(methods)) {
    const original = target[method].bind(target);
    const stream = method === 'warn' || method === 'error' ? stderr : stdout;
    target[method] = (...args) => {
      writeFileLog(level, args);
      if (failed.has(stream) || !stream.writable) return;
      try {
        original(...args);
      } catch {
        failed.add(stream);
      }
    };
  }
}
