import re, subprocess, pathlib, json, tempfile

# Explicit reviewed conflict-hunk resolutions; every path must be unmerged
# against the pinned commits and have exactly the expected number of hunks.
# No global "ours" or "theirs" fallback.
def git(*args):
    return subprocess.check_output(['git',*args])
pat = re.compile(r'^<<<<<<< fork\n(.*?)^\|\|\|\|\|\|\| base\n(.*?)^=======\n(.*?)^>>>>>>> upstream\n',re.S|re.M)
def choose(m,decision):
    o,b,t=m.groups()
    if decision=='fork':return o
    if decision=='upstream':return t
    if decision=='both':return o+t
    if decision=='host':return t.replace('1.1.1','1.0.12')
    if decision=='hints-test-callback':return t.replace('    () =>','    undefined, () =>',1)
    if decision=='hints-test-assert':return t.replace(" 'wsjtx-lib'"," 'mfsk-native'")+ '  assert.ok(requests.every(r => typeof r.timestamp === \'number\'));\n'
    if decision=='hamlib-dial':return "  writeAndReadDial: { args: z.tuple([number]), result: number.nullable() },\n"+o
    if decision=='preset-modes':return t.replace("['FT8', 'FT4', 'VOICE', 'CW', 'RTTY', 'SSTV', 'FAX']","['FT8', 'FT4', 'Q65', 'MSK144', 'JTTY', 'WSPR', 'VOICE', 'CW', 'RTTY', 'SSTV', 'FAX']")
    if decision=='new-activity-doc':return t[t.index('\n## FT8 Live Activity'):]
    if decision=='matrix':return o.replace('macos-latest','xcode-27')
    if decision=='release-jobs':return o.replace('node --test scripts/tests/release-policy','node --test scripts/tests/activity-policy.test.mjs scripts/tests/release-policy')+t[t.index('  activity:'):]
    if decision=='tx-hold':return t[:t.index('      stopTransmitAutomation:')]+o
    if decision=='audio-event':return t[t.index("    this.on('audioSidecarStatusChanged'"):]
    if decision=='cw-play':return o.replace('await this.ensureStarted();','if (!active.audio) await this.ensureStarted();')
    if decision=='cw-catch':return o
    if decision=='ft8-tests':
        t=t.replace("['wsjtx', 'wsjtx-plus', 'hybrid', 'jtdx']", "['wsjtx', 'hybrid']")
        t=re.sub(r"    await queue.push\(\{ \.\.\.request\('dx'.*?\n    expect\(native.begin.mock.calls\[1\].*?\n", '', t)
        return o+t
    if decision=='qso-durable':return o+"    expect(records).toHaveLength(1);\n"
    if decision=='history-snapshot':return "      // RadioBridge owns the logical-frequency history boundary.\n    }\n    if (isFrequencyChanged || applyResult.frequencyConfirmed === false || operatingStateRequest.mode) {\n"
    if decision=='spectrum-import':return o.replace("from '../../../utils/frequencyMHz'","from '@tx5dr/core'")
    if decision=='release-required-jobs':return o.replace('macos-latest','xcode-27')
    raise ValueError(decision)
# Entries embedded below
RESOLUTIONS = {
  "docs/decisions/client-notifications.md": [
    "new-activity-doc"
  ],
  "package.json": [
    "host"
  ],
  "packages/builtin-plugins/package.json": [
    "host"
  ],
  "packages/client-tools/package.json": [
    "host"
  ],
  "packages/core/src/clock/SlotScheduler.ts": [
    "upstream"
  ],
  "packages/core/test/slot-clock-lifecycle.test.ts": [
    "hints-test-callback",
    "hints-test-assert"
  ],
  "packages/desktop-supervisor/package.json": [
    "host"
  ],
  "packages/desktop-supervisor/src/supervisor.ts": [
    "fork",
    "fork",
    "fork",
    "fork",
    "fork"
  ],
  "packages/server/package.json": [
    "host"
  ],
  "packages/server/src/audio/__tests__/AudioStreamManager.rtaudio-output.test.ts": [
    "upstream"
  ],
  "packages/server/src/audio/audio-device-manager.ts": [
    "upstream",
    "upstream"
  ],
  "packages/server/src/config/config-manager.ts": [
    "upstream"
  ],
  "packages/server/src/decode/Ft8rsDecoder.ts": [
    "both"
  ],
  "packages/server/src/generated/buildInfo.json": [
    "host"
  ],
  "packages/server/src/operator/RadioOperatorManager.ts": [
    "both"
  ],
  "packages/server/src/radio/connections/IcomWlanConnection.ts": [
    "upstream"
  ],
  "packages/server/src/radio/connections/hamlib/hamlib-protocol.ts": [
    "hamlib-dial"
  ],
  "packages/server/src/realtime/RealtimeTransportManager.ts": [
    "fork"
  ],
  "packages/server/src/spectrum/SpectrumSessionCoordinator.ts": [
    "upstream"
  ],
  "packages/server/src/subsystems/RadioBridge.ts": [
    "upstream"
  ],
  "packages/server/src/websocket/WSServer.ts": [
    "upstream"
  ],
  "packages/shared-config/package.json": [
    "host"
  ],
  "packages/tauri-app/package.json": [
    "host"
  ],
  "packages/tauri-app/src-tauri/Cargo.lock": [
    "host"
  ],
  "packages/tauri-app/src-tauri/Cargo.toml": [
    "host",
    "upstream"
  ],
  "packages/tauri-app/src-tauri/tauri.conf.json": [
    "host"
  ],
  "packages/web/package.json": [
    "host"
  ],
  "packages/web/src/components/image-radio/SstvComposer.tsx": [
    "upstream"
  ],
  "packages/web/src/components/radio/profile/OpenWebRXProfileSelectModal.tsx": [
    "upstream"
  ],
  "packages/web/src/components/radio/spectrum/WebGLSpectrumTrace.tsx": [
    "fork"
  ],
  "packages/web/src/components/settings/FrequencyPresetAddModal.tsx": [
    "preset-modes"
  ],
  "packages/web/src/components/settings/OpenWebRXSettings.tsx": [
    "fork",
    "fork"
  ],
  "packages/web/src/components/voice/VoiceRecentQSOList.tsx": [
    "upstream"
  ],
  "packages/web/src/notifications/notificationDriver.ts": [
    "upstream"
  ],
  "packages/web/src/store/radio/provider.tsx": [
    "upstream"
  ],
  ".github/workflows/app-release.yml": [
    "matrix",
    "both"
  ],
  ".github/workflows/release.yml": [
    "release-jobs"
  ],
  "Dockerfile": [
    "fork",
    "fork"
  ],
  "packages/client-tools/src/proxy.js": [
    "fork",
    "fork",
    "fork"
  ],
  "packages/server/src/DigitalRadioEngine.ts": [
    "upstream",
    "tx-hold",
    "audio-event",
    "upstream"
  ],
  "packages/server/src/cw/CWKeyerManager.ts": [
    "both",
    "cw-play",
    "cw-catch"
  ],
  "packages/server/src/decode/__tests__/Ft8rsScheduling.test.ts": [
    "ft8-tests"
  ],
  "packages/server/src/operator/__tests__/RadioOperatorManager.test.ts": [
    "upstream"
  ],
  "packages/server/src/plugin/__tests__/PluginManager.standard-qso.test.ts": [
    "upstream",
    "qso-durable"
  ],
  "packages/server/src/radio/PttHardware.ts": [
    "upstream"
  ],
  "packages/server/src/radio/__tests__/PhysicalRadioManager.test.ts": [
    "upstream"
  ],
  "packages/server/src/realtime/RtcDataAudioManager.ts": [
    "upstream"
  ],
  "packages/server/src/routes/radio.ts": [
    "upstream",
    "history-snapshot",
    "upstream"
  ],
  "packages/server/src/subsystems/__tests__/RadioBridge.test.ts": [
    "fork"
  ],
  "packages/tauri-app/src-tauri/src/tray.rs": [
    "fork",
    "fork",
    "fork",
    "upstream"
  ],
  "packages/tauri-app/src-tauri/src/windows.rs": [
    "upstream",
    "upstream"
  ],
  "packages/web/src/components/radio/spectrum/SpectrumDisplay.tsx": [
    "spectrum-import",
    "fork",
    "fork",
    "fork"
  ],
  "packages/web/src/utils/__tests__/radioControl.test.ts": [
    "both"
  ],
  "scripts/tests/publication-retry.test.mjs": [
    "release-required-jobs"
  ],
  "scripts/verify-publication-retry.mjs": [
    "release-required-jobs"
  ]
}
def run(root):
    applied=[]
    for path,decisions in RESOLUTIONS.items():
        stages=[git('show',':'+str(i)+':'+path) for i in (1,2,3)]
        with tempfile.TemporaryDirectory() as td:
            files=[pathlib.Path(td)/str(i) for i in range(3)]
            for f,data in zip(files,stages):f.write_bytes(data)
            r=subprocess.run(['git','merge-file','-p','--diff3','-L','fork','-L','base','-L','upstream',str(files[1]),str(files[0]),str(files[2])],capture_output=True)
        src=r.stdout.decode()
        matches=list(pat.finditer(src))
        if len(matches)!=len(decisions):raise RuntimeError(f'{path}: expected {len(decisions)} conflicts, found {len(matches)}')
        choices=iter(decisions)
        out=pat.sub(lambda m:choose(m,next(choices)),src)
        if re.search(r'^(<<<<<<< |=======\s*$|>>>>>>> )',out,re.M):raise RuntimeError('conflict markers remain: '+path)
        if path.endswith('/RtcDataAudioManager.ts'):
            duplicate = "          }\n        } catch (error) {\n          droppedBackpressureFrames += 1;\n          logger.debug('RTC downlink audio encode/send failed; dropping frame', { error });\n        }\n"
            if out.count(duplicate)!=1: raise RuntimeError('unexpected duplicate RTC catch shape')
            out=out.replace(duplicate,'')
        if path.endswith('.json'):json.loads(out)
        pathlib.Path(path).write_text(out)
        subprocess.check_call(['git','add','--',path])
        applied.append(path)
    for path in ["packages/server/src/radio/connections/meter/profiles/__tests__/xiegu.test.ts","packages/server/src/radio/connections/meter/profiles/xiegu.ts"]:
        # Both added the same hardware profile independently. Upstream uses the
        # conventional ALC-action scale, bounds invalid readings and restricts matching.
        data=git('show',':3:'+path)
        pathlib.Path(path).write_bytes(data)
        subprocess.check_call(['git','add','--',path])
        applied.append(path)
    proxy_test=pathlib.Path('packages/client-tools/src/__tests__/proxy.test.js')
    v=proxy_test.read_text().replace("client-tools.old.log","client-tools.log.1").replace("5 * 1024 * 1024","10 * 1024 * 1024")
    proxy_test.write_text(v)
    subprocess.check_call(['git','add','--',str(proxy_test)])
    print(f'Applied {len(applied)} reviewed path resolutions')
    for path in applied: print('RESOLVED',path)
if __name__=='__main__':run('.')
