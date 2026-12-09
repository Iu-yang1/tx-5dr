import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function verifyPackagedMfskWorkers(appRoot, nodeBin, env) {
  const dist = path.join(appRoot, 'packages/server/dist');
  const input = { mode: 'FT8', text: 'CQ K1ABC FN42', audioFrequencyHz: 1500, noiseAmplitude: 0 };
  const probe = (kind, command, verify) => new Promise((resolve, reject) => {
    const worker = spawn(nodeBin, [path.join(dist, `mfsk-${kind}-worker.js`)], {
      cwd: dist, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], serialization: 'advanced', windowsHide: true,
    });
    let stderr = ''; let settled = false;
    worker.stdout.resume(); worker.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
    const finish = error => {
      if (settled) return; settled = true; clearTimeout(timer);
      if (worker.connected) worker.disconnect();
      if (worker.exitCode === null) worker.kill();
      error ? reject(error) : resolve();
    };
    const timer = setTimeout(() => finish(new Error(`MFSK ${kind} IPC timeout: ${stderr}`)), 30000);
    worker.once('error', finish);
    worker.once('exit', code => finish(new Error(`MFSK ${kind} exited before response: ${code} ${stderr}`)));
    worker.on('message', result => { try { verify(result); finish(); } catch (err) { finish(err); } });
    worker.send(command, error => { if (error) finish(error); });
  });
  await probe('live', { cmd: 'start', generation: 1, config: { sessionId: 'package-smoke', mode: 'FT8', audioFrequencyHz: 1500 } }, result => {
    assert.equal(result.type, 'started'); assert.equal(result.generation, 1);
  });
  await probe('tx', input, result => {
    assert.equal(result.type, 'waveform'); assert.equal(result.sampleRate, 12000); assert.equal(result.canonicalText, input.text);
    assert(Buffer.isBuffer(result.data) && result.data.length > 0 && result.data.length % 4 === 0);
  });
  const decoded = JSON.parse(execFileSync(nodeBin, [path.join(dist, 'mfsk-sim-worker.js'), JSON.stringify(input)], { cwd: dist, env, encoding: 'utf8', timeout: 120000 }));
  assert.equal(decoded.messageRecovered, true); assert.equal(decoded.physicalTxEnabled, false); assert.equal(decoded.sampleRate, 12000);
  process.stdout.write('Packaged MFSK live, TX and simulation workers verified (no physical radio).\\n');
}
