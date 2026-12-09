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
