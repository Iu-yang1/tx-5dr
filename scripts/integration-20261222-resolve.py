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
        if path.endswith('.json'):json.loads(out)
        pathlib.Path(path).write_text(out)
        subprocess.check_call(['git','add','--',path])
        applied.append(path)
    print(f'Applied {len(applied)} reviewed path resolutions')
    for path in applied: print('RESOLVED',path)
if __name__=='__main__':run('.')
