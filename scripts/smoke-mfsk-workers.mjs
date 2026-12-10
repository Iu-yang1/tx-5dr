import { fork, execFileSync } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';

export async function verifyPackagedMfskWorkers(appRoot, nodeBin, env) {
  const dist = path.join(appRoot, 'packages/server/dist');
  const fixtures = [
    { mode: 'FT8', text: 'CQ K1ABC FN42' },
    { mode: 'FT4', text: 'CQ K1ABC FN42' },
    { mode: 'WSPR', text: 'K1ABC FN42 37' },
    { mode: 'Q65', q65Submode: 'Q65-60B', text: 'CQ K1ABC FN42' },
    { mode: 'MSK144', text: 'K1ABC K2ABC -10', mskPeriodSeconds: 5 },
    { mode: 'JTTY', text: 'CQ K1ABC CQ' },
  ];
  const probe = (kind, command, verify) => new Promise((resolve, reject) => {
    const worker = fork(path.join(dist, `mfsk-${kind}-worker.js`), [], {
      execPath: nodeBin, execArgv: [], cwd: dist, env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], serialization: 'advanced', windowsHide: true,
    });
    let stderr = ''; let settled = false; let acknowledged = false;
    let ackTimer;
    worker.stdout.resume(); worker.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
    const finish = error => {
      if (settled) return; settled = true; clearTimeout(timer); clearTimeout(ackTimer);
      if (worker.connected) worker.disconnect();
      if ((error || kind !== 'tx') && worker.exitCode === null) worker.kill();
      error ? reject(error) : resolve();
    };
    const timer = setTimeout(() => finish(new Error(`MFSK ${kind} IPC timeout: ${stderr}`)), 30000);
    worker.once('error', finish);
    // Explicit IPC disconnect can suppress ChildProcess 'close' on Node 22.
    // The worker cannot exit successfully until acknowledgement, so 'exit' is authoritative.
    worker.once('exit', (code, signal) => {
      if (kind === 'tx' && acknowledged && code === 0 && signal === null) finish();
      else finish(new Error(`MFSK ${kind} exited before successful acknowledgement: ${code ?? signal} ${stderr}`));
    });
    worker.on('message', result => {
      try {
        verify(result);
        if (kind !== 'tx') { finish(); return; }
        // Deliberately defer acknowledgement beyond the former 10 ms exit
        // timer. The actual packaged worker must stay alive until we disconnect.
        ackTimer = setTimeout(() => {
          if (!worker.connected || worker.exitCode !== null) {
            finish(new Error('Native TX worker exited before parent acknowledgement'));
            return;
          }
          acknowledged = true;
          worker.disconnect();
        }, 75);
      } catch (err) { finish(err); }
    });
    worker.send(command, error => { if (error) finish(error); });
  });
  for (const fixture of fixtures) {
    const input = { ...fixture, audioFrequencyHz: 1500, noiseAmplitude: 0 };
    const decoded = JSON.parse(execFileSync(nodeBin, [path.join(dist, 'mfsk-sim-worker.js'), JSON.stringify(input)], {
      cwd: dist, env, encoding: 'utf8', timeout: 120000,
    }));
    assert.equal(decoded.mode, input.mode);
    assert.equal(decoded.messageRecovered, true, input.mode + ': ' + JSON.stringify(decoded));
    assert.equal(decoded.physicalTxEnabled, false);
    assert.equal(decoded.simulationOnly, true);
    assert.equal(decoded.sampleRate, 12000);
    await probe('live', { cmd: 'start', generation: 1, config: {
      sessionId: 'package-smoke', mode: input.mode, audioFrequencyHz: 1500,
      ...(input.q65Submode ? { q65Submode: input.q65Submode } : {}),
    } }, result => {
      assert.equal(result.type, 'started', JSON.stringify(result));
      assert.equal(result.generation, 1);
    });
    await probe('tx', input, result => {
      assert.equal(result.type, 'waveform', JSON.stringify(result));
      assert.equal(result.sampleRate, 12000);
      assert.equal(result.canonicalText, decoded.canonicalText);
      assert(Buffer.isBuffer(result.data) && result.data.length > 0 && result.data.length % 4 === 0);
      if (input.mode === 'WSPR') assert.equal(result.data.length, 1_327_104 * 4, 'WSPR PCM was truncated');
    });
    process.stdout.write('Packaged MFSK ' + input.mode + ' live/TX/simulation verified (no physical radio).\n');
  }
}
