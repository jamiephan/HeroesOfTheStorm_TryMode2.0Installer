# HeroesOfTheStorm_TryMode2.0Installer

[![Latest Release](https://img.shields.io/github/v/release/jamiephan/HeroesOfTheStorm_TryMode2.0Installer)](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest)

A fast, native installer for [Heroes of the Storm - Try Mode 2.0](https://jamiephan.github.io/HeroesOfTheStorm_TryMode2.0/), built with **Tauri v2**, **Rust**, **Vite+**, **React 19**, **TypeScript 7**, and **Bootswatch (Vapor)**.

## Features

- **Automatic Heroes of the Storm Detection**: Multi-tier Battle.net discovery in Rust (Battle.net Agent REST API, `product.db` protobuf parser, Windows Uninstall Registry / `Battle.net.config`, and standard install paths).
- **Install `.stormmap` / `.sc2map` files** to override local single-player game modes (Try Mode, Beginner Tutorial, Map Mechanic Tutorial, Veteran Tutorial) from:
  - [Try Mode 2.0 Releases](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest)
  - Integrated [Storm Map Generator](https://stormmap.jamiephan.net/) window with automatic download interception
  - Local files via native Drag & Drop or file picker
- **Run maps directly** without overriding local game mode files.
- **In-App Updates**: Built-in **Check for Updates** powered by Tauri v2 Updater and GitHub Releases.

## Installation

Download the latest release from [GitHub Releases](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest):

| Platform | Architecture | Artifacts                                                                        |
| -------- | ------------ | -------------------------------------------------------------------------------- |
| Windows  | `amd64`      | `TryMode2.0Installer_<version>_windows_amd64_setup.exe`, `.msi`, `_portable.zip` |
| Windows  | `arm64`      | `TryMode2.0Installer_<version>_windows_arm64_setup.exe`, `_portable.zip`         |

> **Note:** macOS builds are currently disabled and will be enabled in a future release (see [v2.0.0 release notes](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/tag/v2.0.0)).

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 22.18` and [pnpm](https://pnpm.io/)
- [Rust](https://rustup.rs/) `>= 1.94` (stable toolchain)
- [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/)

### Commands

```bash
pnpm install

# Start Tauri v2 desktop app in dev mode (Vite+ HMR + Rust backend)
pnpm run tauri:dev

# Run full verification suite (Vite+ check, TypeScript 7 typecheck, Vitest, rustfmt, clippy, cargo test)
pnpm run verify

# Production build
pnpm run tauri:build
```

## Translations

The app is available in every language of Heroes of the Storm. It follows the system language until one is picked in **Settings → Language**.

Languages use the game's locale codes (for example `dede`, `enus`, `kokr`).

- UI text: `src/i18n/<locale>.json`
- Map names, messages, errors, and native dialogs: `src-tauri/locales/<locale>.json`

In-game terms (`slot` and `game_menu`) come from the official game text in [HeroesOfTheStorm_Gamedata](https://github.com/jamiephan/HeroesOfTheStorm_Gamedata), `<locale>.stormdata/**/*.txt`.

To add a language, add both files, then register it in `src/i18n/index.ts`, `src/types/index.ts` (`Language`), and `src-tauri/src/language.rs`. Tests check that all languages have the same keys.

## Releases & Signed Auto-Updates

Releases are automated via [release-please](https://github.com/googleapis/release-please) and `.github/workflows/release.yml`, updating `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, and `CHANGELOG.md`.

To enable cryptographic in-app auto-updates via `tauri-plugin-updater`:

1. Generate a signing keypair:

```bash
pnpm exec tauri signer generate -w ~/.tauri/trymode2.key
```

2. Configure GitHub Repository Settings → Secrets and variables → Actions:
   - **Secret** `TAURI_SIGNING_PRIVATE_KEY`: contents of `~/.tauri/trymode2.key`
   - **Secret** `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: key password (if set)
   - **Variable** `TAURI_UPDATER_PUBKEY`: contents of `~/.tauri/trymode2.key.pub`

When configured, release builds sign updater artifacts and publish `latest.json`. Otherwise, **Check for Updates** still checks GitHub Releases and links to the download.

## Screenshots

### Main UI

![Main UI](docs/screenshots/main.png)

### Download Maps

![Download Maps](docs/screenshots/map-list.png)

### Settings

![Settings](docs/screenshots/settings.png)

### Storm Map Generator

![Storm Map Generator in the Manage menu](docs/screenshots/storm-map-generator.png)

![Storm Map Generator window](docs/screenshots/storm-map-generator-window.png)
