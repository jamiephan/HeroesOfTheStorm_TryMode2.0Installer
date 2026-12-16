# HeroesOfTheStorm_TryMode2.0Installer

A fast, native cross-platform installer for [Heroes of the Storm - Try Mode 2.0](https://jamiephan.github.io/HeroesOfTheStorm_TryMode2.0/), built with **Tauri v2**, **Rust**, **Vite+**, **React 19**, **TypeScript 7**, and **Bootswatch (Vapor)**.

## Features

- **Automatic Heroes of the Storm Detection** (multi-tier Battle.net discovery in Rust):

1.  Battle.net Agent HTTP REST API ([wowdev.wiki/Agent](https://wowdev.wiki/Agent)) with Win32 port mapping discovery (`Global\Battle.netHelperSvcPortObject`) & default port `1120`
2.  Battle.net Agent `product.db` protobuf parser
3.  Windows Uninstall Registry & `Battle.net.config` fallback
4.  Standard OS install directory detection + cross-platform validation (Windows, macOS, Linux/Wine)

- **Install `.stormmap` files** to override local single-player game modes (Try Mode, Beginner Tutorial, Map Mechanic Tutorial, Veteran Tutorial) from:
- [Try Mode 2.0 Releases](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases/latest)
- [Storm Map Generator](https://stormmap.jamiephan.net/) integrated window with automatic download interception
- Local `.stormmap` / `.sc2map` files via **native Drag & Drop** or **native Rust file picker**
- **Run maps directly** without overriding local map files (Windows)
- **In-App Updates**: Built-in **Check for Updates** powered by Tauri v2 Updater and GitHub Releases

## Installation

Download the artifact for your platform from [GitHub Releases](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer/releases/latest):

| Platform | Architecture      | Artifacts                                                                         |
| -------- | ----------------- | --------------------------------------------------------------------------------- |
| Windows  | `amd64` / `arm64` | `TryMode2.0Installer_<version>_windows_<arch>_setup.exe`, `.msi`, `_portable.zip` |
| macOS    | `arm64` / `amd64` | `TryMode2.0Installer_<version>_macos_<arch>.dmg`, `.zip`                          |
| Linux    | `amd64` / `arm64` | `TryMode2.0Installer_<version>_linux_<arch>.tar.gz`                               |

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 22.18` and [pnpm](https://pnpm.io/)
- [Rust](https://rustup.rs/) `>= 1.94` (stable toolchain)
- [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS

### Commands

```bash
pnpm install

# Start Tauri v2 desktop app in dev mode (Vite+ HMR + Rust backend)
pnpm tauri dev

# Frontend checks (Vite+ Oxfmt, Oxlint, type-aware checks) & TypeScript 7 typecheck
pnpm run check
pnpm run typecheck

# Frontend unit tests (Vitest)
pnpm test

# Rust checks & unit tests
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

# Production build
pnpm tauri build
```

## Releases & Signed Auto-Updates

This repository uses [release-please](https://github.com/googleapis/release-please) and GitHub Actions (`.github/workflows/release.yml`) to automate versioning (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`), changelog generation, and multi-platform builds.

To enable cryptographic in-app auto-updates via `tauri-plugin-updater`:

1. Generate a signing keypair:

```bash
pnpm exec tauri signer generate -w ~/.tauri/trymode2.key
```

2. Add the following to GitHub Repository Settings → Secrets and variables → Actions:

- **Secret** `TAURI_SIGNING_PRIVATE_KEY`: contents of `~/.tauri/trymode2.key`
- **Secret** `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: password used when generating the key (if any)
- **Variable** `TAURI_UPDATER_PUBKEY`: contents of `~/.tauri/trymode2.key.pub`

When these secrets are configured, release builds sign updater artifacts and upload `latest.json` to each GitHub Release. Without them, **Check for Updates** still compares versions against GitHub Releases and provides a direct download link.

## Screenshots

### Main UI

![Main UI](https://i.imgur.com/jIntFtH.png)

### Try Mode 2.0 List

![Map List](https://i.imgur.com/La7E3fb.png)

### Storm Map Generator Launcher

![Storm Map Generator launcher](https://i.imgur.com/2lH8CaT.png)
