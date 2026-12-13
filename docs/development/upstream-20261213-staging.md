# Upstream merge staging — 2026-12-13

**Not accepted for main or release.** This is a true two-parent merge candidate, not a completed semantic integration.
Unconflicted upstream changes are staged; textual conflicts retain the fork side provisionally.
Dependency/UI migration, ft8rs versus MFSK, release/version policy and every conflict must be reconciled before acceptance.

- Fork: `9d71da671065f3581a8d3a1aa44472cdb2e9a838`
- Upstream: `0f9622e97f9d8ff6985fd575f017e2b4792fc976`
- Actual conflict paths: **66**

## Pending conflict reconciliation

- `.github/workflows/app-release.yml`: fork side staged; semantic reconciliation required
- `.github/workflows/release.yml`: fork side staged; semantic reconciliation required
- `.yarnrc.yml`: fork side staged; semantic reconciliation required
- `Dockerfile`: fork side staged; semantic reconciliation required
- `package.json`: fork side staged; semantic reconciliation required
- `packages/builtin-plugins/package.json`: fork side staged; semantic reconciliation required
- `packages/client-tools/package.json`: fork side staged; semantic reconciliation required
- `packages/contracts/src/schema/mode.schema.ts`: fork side staged; semantic reconciliation required
- `packages/core/src/clock/SlotScheduler.ts`: fork side staged; semantic reconciliation required
- `packages/desktop-supervisor/package.json`: fork side staged; semantic reconciliation required
- `packages/desktop-supervisor/src/supervisor.ts`: fork side staged; semantic reconciliation required
- `packages/desktop-supervisor/src/updateFeed.ts`: fork side staged; semantic reconciliation required
- `packages/server/package.json`: fork side staged; semantic reconciliation required
- `packages/server/src/DigitalRadioEngine.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/cw/CWKeyerManager.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/generated/buildInfo.json`: fork side staged; semantic reconciliation required
- `packages/server/src/operator/__tests__/RadioOperatorManager.test.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/radio/PhysicalRadioManager.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/radio/TuneToneController.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/radio/__tests__/PhysicalRadioManager.test.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/radio/__tests__/TuneToneController.test.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/scripts/check-native-modules.ts`: fork side staged; semantic reconciliation required
- `packages/server/src/slot/SlotPackManager.ts`: fork side staged; semantic reconciliation required
- `packages/shared-config/package.json`: fork side staged; semantic reconciliation required
- `packages/tauri-app/package.json`: fork side staged; semantic reconciliation required
- `packages/tauri-app/src-tauri/Cargo.lock`: fork side staged; semantic reconciliation required
- `packages/tauri-app/src-tauri/Cargo.toml`: fork side staged; semantic reconciliation required
- `packages/tauri-app/src-tauri/src/supervisor.rs`: fork side staged; semantic reconciliation required
- `packages/tauri-app/src-tauri/src/updater.rs`: fork side staged; semantic reconciliation required
- `packages/tauri-app/src-tauri/tauri.conf.json`: fork side staged; semantic reconciliation required
- `packages/web/package.json`: fork side staged; semantic reconciliation required
- `packages/web/src/components/auth/TokenManagement.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/keyboard-mode/ModeQSOLogCard.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/logbook/RecentQSOGlobeCard.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/plugins/SelectedPluginOperatorSettingsPanel.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/control/RadioControl.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/control/RadioControlPluginToolbar.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/digital/FramesTable.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/profile/AudioDeviceSettings.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/profile/OpenWebRXProfileSelectModal.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/profile/RadioDeviceSettings.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/radio/spectrum/WebGLWaterfall.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/settings/OpenWebRXSettings.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/settings/OperatorPluginSettings.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/settings/PluginSettingField.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/settings/SettingsModal.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/settings/SystemSettings.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/system/ServerHealthModal.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/components/voice/VoiceQSOLogCard.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/i18n/locales/en/radio.json`: fork side staged; semantic reconciliation required
- `packages/web/src/i18n/locales/ja/radio.json`: fork side staged; semantic reconciliation required
- `packages/web/src/i18n/locales/zh/radio.json`: fork side staged; semantic reconciliation required
- `packages/web/src/layout/CWRightLayout.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/layout/RightLayout.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/radio-capability/components/EnumCapability.tsx`: fork side staged; semantic reconciliation required
- `packages/web/src/radio-capability/components/TunerCapability.tsx`: fork side staged; semantic reconciliation required
- `release-notes/1.0.4.md`: fork side staged; semantic reconciliation required
- `scripts/app-packaging-audit.mjs`: fork side staged; semantic reconciliation required
- `scripts/generate-oss-manifest.mjs`: fork side staged; semantic reconciliation required
- `scripts/package-android-runtime.sh`: fork side staged; semantic reconciliation required
- `scripts/package-linux.sh`: fork side staged; semantic reconciliation required
- `scripts/prepare-app-resources.mjs`: fork side staged; semantic reconciliation required
- `scripts/smoke-packaged-server.mjs`: fork side staged; semantic reconciliation required
- `scripts/tests/publication-retry.test.mjs`: fork side staged; semantic reconciliation required
- `scripts/verify-publication-retry.mjs`: fork side staged; semantic reconciliation required
- `yarn.lock`: fork side staged; semantic reconciliation required

## Intentionally deferred path groups (fork retained)

- `.github/workflows`
- `packages/contracts/package.json`
- `packages/core/package.json`
- `packages/create-tx5dr-plugin/package.json`
- `packages/plugin-api/package.json`
- `packages/rigctld-server/package.json`

## Acceptance

Review HeroUI v3 and React 19 migration, preserve all six native modes and fork UI, preserve #85/#86/#87 fixes, reconcile dependencies and release tooling, run aislop and full CI. No tag or publication authorized.
