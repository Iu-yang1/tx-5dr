# Tauri v2 integration staging — 2026-12-09

This is an isolated source reconciliation work branch, not a buildable or releasable candidate. It preserves integration PR #81 and does not assert upstream merge ancestry.

- Fork parent: `47fbf89a443cccf6a77ad377e98a9ddbfb92fd53`
- Upstream pin: `ab13a1758311f7c80ae39fb176d4b9781bcb17f2`
- Common ancestor: `1567446b103b69ae34f9bae7cc7a6faeeaf802b6`
- One-sided upstream path changes staged: 419 (including 85 files under the Tauri and supervisor workspaces)
- Both-side path changes pending semantic reconciliation: 96
- Policy-held paths: 13

Every staged file was selected by matching the fork's mode and object ID against the common ancestor. Fork-only changes were retained. This classification is not a Git text-merge conflict count: identical individual file content does not prove cross-file compatibility, and renames require explicit reconciliation. Neither upstream ancestry nor a successful build is claimed.

## Remaining both-side paths

- `.yarnrc.yml`
- `Dockerfile`
- `docs/README.md`
- `docs/architecture/server-startup.md`
- `docs/plugin-system.md`
- `electron-builder.config.cjs`
- `package.json`
- `packages/builtin-plugins/package.json`
- `packages/builtin-plugins/src/wavelog-sync/provider.test.ts`
- `packages/client-tools/package.json`
- `packages/client-tools/src/proxy.js`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/schema/diagnostics.schema.ts`
- `packages/contracts/src/schema/plugin.schema.ts`
- `packages/contracts/src/schema/websocket.schema.ts`
- `packages/core/src/api.ts`
- `packages/core/src/clock/SlotScheduler.ts`
- `packages/electron-main/package.json`
- `packages/electron-main/src/__tests__/nativeRuntime.test.ts`
- `packages/electron-main/src/main.ts`
- `packages/electron-main/src/nativeRuntime.ts`
- `packages/electron-main/src/utils/logger.ts`
- `packages/electron-preload/package.json`
- `packages/electron-preload/src/preload.ts`
- `packages/plugin-api/src/ft8/StandardQSOPluginRuntime.ts`
- `packages/server/package.json`
- `packages/server/src/DigitalRadioEngine.ts`
- `packages/server/src/__tests__/server-logbook-startup-isolation.test.ts`
- `packages/server/src/audio/AudioMixer.ts`
- `packages/server/src/config/config-manager.ts`
- `packages/server/src/decode/WSJTXDecodeWorkerCore.ts`
- `packages/server/src/decode/__tests__/WSJTXDecodeProcessPool.lifecycle.test.ts`
- `packages/server/src/diagnostics/DiagnosticLogUploadService.ts`
- `packages/server/src/diagnostics/__tests__/DiagnosticLogUploadService.test.ts`
- `packages/server/src/generated/buildInfo.json`
- `packages/server/src/operator/RadioOperatorManager.ts`
- `packages/server/src/operator/__tests__/RadioOperatorManager.test.ts`
- `packages/server/src/plugin/DecisionOrchestrator.ts`
- `packages/server/src/plugin/PluginManager.ts`
- `packages/server/src/plugin/__tests__/LogbookSyncHost.test.ts`
- `packages/server/src/plugin/__tests__/PluginManager.standard-qso.test.ts`
- `packages/server/src/radio/TuneToneController.ts`
- `packages/server/src/radio/__tests__/TuneToneController.test.ts`
- `packages/server/src/radio/connections/IRadioConnection.ts`
- `packages/server/src/radio/connections/hamlib/HamlibRuntime.ts`
- `packages/server/src/radio/connections/hamlib/ProcessHamlibTransport.ts`
- `packages/server/src/routes/__tests__/diagnostics.auth.test.ts`
- `packages/server/src/scripts/__tests__/check-native-modules.test.ts`
- `packages/server/src/scripts/check-native-modules.ts`
- `packages/server/src/server.ts`
- `packages/server/src/slot/SlotPackManager.ts`
- `packages/server/src/spectrum/SpectrumSessionCoordinator.ts`
- `packages/server/src/subsystems/ClockCoordinator.ts`
- `packages/server/src/subsystems/RadioBridge.ts`
- `packages/server/src/subsystems/TransmissionPipeline.ts`
- `packages/server/src/subsystems/__tests__/TransmissionPipeline.test.ts`
- `packages/server/src/websocket/WSServer.ts`
- `packages/server/src/websocket/__tests__/WSServer.test.ts`
- `packages/shared-config/package.json`
- `packages/web/package.json`
- `packages/web/src/components/keyboard-mode/ModeRightTopTabs.tsx`
- `packages/web/src/components/logbook/LogbookViewer.tsx`
- `packages/web/src/components/logbook/RecentQSOGlobeCard.tsx`
- `packages/web/src/components/radio/control/RadioControl.tsx`
- `packages/web/src/components/radio/control/RadioControlPluginToolbar.tsx`
- `packages/web/src/components/radio/control/__tests__/RadioControlPluginToolbar.test.ts`
- `packages/web/src/components/radio/operators/RadioOperator.tsx`
- `packages/web/src/components/radio/profile/RadioDeviceSettings.tsx`
- `packages/web/src/components/settings/SystemSettings.tsx`
- `packages/web/src/i18n/locales/en/about.json`
- `packages/web/src/i18n/locales/en/common.json`
- `packages/web/src/i18n/locales/en/radio.json`
- `packages/web/src/i18n/locales/en/settings.json`
- `packages/web/src/i18n/locales/ja/about.json`
- `packages/web/src/i18n/locales/ja/common.json`
- `packages/web/src/i18n/locales/ja/radio.json`
- `packages/web/src/i18n/locales/ja/settings.json`
- `packages/web/src/i18n/locales/zh/about.json`
- `packages/web/src/i18n/locales/zh/common.json`
- `packages/web/src/i18n/locales/zh/radio.json`
- `packages/web/src/i18n/locales/zh/settings.json`
- `packages/web/src/index.css`
- `packages/web/src/layout/LeftLayout.tsx`
- `packages/web/src/layout/RightLayout.tsx`
- `packages/web/src/pages/AboutPage.tsx`
- `packages/web/src/radio-capability/__tests__/tuner-surface.test.tsx`
- `packages/web/src/radio-capability/components/TunerCapability.tsx`
- `packages/web/src/spectrum/SpectrumStreamController.test.ts`
- `packages/web/src/store/radio/reducers.ts`
- `packages/web/src/types/electron.d.ts`
- `packages/web/tests/plugins/WavelogSyncPage.test.tsx`
- `scripts/check-version-consistency.mjs`
- `scripts/electron-package-hooks.cjs`
- `scripts/generate-oss-manifest.mjs`
- `scripts/package-linux.sh`
- `yarn.lock`

## Policy-held paths

- `.agents/skills/tx5dr-development/SKILL.md`
- `.agents/skills/tx5dr-release/SKILL.md`
- `.agents/skills/tx5dr-release/references/host-release.md`
- `.agents/skills/tx5dr-release/references/release-matrix.md`
- `.github/workflows/electron-release.yml`
- `AGENTS.md`
- `CONTRIBUTING.md`
- `README.md`
- `README.zh-CN.md`
- `docs/privacy.md`
- `.github/workflows/release.yml`
- `.github/workflows/app-release.yml`
- `release-notes/1.0.2.md`

## Required acceptance

- Reconcile manifest and Yarn lock, preserving fork version, native DSP dependencies and GPL license.
- Reconcile desktop bridge and supervisor; preserve HTTPS, authentication, PTT release, process lifecycle, memory recovery, and public tunnel functions.
- Package native codecs, DeepCW assets and N1MM client tools for Windows, Linux and macOS. Validate real COM plus station tests.
- Reconcile CI and distribution without touching the existing release channel. No publication from this staging branch.

## 2026-12-10 additional reconciliation

- MFSK fork candidate merge: `8ce588da3c77178eb0e599236870852bccd5fe6b` (0.17.0); pinned in native manifest and ABI guards. No promotion of the fork main branch.
- Public FRP tunnel management migrated to Desktop Supervisor and authenticated Tauri bridge; app and legacy Electron diagnostics remain distinguishable.
- Plugin #90 correlated results, localization and regression cases staged.
- MFSK worker paths, real isolated IPC and actual installer payload extraction added; Windows x64, macOS x64/arm64, Linux x64/arm64 acceptance workflow is nonpublishing.
- The original both-side list above is historical; not a current conflict count. Full semantic reconciliation, Yarn immutable install, Rust compilation, GUI/PTT release, physical radio/SerialLoom and installer verification remain unproven. No CI or release was triggered by these staging commits.


## 2026-12-10 — business/runtime reconciliation

Baseline: PR #81 head `47fbf89a443cccf6a77ad377e98a9ddbfb92fd53`, upstream `ab13a1758311f7c80ae39fb176d4b9781bcb17f2`, common ancestor `1567446b103b69ae34f9bae7cc7a6faeeaf802b6`.

Recursive, non-truncated Git tree comparison at `63fbf285596435f7e670096e38a6ea1fa1ed3e24`: 98 paths changed differently on both sides; 78 have a different integration blob, 5 match upstream, 15 still match the PR #81 baseline. This is a blob-level classification, not proof of semantic correctness.

Retained baseline paths and disposition:

- Legacy rollback shell and release pipeline: `.github/workflows/electron-release.yml`, `.github/workflows/release.yml`, `electron-builder.config.cjs`, `scripts/electron-package-hooks.cjs`, `packages/electron-main/package.json`, `packages/electron-main/src/__tests__/nativeRuntime.test.ts`, `packages/electron-main/src/main.ts`, `packages/electron-main/src/nativeRuntime.ts`, `packages/electron-main/src/utils/logger.ts`, `packages/electron-preload/package.json`, `packages/electron-preload/src/preload.ts`. The candidate workflow uses Tauri; the legacy release pipeline has not been promoted or removed.
- Fork release/version policy: `packages/builtin-plugins/package.json`, `packages/shared-config/package.json`, `packages/server/src/generated/buildInfo.json` (generated during candidate build).
- Wavelog regression: `packages/web/tests/plugins/WavelogSyncPage.test.tsx`, baseline already retains the upstream test expectation and fork coverage.

Business source reconciliation includes clock calibration, native MFSK, operator state, transmit receipts, radio-native tune, explicit uncertain PTT release handling, plugin/QSO state, WebSocket schemas, localization, live map and desktop layout. Memory-pressure IPC, focused WebView PTT capture, failed-child cleanup and explicit tray recovery have been migrated. Tray recovery reuses the healthy radio server; it is not equivalent to native WebView process-crash detection on all platforms. Per-renderer memory and automatic platform-specific renderer recovery remain unverified/unimplemented.

The release-manifest producer supports `--desktop-runtime tauri` for a future Tauri publishing pipeline; unsigned candidates do not advertise an automatic update. The legacy Electron default remains unchanged. Do not use legacy release automation to publish Tauri artifacts.

The five-platform candidate workflow downloads checksum-verified portable Node, builds native MFSK 0.17.0 and desktop bundles, inspects real installer resources, runs isolated packaged runtime smoke and regression tests, and uploads candidate artifacts only. Workflow code is staged, not executed. No complete Yarn install, Rust build, actual GUI, physical PTT/COM or five-platform package result is claimed. No CI run was started. Upstream ancestry is not yet recorded as a true merge commit; do not promote main or publish until the remaining recovery and acceptance gaps have been addressed.


## 2026-12-10 — native lifecycle and candidate acceptance continuation

The actual PR #81 still points to `integration/upstream-backports-20261209`; the Tauri candidate lives on `integration/tauri-v2-20261209`. Do not use the PR #81 checks as evidence for this branch.

- `73c5ad7`: inspect a copied application from the mounted final DMG; reject workers that exit before readiness.
- `1f19480`, `0840b15`: native main-renderer termination callbacks on Windows, Linux and macOS, sharing a throttled recovery path that reuses a healthy server. Whole WebView2 browser termination and secondary-window recovery are not covered by this implementation.
- `8eb3a40`: Windows/Linux host-descendant WebView memory sampling, with explicit unavailable/private-memory states and macOS attribution marked unsupported.
- `2b15d3d`: packaged six-mode live/TX/simulation probes and desktop runtime/architecture update selection. Unsigned Tauri packages can be offered as manual downloads, not native auto-update payloads. Production updater signing key and signed upgrade installation remain unverified.
- Candidate workflow now includes N1MM/WinKeyer/SerialLoom regression and reusable aislop quality gate. No Actions run was dispatched. Local standalone packaging tests passed before the latest DMG cleanup refinement; the workspace, native codecs, Rust and GUI are not yet validated. Upstream merge ancestry remains pending semantic review; no main merge or release.


## 2026-12-10 — revised operational scope

The operator has explicitly dropped CQWW CW from this migration. N1MM/WinKeyer/SerialLoom-specific tests and mandatory installer helper checks are removed from candidate acceptance. Existing source is retained and Python contest helpers are copied only if present; normal CW and DeepCW, CAT/PTT, native digital modes, plugins and remote operation remain in scope. This is not a claim of contest interoperability. WebView2 browser-process failures now have an embedded-control recreation path; it is not yet compiled or fault-injected.


## 2026-12-10 — candidate readiness check after revised scope

- `c206cc6`: contest helper dependencies are optional; WebView2 browser failure recreates embedded controls.
- `0e066da`: macOS renderer RSS attribution via native WKWebView PID, private-memory counter intentionally unknown, graceful unsupported-selector fallback.
- `6fc1226`: updater verification-key presence is propagated from native config; re-resolve artifact before stopping the station, compare identity/URL/digest/signature in prepare RPC, serialize update operations, and restart the old application on native installation failure. Actual signing secrets and platform install test remain outstanding; an unsigned candidate is manually installable.
- Standalone packaging tests at this revision: six passed using exact Git blob contents (two DMG/resource tests, four staging/isolation tests). No claim of native compilation or radio validation.
- Git Tree re-audit against upstream `ab13a1758311f7c80ae39fb176d4b9781bcb17f2`, common ancestor `1567446b103b69ae34f9bae7cc7a6faeeaf802b6` and fork baseline `47fbf89a443cccf6a77ad377e98a9ddbfb92fd53`: 392 upstream-only paths equal upstream; 27 upstream-only paths were additionally modified in the candidate; 11 upstream-only paths retain fork distribution/legal/docs policy; 98 divergent overlapping paths, including 15 unchanged fork-policy paths. This is tree-level reconciliation only. The actual merge-tree preview now runs in CI and produces a report; no fabricated merge parent is recorded before review.
- First nonpublishing candidate CI is enabled only on the exact integration branch and explicitly dispatched/PR paths. No main merge, tag or Release creation. Candidate artifacts do not establish a stable release. CQWW专项 validation is excluded.


## First candidate CI result and lockfile repair

Run 48452651054 and focused radio regression run 48452650907 at efb524b hit Yarn YN0028 at immutable dependency resolution. The exact resolution log removes three@npm:0.180.0. Candidate web already uses ^0.187.0; the upstream pin's single combined descriptor for >=0.179 <1 and ^0.187.0 shares the identical 0.187.0 checksum. Replace only those three stale lock entries with that upstream block, leaving the immutable gate enabled. Merge-tree audit completed and produced 82 textual/rename conflict messages (not 82 unported features), exit 1. The archive is available from the first run. No upstream merge ancestry is claimed yet.


## CI repair after 916fd5c

All five immutable installs and packaging unit tests passed. Desktop build stopped at updateFeed.test.ts:128 TS2339, and focused regressions stopped at retired Electron preload with no tsconfig. Correct the manifest union narrowing, explicitly exercise channel switching for downgrade confirmation, and run focused regressions on Desktop Supervisor for the Tauri branch. Contest-only checks are excluded only for that branch. Aislop reported four errors; fix bridge bootstrap placeholder, use Node fork for the IPC worker and reconstruct globe card markup through a limited DOM vocabulary instead of raw HTML injection. Aislop warnings remain subject to review; no quality check disabled. Real platform compile and new regression results pending.


## CI repair after 0c183a5

Run 48456020273 passed lockfile and aislop; all five installers and both focused radio jobs stopped at the same 13 server TypeScript diagnostics. Set ES2022 library to match the Node 22 runtime (ErrorOptions.cause), normalize legacy Electron distribution at the telemetry/diagnostics gateway boundary while preserving the plugin compatibility enum, and restore the Intel macOS-only ONNX optional-import policy already implemented in the desktop supervisor. Update the diagnostic fixture and exercise compatibility, preflight and telemetry tests in CI. No contest feature work or broader failure suppression; native installer verification remains pending.


## CI repair after 56e7eeb — runtime dependency closure

Run 48457880980 produced real installers on all five targets, then every isolated startup failed in readable-stream/lib/_stream_readable.js requiring process-nextick-args. Focused Radio Regression 48457881050 passed both jobs. The inherited upstream resolver collects dependency instances from workspace roots but copies the root-hoisted version by name; that root variant's dependencies need not have been traversed. The previous AST audit only scanned bundled workspaces. Close over the exact copied root instances, preserve nested version resolution, audit required edges of all copied external manifests, and test isolated staged runtime on Linux before scheduling the expensive installer matrix. Keep real installer smoke checks unchanged. No upstream ancestry is asserted by this repair.


### Three-way path audit at cc4bb05

Pinned upstream main still resolves to `ab13a1758311f7c80ae39fb176d4b9781bcb17f2`; original fork parent `47fbf89a443cccf6a77ad377e98a9ddbfb92fd53`, common ancestor `1567446b103b69ae34f9bae7cc7a6faeeaf802b6`. All four recursive Git trees were returned untruncated. Of 430 upstream-only changed paths, 386 match upstream byte-for-byte, 33 are adapted, 11 retain the baseline (policy/docs/release workflow). Of 121 both-side changed paths, 28 match upstream, 78 are adapted, 15 retain fork (mostly old Electron files, host version and release policy). Of 330 fork-only changed paths, 312 remain identical to the fork parent and 18 were adapted. This is object identity, not proof of semantic equivalence. The two retained package manifests differ from upstream only by host version 1.0.8 vs 1.0.3; the retained Wavelog page tests have the same six test cases. Actual merge ancestry is not established; do not manufacture a merge commit or merge main based on this audit.

Fork native dependency still targets integration/upstream-0.17.0-20261210 at 8ce588da3c77178eb0e599236870852bccd5fe6b (main is older 0.16.1); Cargo manifest, native ABI string and runtime smoke remain aligned. Both focused radio regression jobs passed after source interface repairs. Desktop updater default now targets the fork's actual latest.json release asset; explicit OSS mirror remains supported, GitHub fallback never targets boybook. Legacy Electron assets remain excluded. Production app publication and updater signing are still unverified; the upstream app-release workflow was deliberately not enabled while acceptance is unfinished.


## CI repair after 636c0a4 — worker IPC and Windows test portability

Run 48462306253: staged-runtime and focused frontend/backend passed, Linux ARM64 candidate passed; Windows completed actual installer smoke and all 108 supervisor tests but three server assertions failed (POSIX-only fixture file URL and POSIX permission bits on NTFS). Linux x64 and macOS ARM64 failed during packaged native TX worker smoke with exit 0 before IPC reply; the previous worker forced exit 10 ms after asynchronous process.send, which can truncate queued multi-megabyte PCM. Replace timed exit with parent acknowledgement via IPC disconnect, handle send failures, and verify graceful exit after a deliberate 75 ms acknowledgement delay for all six modes plus exact WSPR PCM length. Preserve diagnostic 0600/0700 creation options and POSIX permission assertions; on Windows verify file/directory type, actual upload, redaction and cleanup without falsely interpreting stat.mode as NTFS ACL. No physical radio or Windows ACL certification is claimed.

Local Node 22.16.0 process-level test of the exact worker source (mock codec/schema only) confirmed 12 consecutive 5,308,416-byte transfers with first/last sample validation and 100 ms delayed disconnect, plus one error-reply acknowledgement. The first test harness exposed that explicit parent IPC disconnect can result in exit without close; switched acceptance to the exit event after acknowledgement, and repeated 13/13 successfully. Native DSP remains verified only by CI, not this mock.


## Workflow reconciliation at 1b845ff (2026-12-10)

Upstream ab13a175 workflow inventory: release orchestration, app/server/android/docker reusable builders, publication retry, Windows native diagnostic, npm publish; shared setup-node-yarn action already matches upstream exactly. Upstream run 48339076181 skipped the app job; actual full five-platform build 48255874788 at 94dc72f5 passed. Fork retained legacy Electron workflow, standalone release dispatch and independently duplicated candidate pipeline. This revision restores a single reusable desktop artifact builder with fixed source SHA and read-only permissions, the upstream runner/cache/Xcode/WASAPI setup, shared pinned Node/Yarn for radio regression, and targeted Rust/server/supervisor/web regressions before expensive installer bundling. Keep checksum verification and real extracted installer smoke (stronger than upstream staged-resource smoke on Windows/Linux), fork Rust MFSK build and no comparison wsjtx-lib in production. Legacy Electron route detects source layout and is skipped for Tauri; official release dispatch refuses Tauri until publishing is reconciled. Existing main is not changed. The reusable builder has a verify-only guard; Linux RPM/AppImage are optional generation targets, not part of this DEB acceptance or asserted runtime-verified. Server/Android/Docker orchestration, publication retry, signing and official release routing remain open, not copied blindly. The original failed staged run 48466404671 was TS7006. Local strict TypeScript 5.8.3 with installed @types/node 22.19.7 and 25.1.0 (mock codec/schema declarations) passed after explicitly typing process.send callback and optional disconnect; 13/13 real process IPC tests passed with mock DSP. No complete local workspace build is claimed.

Pre-push inspection caught two predictable upstream test mismatches: the fork's manifest generator defaults to Electron for legacy publication, so the Tauri signature test now selects `--desktop-runtime tauri` explicitly; the fork intentionally uses a stable online-install URL, so the versioned server test checks the stable alias and the immutable asset URL separately. The shared release-policy tests execute in Linux staged-runtime before the matrix; portable installer identity and dependency tests also run in the matrix. Manual artifact-only runs may request RPM/AppImage generation; no runtime smoke for those two formats is claimed.
