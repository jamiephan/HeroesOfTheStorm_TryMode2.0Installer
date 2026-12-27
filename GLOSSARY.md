# Glossary

Domain terms used in code, reviews, and commits.

- **Heroes path**: root folder of the Heroes of the Storm installation. Validated by `validate_heroes_path` unless **skip folder validation** (`skipHeroesPathCheck`) is on.
- **Detection**: automatic discovery of the Heroes path. A **detection source** is one of Battle.net Agent API, product.db, Windows Registry, Battle.net config, or the default folder.
- **Map slot**: one of four in-game single-player map files a custom map overrides: `trymode`, `beginner`, `mapmechanic`, `veteran`.
- **Slot location**: a map slot resolved against a Heroes path. It knows the slot's target file and HeroesSwitcher argument, and installs, deletes, and launches the slot (`SlotLocation`).
- **Installed map**: a custom map file present at a slot's target. **Delete** reverts the slot to the original in-game map. **Override** means replacing an installed map, and asks for confirmation when `showConfirmDeletedMap` is on.
- **Try Mode catalog**: the latest Try Mode 2.0 GitHub release, reduced to its downloadable **online maps** (`TryModeCatalog`, `OnlineMap`). An **AI map** is an asset ending in `.AI.stormmap`.
- **Run directly**: launching an online map from a temp file without installing it.
- **Storm Map Generator**: the external site opened in a per-slot **generator window**. Its download is tracked by a **generator download session** and promoted to the slot target.
- **Settings store**: the single owner of settings (`SettingsStore`). It holds three kinds of settings:
  - **Preferences**: persisted user choices.
  - **Installed maps**: derived from disk.
  - **Runtime state**: open generator windows, app name and platform. Never persisted.
- **Settings snapshot**: the full settings sent to the frontend (`AppSettings`), stamped with a **revision**. A higher revision always wins.
- **Staged file**: a temp file beside a target that atomically replaces it on commit, and is deleted if dropped uncommitted (`StagedFile`).
