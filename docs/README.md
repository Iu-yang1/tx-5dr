# Engineering Documentation

This directory contains maintained engineering contracts, durable decisions,
development-only tools, research evidence, and required legal text. User-facing
installation and operation manuals are maintained in
[`tx-5dr-site`](https://github.com/boybook/tx-5dr-site).

## Architecture Contracts

- [Server startup and radio lifecycle](architecture/server-startup.md)
- [Desktop startup readiness](architecture/desktop-startup.md)
- [Radio parameter capabilities](architecture/radio-capabilities.md)
- [Realtime audio ownership and transport](architecture/realtime-audio.md)
- [Spectrum amplitude semantics](architecture/spectrum.md)
- [Persistence durability](architecture/persistence-durability.md)
- [Frontend state and rendering](architecture/frontend-rendering.md)

These files describe invariants that implementation and guard tests are expected
to preserve. Update them when an owning boundary changes.

## Public Extension Contract

- [Plugin API v2 development guide](plugin-system.md)

Public signatures remain defined by `@tx5dr/plugin-api`. The guide explains how
the Host boundary is intended to be used; generated reference pages live in the
site repository.

## Decisions

- [Client notification ownership](decisions/client-notifications.md)
- [External device panel boundary](decisions/device-panel-boundary.md)
- [TX audio input source capability](decisions/tx-audio-input-source.md)
- [DeepCW engine integration](decisions/deepcw-engine-integration.md)
- [WSJT-X staged decode lifecycle](decisions/wsjtx-decode-lifecycle.md)
- [RTTY over AFSK](decisions/rtty-afsk.md)
- [Desktop shell, stations and the bridge contract](decisions/desktop-remote-station.md)
- [Virtual frequency shift and decode history](decisions/virtual-frequency-decode-history.md)
- [Settings drafts and the single save button](decisions/settings-drafts.md)
- [Manual tune through the radio's own TUNE](decisions/radio-tune.md)
- [Android serial DTR/RTS line control](decisions/android-serial-line-control.md)
- [Radio operating state, CW mode preservation, and Split coordination (中文)](decisions/radio-operating-state.md)

Decision records retain the accepted boundary and current consequences. They do
not track implementation progress or branch-by-branch task history.

## Development

- [Runtime dependency sources and clean-install checks](development/runtime-dependencies.md)
- [Virtual FT8/FT4 radio](development/virtual-radio.md)

Development documents describe supported test tools that are not normal product
configuration.

## Research

- [Automatic upload main-thread performance validation](research/auto-upload-performance.md)
- [Wavelog sync protocol and interaction validation](research/wavelog-sync-validation.md)
- [ICOM remote protocol and spectrum research](research/icom-remote-protocol.md)
- [ICOM USB/ACC IF demodulation spike](research/icom-usb-if-demod-spike.md)
- [FT8/FT4 contest framework coverage](research/ft8-contest-framework-coverage.md)
- [TX audio input routing: Hamlib provider matrix](research/tx-audio-input-hamlib-matrix.md)

Research files are dated evidence, not compatibility promises. Re-check their
assumptions against current dependencies, hardware, firmware, and captures.

## Legal and Privacy

- [Privacy and diagnostic data](privacy.md)

## Documentation Rules

- Code, runtime schemas, and tests outrank prose when they disagree.
- Do not add completed plans, daily progress logs, generated review reports, or
  credential setup notes as maintained architecture.
- Put temporary work under ignored local directories, not in `docs`.
- Mark experiments and research with status, scope, and evidence date.
- Keep credentials, personal account identifiers, and secret values out of the
  repository.

## Upstream architecture and development references

- [Release identity and update ownership](architecture/release-updates.md)
- [Station testing and audio peers](architecture/station-testing.md)
- [ICOM integration and protocol-library boundary](architecture/icom-integration.md)
- [Assisted QSO queue and parallel protocol lanes](architecture/assisted-qso-queue.md)
- [Contest logbook UI boundary](decisions/contest-logbook-ui-boundary.md)
- [FT8/FT4 transmit envelope](decisions/ft8-ft4-tx-envelope.md)
- [Station regression tests](development/station-testing.md)
- [Logbook/sync performance tools](development/performance-checks.md)
- [Application development](../.agents/skills/tx5dr-development/SKILL.md)
- [Public Plugin API changes](../.agents/skills/tx5dr-plugin-api-change/SKILL.md)
- [Release preparation, publication, recovery and cleanup](../.agents/skills/tx5dr-release/SKILL.md)
