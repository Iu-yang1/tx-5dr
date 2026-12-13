# Six-mode codec migration: P0 evidence and acceptance contract

Status: **P2–P8 implemented on PR #23; P9 pending current-head acceptance and release.** No verified physical RF claims.

## Fixed upstream and application baselines

- Application: `Iu-yang1/tx-5dr` `main` at `d684a561bf775a91be276049cd49e9642bcce259` (2026-11-03).
- Rust upstream: `jl1nie/mfsk-core` `v0.17.0` at `999d67a3067d20f7383a33df626fbcd773bce2c8`, pinned TX5DR fork merge `8ce588da3c77178eb0e599236870852bccd5fe6b` (candidate; acceptance pending). Independent golden WAV pin unchanged.
- Legacy reference: `wsjtx-lib@2.2.0` is now a test/development-only dependency in `packages/server/package.json`. Production uses the pinned Rust addon and fails closed if it is absent.
- Desired release: FT8, FT4, Q65 (ten actual submodes), WSPR, MSK144, JTTY; RX and TX for all six. `wsjtx-lib` must not remain a production codec after P9.

## Actual code owners

| Owner | Current restriction | Migration acceptance |
| --- | --- | --- |
| `packages/contracts/src/schema/mode.schema.ts` | FT8 and FT4 slot descriptors; no streaming mode model | New independent digital codec contract; do not expose unimplemented modes to the legacy engine |
| `packages/core/src/clock/SlotScheduler.ts` | `FT4` or `FT8` request, WSJT stages 41/47/49/50 | Preserve FT8/FT4 decision deadlines; use a different scheduler for Q65/WSPR/JTTY/MSK144 |
| `packages/server/src/decode/WSJTXDecodeWorkerCore.ts` | `wsjtx-lib` and per-slot native session | Native Rust worker with explicit lifecycle, isolation and bounded failure cleanup |
| `packages/server/src/decode/WSJTXEncodeWorkQueue.ts` | `wsjtx-lib` FT8/FT4 only, 12.64/6.0 s duration assumptions | Protocol-specific waveform duration without destructive clipping |
| `packages/server/src/decode/WSJTXDecodeProcessPool.ts` | Hardcoded `MODE_SLOT_MS` for FT8 and FT4 | Bounded workers for both streaming and longer slots; no starvation of FT4 |
| `packages/server/src/transmission/DigitalFrameCoordinator.ts` | Slot-bound frame IDs, decision epochs, revision identity | Non-slotted TX leases with the same stale-response and physical PTT protection |
| `packages/server/src/DigitalRadioEngine.ts` | Mode-specific assumptions, FT8/FT4 virtual dial path | Capability gating and actual RF/audio frequency invariants |
| `packages/server/src/audio/AudioStreamManager.ts` | Existing shared capture and playback | Preserve present audio devices; add streaming buffers with explicit resampling and sample timestamps |

## Verified protocol boundary

The `mfsk-ffi` v0.16.1 header provides `mfsk_decoder_*` for slotted modes, `mfsk_jtty_*` and `mfsk_msk144_*` for non-slotted modes, plus separate encoding and synthesis calls. JTTY cannot be forced through the slotted API; the JTTY upstream analysis describes a variable-frame continuous mode. Modes compiled into the native library are **not** equal to operational capabilities in TX-5DR.

Exact Q65 names in mfsk-core are `Q65-15A`, `Q65-30A`, `Q65-60A` through `Q65-60E`, `Q65-120D/E`, and `Q65-300A`. FT8 early-prefix handling is not equivalent to every legacy 41/47/49/50 checkpoint; a silent remap is forbidden.

## Resolved package licensing audit

The root package metadata now declares `GPL-3.0-only` consistently with the existing repository `LICENSE` and the pinned `mfsk-core v0.16.1`. This metadata fix does not alter ownership or imply that unrelated third-party components share the same copyright holder.

## P0–P9 simulated acceptance gates

1. P0: reproducible protocol vector sources, source SHA, legacy dependency inventory, and license audit.
2. P1: schema and runtime capability checks; fake clock / stream tests; zero ability to TX if capability is unproven.
3. P2: native Node-API loaded from real packaged binaries for each target; encoder/decoder tests and crash isolation.
4. P3: FT8/FT4 live-stage recall and next-slot deadline parity against `wsjtx-lib` golden recordings.
5. P4: Q65 B60/C60 and other ten supported submodes, averaging/AP/EME drift, TX/RX and QSO.
6. P5: WSPR 120 s, decode/encode, false spots, power/compound-call handling, beacon disabled by default.
7. P6: MSK144 streaming 72 ms normal/short frames, missed ping and cancellation/interrupts.
8. P7: JTTY growing/complete/expired/reception-ended, 1–16 frame roundtrip, 2026-era WSJT-X compatibility.
9. P8: complete UI, i18n (zh/en/ja), logbook, virtual radio, all mode-specific TX safety.
10. P9: no `wsjtx-lib` in published runtime tree, CI green, real packaged native module loading and download artifacts.

Physical radio testing is **not** a release gate per operator instruction. Mock tests cannot establish RF emissions, hardware PTT latency, OS device compatibility or verified live EME performance; those remain unverified user-side checks.

### Test evidence required before claiming finished

Use deterministic AWGN, Watterson fading, controlled Doppler/drift, noise-only false-alarm tests, multi-station interference, cross-decoder TX vectors, cancellation and 10,000 cycle durability. The proposed weak-signal target is no more than 0.5 dB degradation of 50% decode threshold with confidence intervals, rather than assuming parity from a few WAV examples. Store machine-readable scores and reject out-of-budget regressions.

Until P9 passes, `mfsk-native` is experimental; no automatic fallback or silent protocol substitution is allowed in the released path.

## Normal radio workspace integration (PR #23)

The existing `RadioControl` mode selector is the only primary mode entry point. Selecting Q65, WSPR, MSK144 or JTTY retains the existing radio control and spectrum surface and switches the native-family resource plan in `EngineLifecycle`. No stand-alone About-page receiver console or extra MFSK mode menu is required.

- Existing **left RX pane**: decoded AF messages, UTC, SNR/frequency diagnostics, Q65 actual submode, AP and EME delay/averaging controls and local-only WSPR spots.
- Existing **right operator pane**: operator selection, manual TX message and independently selectable TX AF carrier, Q65 and MSK144 T/R parity, 5/10/15/30 s MSK144 periods, explicit WSPR beacon consent, and manual QSO confirmation. JTTY incremental revisions replace earlier versions of the same message in display.
- FT8/FT4 retain their original RX timeline, operator automation and legacy slot decisions. In native modes, obsolete FT8 automation cards are hidden rather than being allowed to key the wrong protocol.
- RF is **not automatically armed** by selecting a mode, connecting a rig or receiving AF. An operator with `RadioControl` permission must explicitly acknowledge their station, frequency and PTT readiness in the existing right pane. A per-process, ten-minute approval is bound to the physical radio connection generation, current native mode and receiver session generation. A mode change, engine stop, receiver restart or reconnect invalidates it; disarm requests interrupt a currently held native digital PTT lease.
- The host continues to own actual PTT through `PhysicalTxCoordinator`. No successful QSO is inferred from decode events; the operator explicitly logs a completed exchange. WSPR spots are not QSOs.
- MSK144 TX is fixed at 1500 Hz AF by the upstream synthesizer, independently of tunable RX AF. It supports standard 72 ms frames; experimental MSK40 shorthand and adaptive RX equalization require the separately pinned DSP fork, with independent validation outstanding; unmodified upstream does not implement them.
- Native RX configuration is validated before stopping an active receiver. The asynchronous startup waiter is bound to its receiver generation; timeout or acknowledgment from an older generation must never stop or validate a replacement session.
- Post-demodulated AF ingress has two independent backpressure boundaries: pending resample callbacks (at most eight and at most one second of normalized 12 kHz samples) and pending native worker messages. A streaming gap fails closed rather than joining non-contiguous samples. A slotted-mode gap increments dropped-chunk statistics and the incomplete UTC window is rejected.
- Child spawn and IPC write failures must transition native RX into stopped/fault state without escaping a radio audio callback or UTC polling timer. Explicit JTTY stop still flushes accepted AF before a terminal update.

## Decoder and encoder quick-setting ownership (PR #46)

The toolbar popover beside the antenna tuner is a **view of existing settings
owners**, not an alternative codec or CAT controller. It edits FT8/FT4 decode
windows and their currently shared decode depth through the guarded
`/settings/decode-windows` API. The server continues to own persistence and
slot-scheduler reconfiguration; read-before-write merging avoids replacing the
other mode's latest window strategy during ordinary edits.

For Q65, WSPR, MSK144 and JTTY the existing browser-side versioned native
preferences remain the receiver setting source. Both the system-settings panel
and toolbar project the same entries and announce local changes through
`tx5dr:decode-preferences-changed`; the native RX synchronizer submits valid
mode-specific configuration to the existing receiver API. Only supported
parameters appear: JTTY is continuous, MSK144 shorthand/equalizer need both
callsigns, Q65 selects genuine submodes, and WSPR waveform/timing are fixed by
the codec.

Q65 TX-first parity, MSK144 TX-first parity and period, and supported TX AF
frequency now live in that same per-mode browser preference. The operator
pane projects these values for the **next user-triggered transmission**.
They do not arm RF, start PTT, submit a transmission, or reconfigure RX merely
because a TX-only field changed. The receiver fingerprint deliberately excludes
these TX-only preferences. Server transmit admission and connection-generation
safety checks are unchanged.

This is **supported-backend control parity**, not a claim of full WSJT-X
feature parity: native decoder worker algorithms, FT8 multithreading/AP knobs,
and physical MSK144 shorthand transmission are not exposed by this UI.
Cross-browser preference synchronization is not provided; mode settings remain
scoped to the browser's established preference storage.

## Evidence and remaining release limits

- [PR #23 integration branch](https://github.com/Iu-yang1/tx-5dr/pull/23) must pass *all mandatory* tests on one unchanged head SHA before `main` is updated.
- [P9 native matrix](https://github.com/Iu-yang1/tx-5dr/actions/workflows/mfsk-native-acceptance.yml) validates the pinned addon on five OS/CPU targets, independent WSJT-X recordings and compiled runtime loading.
- [Reference sensitivity](https://github.com/Iu-yang1/tx-5dr/actions/workflows/mfsk-sensitivity.yml) enforces paired FT8/FT4 AWGN 50% decode degradation no worse than +0.5 dB (including 95% paired-bootstrap upper bound); exploratory Watterson-like 1/10/30 Hz and 0/10/20 Hz/s Doppler runs record separate per-SNR reference recoveries and false detections and are not a calibrated fading-equipment claim.
- Distribution checks for Electron, Linux server and Docker must verify the compiled Rust addon is installed; `wsjtx-lib` is not a production runtime dependency.
- Native physical transceiver output, audio-interface timing, hardware PTT latency and actual on-air QSO quality are untested on CI and must be described as such. A successful virtual-radio release gate is not a hardware certification.

## Automated P9 CI watch

A [default-branch GitHub Actions watcher](https://github.com/Iu-yang1/tx-5dr/actions/workflows/tx5dr-p9-half-hour-watch.yml) is scheduled at minutes 00 and 30, plus manual workflow dispatch. GitHub scheduled execution is best effort; it may be delayed.

The watcher inspects only PR #23 `integration/mfsk-six-mode-p0-p9` and the matching **current HEAD or up-to-date synthetic merge SHA**, never accepts previous commits' successes, and requires all eight validation workflows. The five native CI platform jobs, independent native `server-runtime` replay and all five Electron desktop platforms must succeed, not be skipped or cancelled. GitHub-hosted infrastructure failures at checkout or Node/Rust setup may be retried **once**. Deterministic decoder, security and frontend failures must be fixed in source code; the watcher creates an actionable GitHub issue and does **not** weaken test gates.

Once the full matrix is green the watcher can mark the PR ready and attempt to merge under the repository's normal branch protection, using an exact head-SHA assertion. A successful merge initiates Electron, Linux Server, Docker and Android Runtime **nightly** build workflows explicitly because ordinary `GITHUB_TOKEN` pushes do not automatically trigger chained GitHub Actions workflows. Nightly build artifacts are *not* an official versioned release. The watcher is a CI controller, not an autonomous AI coder: source defects still require a real corrective PR commit. Physical RF characterization remains outside CI evidence.

## 0.15.1 migration guard (2026-11-04)

The upstream 0.15.1 release improves FT8 real-recording recall, time-offset reporting/subtraction, fine-sync deduplication, blind CQ AP and bit metrics. Upstream explicitly retains the MSK40 shorthand TX/RX and adaptive MSK144 receive equalization as unported functionality; the release upgrade alone **does not** complete those TX-5DR P9 requirements. The legacy golden WAV corpus is intentionally fixed at the previous source SHA, while the native codec version is advanced. Four-mode reference interoperability via wsjtx-lib remains a **test-only** dependency, and this change is not proof of five-platform runtime packaging or full fading-channel 50% decode thresholds.


## Cross-repository fork DSP ownership (2026-11-04)

DSP source of truth for TX-5DR MSK40 short-message RX/TX and guarded MSK144 adaptive phase equalization is `Iu-yang1/mfsk-core-tx5dr` at commit `9b48880d730988d2b0b526a918565368743a146a`, consumed using an exact Cargo git rev. The historical `packages/mfsk-native/src/msk40.rs` experimental duplicate is removed; the Node-API adapter is transport only. This git rev describes an **unaccepted fork draft**, not a verified public release; update only after independent CI and golden reference testing. The automatic upstream-release updater intentionally rejects changing the crate's semver without first reconciling and verifying the fork.


### Guarded live RX controls

`POST /mfsk/live/start` accepts an optional `msk144Rx` object for MSK144 only, e.g. `{"dxCall":"K2ABC","myCall":"K1ABC","shorthand":true,"adaptiveEqualizer":true}`. Omission disables both features; shorthand is rejected unless both call identities are known. These parameters belong to the isolated receive child and do not grant transmit/PTT authorization. On session restart/reset training is cleared and the validated configuration is re-applied. `equalizerStatus()` is exposed through the native session for diagnostics. The experimental MSK40 known-call receiver must pass independent off-air/golden sensitivity tests before claiming production parity.


## mfsk-core 0.16.1 + TX5DR fork merge (2026-11-16)

- Upstream exact main SHA: `df4bb0b349917352c220a442d84bf4661281367f`.
- TX5DR merge (two parents) exact SHA: `4d1d15835bd35327e20aad3ea4eee3dd98cb2997`.
  Common ancestor: `d68de35f52e693d572188420f69da7b6583bd88b`.
- Git three-way analysis imported 402 paths changed only upstream and preserved nine
  TX5DR-specific paths (including MSK40 burst acquisition, adaptive MSK144
  equalizer and receiver-hash learning); zero concurrent-path conflicts.
- Upstream additions include WSPR `wsprd` compatibility scanning/output,
  JT9/FT4 changes, waveform generation refinements and newly added regression
  fixtures. These do not imply BER/weak-signal gains without measurement.
- TX5DR must resolve this immutable fork commit, **not** an upstream Git
  commit or a floating `main` branch. Manifest version, Node-API codec
  identity, server readiness probes, six-mode acceptance, packaging and
  golden WAV tests must all agree on the identical SHA.
- Offline compilation and controlled-fading or independent-reference tests
  prove simulation only; no claims of real RF measurements.

## mfsk-core 0.17.0 candidate (2026-12-10)
Full two-parent source merge preserves MSK40, adaptive equalizer and callsign collision handling. The production desktop build must compile this exact revision and pass the existing independent six-mode tests; no RF or platform acceptance is implied by the source merge.

## Native frame tuning (post-v1.0.9)

Maximum FT8 uses the pinned native A/B/full-period checkpoint timings (11.82/13.55/15 s), rather than submitting five overlapping requests. Full-period audio completes the prefix session; shorter legacy/custom final windows retain whole-frame decoding. FT4 maximum avoids the truncated first window and keeps a complete-signal early attempt and full period. AP CQ-only uses the codec's call-independent CQ hypothesis. Explicit Full selects a real RX-cycle FT8/FT4 QSO context where available, otherwise CQ-only; no fabricated target. Default conservatism remains, but Deep and explicit AP policies are not subject to the old slow-decode suppression. Diagnostics project the last successfully configured native frame and observed Rayon pool size, not instantaneous CPU utilization.

Q65 advanced channel settings expose drift bins and Gaussian/Lorentzian B90×Ts. The pinned core's averaged path does not use these settings; explicitly selecting non-averaged drift/fading prioritizes that search over AP-list (which otherwise wins). WSPR exposes Fano budget, candidate limit, reference OSD depth and pass count; its AF window remains protocol-specific. MSK144 depth reaches the native streaming constructor. JTTY retains unlimited default ladder and all side channels, with optional centre-channel tolerance, raw-first, sequential subtraction and residual carry. No RF control changes.

### One-time maximum preset upgrade

The first configuration load after upgrading from v1.0.9 applies maximum receive presets across all six modes and saves `nativeDecoderMaximumMigrationV1: true` with the migrated settings. The marker is a permanent migration ID, not the running version. Later starts/releases must not reset a user's saved choices. FT8/FT4 use Deep/full AP and four threads; Q65 uses Deep/averaging/64 candidates (native thresholds, no assumed EME/fading/drift); WSPR uses explicit high-effort search (100000 Fano cycles/bit, 1000 candidates, OSD 5, 3 passes); MSK144 enables Deep and context-dependent equalizer/shorthand; JTTY keeps all native ladder rungs and uses raw-first plus residual carry with parallel search. These are high-effort profiles, not measured sensitivity optima. RF centre frequency, T/R period, callsigns and TX parameters remain unchanged. The native settings revision increments once to invalidate stale browser edits.

## Optional FT8 receive engine

`decodeWindowSettings.ft8Decoder` selects `mfsk-native` (default) or `ft8rs` with an upstream receive profile. The scheduler snapshots the selection at the first window; ordinary FT8 stages are dispatched to the selected engine and never silently substituted. Explicit legacy retry/EME requests remain on the MFSK worker path. FT4, Q65, WSPR, MSK144 and JTTY keep their existing MFSK runtimes. The upstream `@boybook/ft8rs-node` 0.1.1 API is receive-only, so both FT8 choices retain MFSK transmit, existing waveform/preflight validation and physical frame admission. The shared FT8 parser and SlotPack/QSO pipeline consume normalized received messages; streamed ft8rs progress does not complete a window or double-count its final batch. Native MFSK and ft8rs hash memories are distinct; no unverified text is injected as native hash evidence. Preserve MFSK-specific search settings when choosing ft8rs. Packaging, dependency lockfile, frontend migration and complete CI remain pending in the integration branch.

### Two-tier FT8RS policy

The public FT8RS receiver exposes only Maximum (default: Hybrid, depth 3, SIC enabled, N41/N47/N50) and Minimum (WSJT-X, depth 1, N50 only). Legacy non-WSJT-X profile values resolve to Maximum; MFSK remains the default receiver until explicitly selected. FT8RS tiers override the effective RX timing and depth without mutating stored MFSK preferences. All TX remains MFSK. Actual sensitivity/CPU superiority is an acceptance-test question, not a measured result.
