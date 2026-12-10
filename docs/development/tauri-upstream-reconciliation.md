# Tauri upstream reconciliation candidate

- Original fork baseline: `335e327dcf553e43ad8067322b4521f5f4e67e6d` (migration 13/13 and focused business regression 2/2 passed).
- Common ancestor: `1567446b103b69ae34f9bae7cc7a6faeeaf802b6`.
- Pinned upstream: `ab13a1758311f7c80ae39fb176d4b9781bcb17f2`.
- Reconciled fork before ancestry merge: `5ca88b6b4d37b0c2573ad8d6ce5a4ac522fdc5ee`.

The three-way tree comparison covers 551 paths modified by upstream since the common ancestor. At the pre-merge candidate, 425 paths are byte/mode identical to upstream; 126 paths require explicit fork-aware dispositions. The only upstream-only missing path is the historical 1.0.2 note, restored in this merge. No upstream-deleted source path remains. This is a candidate, not proof of runtime equivalence or publication. Review the actual two parents and all CI results. Do not use a blanket ours strategy, suppress conflicts or infer pass from the audit job alone.

## Dispositions

### Release orchestration and immutable identity

Retain fork version train, all-product gates, legacy update metadata, URL escaping, actual installer smoke, signature requirements and registry fallback; upstream Tauri publication contract incorporated.

- `.agents/skills/tx5dr-release/SKILL.md`
- `.github/workflows/release.yml`
- `scripts/check-version-consistency.mjs`
- `scripts/generate-oss-manifest.mjs`
- `scripts/publish-release.mjs`
- `scripts/tests/publication-retry.test.mjs`
- `scripts/tests/release-policy.test.mjs`
- `scripts/verify-publication-retry.mjs`
- `.github/workflows/app-release.yml`
- `scripts/prepare-app-release.mjs`

### Dependency and runtime closure

Keep Yarn 4.12 pin/config and fork GPL license, SDK/Host version separation, native six-mode codec and isolated exact dependency closure instead of wsjtx-lib. Apply upstream React Aria patch and CI-generated lockfile; verify installed packages.

- `.yarnrc.yml`
- `Dockerfile`
- `package.json`
- `packages/builtin-plugins/package.json`
- `packages/client-tools/package.json`
- `packages/server/package.json`
- `packages/shared-config/package.json`
- `packages/web/package.json`
- `scripts/package-android-runtime.sh`
- `scripts/package-linux.sh`
- `scripts/smoke-packaged-server.mjs`
- `yarn.lock`
- `packages/desktop-supervisor/package.json`
- `packages/tauri-app/package.json`
- `scripts/app-packaging-audit.mjs`
- `scripts/build-app-local-ci.mjs`
- `scripts/prepare-app-resources.mjs`

### Development and architecture docs

Reconcile Tauri lifecycle, native recovery and plugin contracts; retain fork research, public tunnel, renderer diagnostics and toolbar extensions.

- `docs/README.md`
- `docs/architecture/release-updates.md`
- `docs/architecture/server-startup.md`
- `docs/plugin-system.md`

### Station transport and public API

Keep upstream station identity, update and event API together with fork multi-mode controls, expanded plugin schemas and explicit trusted-proxy boundary. Legacy electron distribution/source values accepted for old clients.

- `packages/client-tools/src/proxy.js`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/schema/diagnostics.schema.ts`
- `packages/contracts/src/schema/plugin.schema.ts`
- `packages/contracts/src/schema/update.schema.ts`
- `packages/contracts/src/schema/websocket.schema.ts`
- `packages/core/src/api.ts`
- `packages/core/src/clock/SlotScheduler.ts`
- `packages/core/src/websocket/WSMessageHandler.ts`
- `packages/plugin-api/src/ft8/StandardQSOPluginRuntime.ts`

### Radio engine and operator lifecycle

Reconciled upstream recovery, worker shutdown, PTT native error and startup behavior; retain fork virtual radio tests, calibrated clock, mode-specific native DSP, TX slot/lease rules, FTDX10 readback, request correlation and legacy diagnostics. New upstream recovery tests are included. Verify actual test results before release.

- `packages/server/src/DigitalRadioEngine.ts`
- `packages/server/src/__tests__/server-logbook-startup-isolation.test.ts`
- `packages/server/src/audio/AudioMixer.ts`
- `packages/server/src/config/config-manager.ts`
- `packages/server/src/decode/WSJTXDecodeWorkerCore.ts`
- `packages/server/src/decode/__tests__/WSJTXDecodeProcessPool.lifecycle.test.ts`
- `packages/server/src/diagnostics/DiagnosticLogUploadService.ts`
- `packages/server/src/diagnostics/__tests__/DiagnosticLogUploadService.test.ts`
- `packages/server/src/generated/buildInfo.json`
- `packages/server/src/observability/TelemetryService.ts`
- `packages/server/src/observability/__tests__/TelemetryService.test.ts`
- `packages/server/src/operator/RadioOperatorManager.ts`
- `packages/server/src/operator/__tests__/RadioOperatorManager.test.ts`
- `packages/server/src/plugin/DecisionOrchestrator.ts`
- `packages/server/src/plugin/PluginManager.ts`
- `packages/server/src/plugin/__tests__/PluginManager.standard-qso.test.ts`
- `packages/server/src/radio/TuneToneController.ts`
- `packages/server/src/radio/__tests__/TuneToneController.test.ts`
- `packages/server/src/radio/connections/IRadioConnection.ts`
- `packages/server/src/radio/connections/hamlib/HamlibRuntime.ts`
- `packages/server/src/radio/connections/hamlib/ProcessHamlibTransport.ts`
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

### Tauri and Desktop Supervisor

Retain upstream shell/control RPC and remote station behavior plus fork public tunnel, renderer memory/recovery, verified update transaction and native MFSK startup. Cargo and Host versions follow fork. Upstream legacy Electron files are removed.

- `packages/desktop-supervisor/src/__tests__/controlServer.test.ts`
- `packages/desktop-supervisor/src/__tests__/nativeRuntime.test.ts`
- `packages/desktop-supervisor/src/__tests__/updateFeed.test.ts`
- `packages/desktop-supervisor/src/bridgePolicy.ts`
- `packages/desktop-supervisor/src/controlServer.ts`
- `packages/desktop-supervisor/src/generated/buildInfo.ts`
- `packages/desktop-supervisor/src/nativeRuntime.ts`
- `packages/desktop-supervisor/src/supervisor.ts`
- `packages/desktop-supervisor/src/updateFeed.ts`
- `packages/tauri-app/src-tauri/Cargo.lock`
- `packages/tauri-app/src-tauri/Cargo.toml`
- `packages/tauri-app/src-tauri/assets/bridge-shim.js`
- `packages/tauri-app/src-tauri/permissions/bridge.json`
- `packages/tauri-app/src-tauri/src/commands.rs`
- `packages/tauri-app/src-tauri/src/lib.rs`
- `packages/tauri-app/src-tauri/src/state.rs`
- `packages/tauri-app/src-tauri/src/supervisor.rs`
- `packages/tauri-app/src-tauri/src/tray.rs`
- `packages/tauri-app/src-tauri/src/updater.rs`
- `packages/tauri-app/src-tauri/src/windows.rs`
- `packages/tauri-app/src-tauri/tauri.conf.json`

### Web application and translations

Retain fork native mode progress, JTTY, per-mode preferences, preset identity, safe globe rendering, FRP, CAT controls, and locale extensions. Restore upstream PSK Reporter feedback and station manager UI; preserve compatibility bridge.

- `packages/web/src/components/keyboard-mode/ModeRightTopTabs.tsx`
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
- `packages/web/src/radio-capability/components/TunerCapability.tsx`
- `packages/web/src/spectrum/SpectrumStreamController.test.ts`
- `packages/web/src/types/electron.d.ts`
- `packages/web/tests/plugins/WavelogSyncPage.test.tsx`
- `packages/web/src/components/logbook/LiveTargetCard.tsx`
- `packages/web/src/radio-capability/__tests__/tuner-surface.test.tsx`
- `packages/web/src/utils/liveDecodeCard.ts`

### Historical upstream release note

Preserve upstream historical notes at original source path; this is not a new release or overwrite of a published fork tag.

- `release-notes/1.0.2.md`

## Acceptance

- Confirm upstream is an ancestor, main fork history preserved, no conflict markers and immutable Yarn install.
- Run focused radio regressions including recovery tests, aislop, staged runtime and all desktop/server/Android/Docker products on the final SHA.
- Run canonical release verification (including lint and full workspace tests). Stable signing, publication and actual upgrades remain separate checks.
