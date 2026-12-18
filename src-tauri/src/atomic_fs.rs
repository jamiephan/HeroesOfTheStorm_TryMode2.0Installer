//! Atomic file replacement.
//!
//! Every write that replaces a file the user cares about (settings, installed maps, generated
//! maps) goes through this module so temp naming, the Windows replace fallback, cross-volume
//! moves, and temp cleanup behave identically everywhere.

use std::io::Write;
use std::path::{Path, PathBuf};

/// A temporary file beside `target` that becomes `target` on [`StagedFile::commit`].
///
/// Dropping an uncommitted `StagedFile` removes the temporary file, so every early return on
/// an error path cleans up without extra code.
#[derive(Debug)]
pub struct StagedFile {
    temp: PathBuf,
    target: PathBuf,
    committed: bool,
}

impl StagedFile {
    /// Reserves a unique temp path in the same directory as `target` (same volume, so the
    /// final rename is atomic). Does not create the file or its parent directory.
    pub fn beside(target: &Path) -> Self {
        Self {
            temp: sibling_temp_path(target),
            target: target.to_path_buf(),
            committed: false,
        }
    }

    pub fn path(&self) -> &Path {
        &self.temp
    }

    /// Atomically replaces the target with the staged file.
    pub fn commit(mut self) -> std::io::Result<()> {
        replace(&self.temp, &self.target)?;
        self.committed = true;
        Ok(())
    }
}

impl Drop for StagedFile {
    fn drop(&mut self) {
        if !self.committed {
            let _ = std::fs::remove_file(&self.temp);
        }
    }
}

/// Atomically writes `bytes` to `target`, creating the parent directory when missing.
pub fn write_atomically(target: &Path, bytes: &[u8]) -> std::io::Result<()> {
    ensure_parent_dir(target)?;
    let staged = StagedFile::beside(target);
    let mut file = std::fs::File::create(staged.path())?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    staged.commit()
}

/// Atomically copies `source` over `target`, leaving `source` untouched.
pub fn copy_atomically(source: &Path, target: &Path) -> std::io::Result<()> {
    ensure_parent_dir(target)?;
    let staged = StagedFile::beside(target);
    std::fs::copy(source, staged.path())?;
    staged.commit()
}

/// Atomically moves `source` over `target`, falling back to copy + delete when `source` is on
/// a different volume.
pub fn move_atomically(source: &Path, target: &Path) -> std::io::Result<()> {
    ensure_parent_dir(target)?;
    if replace(source, target).is_ok() {
        return Ok(());
    }
    copy_atomically(source, target)?;
    let _ = std::fs::remove_file(source);
    Ok(())
}

fn ensure_parent_dir(target: &Path) -> std::io::Result<()> {
    match target.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => std::fs::create_dir_all(parent),
        _ => Ok(()),
    }
}

fn sibling_temp_path(target: &Path) -> PathBuf {
    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file");
    let temp_name = format!(".{file_name}.{}.tmp", uuid::Uuid::new_v4().simple());
    match target.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(temp_name),
        _ => PathBuf::from(temp_name),
    }
}

/// Renames `source` onto `target`. On Windows a rename onto a file that is read-only or briefly
/// locked can fail, so the target is removed and the rename retried once; the retry's error is
/// the one reported. Other platforms already replace atomically and never delete the target.
fn replace(source: &Path, target: &Path) -> std::io::Result<()> {
    match std::fs::rename(source, target) {
        Ok(()) => Ok(()),
        Err(_) if cfg!(windows) && target.is_file() && source.parent() == target.parent() => {
            std::fs::remove_file(target)?;
            std::fs::rename(source, target)
        }
        Err(err) => Err(err),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn dir_entries(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn write_atomically_creates_parent_and_overwrites_without_residue() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("nested").join("settings.json");

        write_atomically(&target, b"first").unwrap();
        write_atomically(&target, b"second").unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"second");
        assert_eq!(dir_entries(target.parent().unwrap()), vec!["settings.json"]);
    }

    #[test]
    fn write_atomically_fails_when_parent_is_a_regular_file() {
        let tmp = TempDir::new().unwrap();
        let blocker = tmp.path().join("not-a-dir");
        fs::write(&blocker, b"occupied").unwrap();

        assert!(write_atomically(&blocker.join("settings.json"), b"x").is_err());
        assert_eq!(fs::read(&blocker).unwrap(), b"occupied");
    }

    #[test]
    fn copy_atomically_replaces_target_and_keeps_source() {
        let tmp = TempDir::new().unwrap();
        let source = tmp.path().join("source.stormmap");
        let target = tmp.path().join("maps").join("target.stormmap");
        fs::write(&source, b"new").unwrap();
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, b"old").unwrap();

        copy_atomically(&source, &target).unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"new");
        assert_eq!(fs::read(&source).unwrap(), b"new");
        assert_eq!(
            dir_entries(target.parent().unwrap()),
            vec!["target.stormmap"]
        );
    }

    #[test]
    fn copy_atomically_cleans_temp_and_preserves_target_when_source_missing() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("target.stormmap");
        fs::write(&target, b"old").unwrap();

        assert!(copy_atomically(&tmp.path().join("missing"), &target).is_err());
        assert_eq!(fs::read(&target).unwrap(), b"old");
        assert_eq!(dir_entries(tmp.path()), vec!["target.stormmap"]);
    }

    #[test]
    fn move_atomically_moves_across_directories_and_removes_source() {
        let tmp = TempDir::new().unwrap();
        let source = tmp.path().join("downloads").join("generated.stormmap");
        let target = tmp.path().join("maps").join("trymode.stormmap");
        fs::create_dir_all(source.parent().unwrap()).unwrap();
        fs::write(&source, b"generated").unwrap();
        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, b"old").unwrap();

        move_atomically(&source, &target).unwrap();

        assert_eq!(fs::read(&target).unwrap(), b"generated");
        assert!(!source.exists());
        assert_eq!(
            dir_entries(target.parent().unwrap()),
            vec!["trymode.stormmap"]
        );
    }

    #[test]
    fn dropping_uncommitted_staged_file_removes_it() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("target.stormmap");
        let staged = StagedFile::beside(&target);
        fs::write(staged.path(), b"partial").unwrap();
        let temp_path = staged.path().to_path_buf();
        assert!(temp_path.exists());

        drop(staged);

        assert!(!temp_path.exists());
        assert!(!target.exists());
    }

    #[test]
    fn staged_file_lives_beside_target() {
        let tmp = TempDir::new().unwrap();
        let target = tmp.path().join("target.stormmap");
        let staged = StagedFile::beside(&target);
        assert_eq!(staged.path().parent(), target.parent());
        let name = staged.path().file_name().unwrap().to_string_lossy();
        assert!(name.starts_with(".target.stormmap.") && name.ends_with(".tmp"));
    }
}
