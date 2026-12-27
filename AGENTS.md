# AGENTS.md

Repository guidance for coding agents working on **Heroes of the Storm - Try Mode 2.0 Installer**.

## Architecture

- **Tauri v2 desktop app** targeting Windows (`amd64` / `arm64`) as the active CI and release platform.
- **Rust backend** (`src-tauri/src/`):
  - `lib.rs` — Tauri builder, plugins, and command registration.
  - `atomic_fs.rs` — Atomic file replacement (`StagedFile`, `write/copy/move_atomically`); every write over a user file goes through it.
  - `commands.rs` — `#[tauri::command]` IPC handlers exposed to the frontend.
  - `bnet.rs` — Battle.net / Heroes of the Storm installation path detection.
  - `maps.rs` — `SlotLocation` (install / delete / launch per map slot), Try Mode catalog, and map downloads.
  - `settings.rs` — `SettingsStore`: the only owner of settings. Change settings via `SettingsStore::update`; it persists preferences, emits `settings-updated` with a `revision`, and never persists runtime state.
  - `stormmap_generator.rs` — Storm Map Generator window and its `GeneratorDownloadSession`.
  - `updater.rs` — Auto-updater integration.
- **Frontend** (`src/`):
  - React 19 + TypeScript 7 + Vite+ (`vp`) + `react-bootstrap` (Bootswatch Vapor theme).
  - `src/api/tauri.ts` — Typed Tauri IPC command wrappers.
  - `src/context/GlobalContext.tsx` — Global application state and actions.
  - `src/components/` — UI views, modals, and shared components.
  - `src/utils/` — Pure frontend utilities and unit tests.

## Verification Commands

Run the full verification suite before completing work:

- **Full suite**: `pnpm run verify`
- **Frontend only**: `pnpm run verify:frontend` (`vp check`, `tsc --noEmit`, `vp test run`)
- **Rust only**: `pnpm run verify:rust` (`cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`)
- **Format**: `pnpm run fmt` (Oxfmt via Vite+)

## Conventions

### Rust (`src-tauri/`)

- Tauri commands return `Result<T, String>`.
- Serialize IPC structs with `#[serde(rename_all = "camelCase")]`.
- Keep pure filesystem, parsing, and validation helpers decoupled from Tauri state so they remain unit-testable with `tempfile::TempDir`.
- Treat all Clippy warnings as errors (`-D warnings`).

### Frontend (`src/`)

- Keep all Tauri `invoke` / plugin wrappers centralized in `src/api/tauri.ts`.
- Manage shared app state in `src/context/GlobalContext.tsx`. Apply settings snapshots only via `SET_SETTINGS`, which drops snapshots with an older `revision`; read slot state from `slots`, not by joining `mapSlots` with settings.
- Write unit and component tests using `vite-plus/test` and `@testing-library/react`.

### Git & Releases

- Use Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `refactor:`, `perf:`, `ci:`) — `release-please` consumes commit history to generate releases and changelogs.
- Active CI/release targets are Windows `amd64` and `arm64`.
