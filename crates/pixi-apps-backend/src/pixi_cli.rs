//! Installs the `pixi` executable which is bundled with the app as command line tool.
//!
//! Installer builds of the apps (DMG / NSIS) ship a `pixi` executable next to the app executable.
//! The apps themselves don't need it, they use `pixi_api`. It only exists so users are able to
//! get the `pixi` command without a separate installation: it gets copied to `~/.pixi/bin`,
//! and that directory is put on the user's `PATH`.

use std::path::{Path, PathBuf};

use miette::{Context, IntoDiagnostic, miette};
use pixi_apps_backend_macros::command;
use serde::Serialize;

use crate::error::Error;

/// File name of the pixi executable on this platform (`pixi` or `pixi.exe`).
const PIXI_EXE: &str = if cfg!(windows) { "pixi.exe" } else { "pixi" };

/// A pixi executable installed on this machine, ignoring the one bundled with the app.
pub fn installed_pixi() -> Option<PathBuf> {
    if let Ok(path) = which::which("pixi") {
        // The directory of the app itself could be on PATH, that doesn't count as "installed".
        if !is_bundled(&path) {
            return Some(path);
        }
    }

    // GUI apps often don't inherit the PATH of the user's shell (e.g. when started from the
    // macOS Finder), so look into the usual installation directories as well.
    well_known_bin_dirs()
        .into_iter()
        .map(|dir| dir.join(PIXI_EXE))
        .find(|path| path.is_file() && !is_bundled(path))
}

/// Directories pixi usually gets installed into, most specific first.
fn well_known_bin_dirs() -> Vec<PathBuf> {
    let home = home_dir();
    let mut dirs: Vec<PathBuf> = pixi_bin_dir().into_iter().collect();
    dirs.extend(home.as_ref().map(|home| home.join(".pixi").join("bin")));

    if cfg!(unix) {
        // Homebrew (Apple Silicon / Intel) and other package managers
        dirs.extend(["/opt/homebrew/bin", "/usr/local/bin"].map(PathBuf::from));
        // `cargo install` and tools following the XDG conventions
        dirs.extend(home.as_ref().map(|home| home.join(".cargo").join("bin")));
        dirs.extend(home.as_ref().map(|home| home.join(".local").join("bin")));
    }

    dirs
}

/// The pixi executable which is shipped next to the app executable, if any.
///
/// Only installer builds ship one, they are compiled with `PIXI_APPS_BUNDLED_PIXI` set (see
/// `scripts/build_installer.py`). Everywhere else a `pixi` next to the app is a coincidence,
/// e.g. in the `bin` directory of a conda environment, and must not be treated as ours.
pub fn bundled_pixi() -> Option<PathBuf> {
    option_env!("PIXI_APPS_BUNDLED_PIXI")?;

    let exe = std::env::current_exe().ok()?;
    let exe = dunce::canonicalize(&exe).unwrap_or(exe);
    let path = exe.parent()?.join(PIXI_EXE);
    path.is_file().then_some(path)
}

fn is_bundled(path: &Path) -> bool {
    let Some(bundled) = bundled_pixi() else {
        return false;
    };
    dunce::canonicalize(path).is_ok_and(|path| path == bundled)
}

/// The directory pixi installs itself into: `$PIXI_HOME/bin` or `~/.pixi/bin`.
fn pixi_bin_dir() -> Option<PathBuf> {
    let pixi_home = match std::env::var_os("PIXI_HOME") {
        Some(pixi_home) if !pixi_home.is_empty() => PathBuf::from(pixi_home),
        _ => home_dir()?.join(".pixi"),
    };
    Some(pixi_home.join("bin"))
}

/// Get the user's home directory.
fn home_dir() -> Option<PathBuf> {
    let var = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(var)
        .filter(|home| !home.is_empty())
        .map(PathBuf::from)
}

/// Whether the pixi command line tool can / should be installed.
#[derive(Debug, Clone, Serialize)]
pub struct CliStatus {
    /// This build ships its own pixi binary, which can be installed as command line tool.
    pub bundled: bool,
    /// Path of an already installed pixi, if any.
    pub installed: Option<String>,
    /// The app should offer the installation on its own (the installer was not able to ask).
    pub prompt: bool,
}

pub fn cli_status() -> CliStatus {
    let bundled = bundled_pixi().is_some();
    let installed = installed_pixi();

    CliStatus {
        bundled,
        // A DMG cannot run any code during installation, so the app has to ask on first start.
        // The Windows installer asks on its own.
        prompt: cfg!(target_os = "macos") && bundled && installed.is_none(),
        installed: installed.map(|path| path.to_string_lossy().into_owned()),
    }
}

/// How the user's `PATH` got changed to make `pixi` available.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", content = "detail", rename_all = "snake_case")]
pub enum PathUpdate {
    /// `PATH` already contained the directory, nothing was changed.
    Unchanged,
    /// `PATH` was updated, contains what got changed (e.g. the shell config file).
    Updated(String),
    /// `PATH` could not be updated automatically, contains the directory which needs to be added.
    Manual(String),
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliInstallReport {
    /// Location of the pixi executable.
    pub path: String,
    /// Whether the bundled pixi got copied (false if there already was a pixi).
    pub copied: bool,
    pub path_update: PathUpdate,
}

/// Install the bundled pixi as command line tool.
///
/// Copies the bundled binary to `~/.pixi/bin` (the same location the official pixi installer
/// uses, so `pixi self-update` keeps working) and adds that directory to the user's `PATH`.
/// An already existing pixi is never overwritten.
pub fn install_cli() -> miette::Result<CliInstallReport> {
    let bundled =
        bundled_pixi().ok_or_else(|| miette!("This build does not include a pixi executable"))?;
    let bin_dir = pixi_bin_dir().ok_or_else(|| miette!("Could not determine home directory"))?;
    let target = bin_dir.join(PIXI_EXE);

    // A pixi that lives somewhere else (e.g. installed via a system package manager) is left alone.
    if let Some(existing) = installed_pixi()
        && existing != target
    {
        return Ok(CliInstallReport {
            path: existing.to_string_lossy().into_owned(),
            copied: false,
            path_update: PathUpdate::Unchanged,
        });
    }

    let copied = !target.is_file();
    if copied {
        copy_executable(&bundled, &target)?;
    }

    Ok(CliInstallReport {
        path: target.to_string_lossy().into_owned(),
        copied,
        path_update: add_to_path(&bin_dir)?,
    })
}

/// Copy `source` to `target`, without ever leaving a partially written file at `target`.
fn copy_executable(source: &Path, target: &Path) -> miette::Result<()> {
    let dir = target
        .parent()
        .ok_or_else(|| miette!("Invalid target path '{}'", target.display()))?;
    std::fs::create_dir_all(dir)
        .into_diagnostic()
        .wrap_err_with(|| format!("Failed to create '{}'", dir.display()))?;

    let temp = dir.join(format!(".{PIXI_EXE}.{}.tmp", std::process::id()));
    let result = (|| -> std::io::Result<()> {
        // Copy the content instead of using `std::fs::copy`, which would also copy extended
        // attributes on macOS (e.g. the quarantine flag of a freshly downloaded app).
        let mut reader = std::fs::File::open(source)?;
        let mut writer = std::fs::File::create(&temp)?;
        std::io::copy(&mut reader, &mut writer)?;
        writer.sync_all()?;
        drop(writer);

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&temp, std::fs::Permissions::from_mode(0o755))?;
        }

        std::fs::rename(&temp, target)
    })();

    if result.is_err() {
        let _ = std::fs::remove_file(&temp);
    }

    result
        .into_diagnostic()
        .wrap_err_with(|| format!("Failed to copy pixi to '{}'", target.display()))
}

/// Make sure `bin_dir` is part of the `PATH` of newly started shells.
#[cfg(unix)]
fn add_to_path(bin_dir: &Path) -> miette::Result<PathUpdate> {
    let Some(home) = home_dir() else {
        return Ok(PathUpdate::Manual(bin_dir.display().to_string()));
    };
    let shell = login_shell();
    let Some((file, line)) = shell_config(&shell, &home, bin_dir) else {
        return Ok(PathUpdate::Manual(bin_dir.display().to_string()));
    };

    let content = match std::fs::read_to_string(&file) {
        Ok(content) => content,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => String::new(),
        Err(err) => {
            return Err(err)
                .into_diagnostic()
                .wrap_err_with(|| format!("Failed to read '{}'", file.display()));
        }
    };

    if content.lines().any(|existing| existing == line) {
        return Ok(PathUpdate::Unchanged);
    }

    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir)
            .into_diagnostic()
            .wrap_err_with(|| format!("Failed to create '{}'", dir.display()))?;
    }

    use std::io::Write;
    std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file)
        .and_then(|mut file| write!(file, "\n{line}\n"))
        .into_diagnostic()
        .wrap_err_with(|| format!("Failed to update '{}'", file.display()))?;

    Ok(PathUpdate::Updated(file.display().to_string()))
}

/// The shell config file and the line to add to it, to put `bin_dir` on the `PATH`.
///
/// Uses the same files and lines as the official pixi install script, so running both doesn't
/// result in duplicated entries.
#[cfg(unix)]
fn shell_config(shell: &str, home: &Path, bin_dir: &Path) -> Option<(PathBuf, String)> {
    let bin_dir = bin_dir.display();
    match shell {
        "bash" => Some((
            home.join(".bashrc"),
            format!("export PATH=\"{bin_dir}:$PATH\""),
        )),
        "zsh" => Some((
            home.join(".zshrc"),
            format!("export PATH=\"{bin_dir}:$PATH\""),
        )),
        "fish" => Some((
            home.join(".config/fish/config.fish"),
            format!("set -gx PATH \"{bin_dir}\" $PATH"),
        )),
        "tcsh" => Some((
            home.join(".tcshrc"),
            format!("set path = ( {bin_dir} $path )"),
        )),
        _ => None,
    }
}

/// Name of the user's login shell (e.g. `zsh`).
#[cfg(unix)]
fn login_shell() -> String {
    let shell = std::env::var_os("SHELL")
        .filter(|shell| !shell.is_empty())
        .map(PathBuf::from)
        .or_else(passwd_shell);

    shell
        .as_deref()
        .and_then(Path::file_name)
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// Login shell from the user database, for when `SHELL` isn't set (GUI apps on some systems).
#[cfg(unix)]
fn passwd_shell() -> Option<PathBuf> {
    use std::os::unix::ffi::OsStrExt;

    // SAFETY: `getpwuid` returns either null or a pointer to a valid, static `passwd` struct.
    // The shell is copied right away, before anything else could call into the passwd database.
    let shell = unsafe {
        let passwd = libc::getpwuid(libc::getuid());
        if passwd.is_null() || (*passwd).pw_shell.is_null() {
            return None;
        }
        std::ffi::CStr::from_ptr((*passwd).pw_shell).to_owned()
    };

    Some(PathBuf::from(std::ffi::OsStr::from_bytes(shell.as_bytes())))
}

/// Make sure `bin_dir` is part of the user's `PATH` environment variable.
#[cfg(windows)]
fn add_to_path(bin_dir: &Path) -> miette::Result<PathUpdate> {
    use winreg::{
        RegKey, RegValue,
        enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_EXPAND_SZ, REG_SZ},
    };

    const NAME: &str = "Path";

    let bin_dir = bin_dir.display().to_string();
    let environment = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags("Environment", KEY_READ | KEY_WRITE)
        .into_diagnostic()
        .wrap_err("Failed to open the user environment in the registry")?;

    // Read the raw value: it usually is a `REG_EXPAND_SZ` containing unexpanded references like
    // `%USERPROFILE%`, which have to be written back exactly as they are.
    let (current, vtype) = match environment.get_raw_value(NAME) {
        Ok(value) if matches!(value.vtype, REG_SZ | REG_EXPAND_SZ) => {
            (utf16_bytes_to_string(&value.bytes), value.vtype)
        }
        Ok(_) => {
            // Not a string, better don't touch it.
            return Ok(PathUpdate::Manual(bin_dir));
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => (String::new(), REG_EXPAND_SZ),
        Err(err) => {
            return Err(err)
                .into_diagnostic()
                .wrap_err("Failed to read the user PATH from the registry");
        }
    };

    let normalize = |entry: &str| entry.trim().trim_end_matches('\\').to_lowercase();
    if current
        .split(';')
        .any(|entry| normalize(entry) == normalize(&bin_dir))
    {
        return Ok(PathUpdate::Unchanged);
    }

    let mut updated = current.trim_end_matches(';').to_string();
    if !updated.is_empty() {
        updated.push(';');
    }
    updated.push_str(&bin_dir);

    environment
        .set_raw_value(
            NAME,
            &RegValue {
                bytes: string_to_utf16_bytes(&updated).into(),
                vtype,
            },
        )
        .into_diagnostic()
        .wrap_err("Failed to write the user PATH to the registry")?;

    broadcast_environment_change();

    Ok(PathUpdate::Updated("user PATH".into()))
}

/// Decode a registry string (UTF-16LE, usually NUL terminated).
#[cfg(windows)]
fn utf16_bytes_to_string(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
        .collect();
    let end = units
        .iter()
        .position(|unit| *unit == 0)
        .unwrap_or(units.len());
    String::from_utf16_lossy(&units[..end])
}

/// Encode a registry string (UTF-16LE, NUL terminated).
#[cfg(windows)]
fn string_to_utf16_bytes(value: &str) -> Vec<u8> {
    value
        .encode_utf16()
        .chain(std::iter::once(0))
        .flat_map(u16::to_le_bytes)
        .collect()
}

/// Tell running applications (most importantly Explorer) that the environment got changed,
/// so newly started terminals pick up the new `PATH` without logging out first.
#[cfg(windows)]
fn broadcast_environment_change() {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        HWND_BROADCAST, SMTO_ABORTIFHUNG, SendMessageTimeoutW, WM_SETTINGCHANGE,
    };

    let parameter: Vec<u16> = "Environment".encode_utf16().chain(Some(0)).collect();

    // SAFETY: `parameter` is a valid NUL terminated UTF-16 string which outlives the call.
    unsafe {
        SendMessageTimeoutW(
            HWND_BROADCAST,
            WM_SETTINGCHANGE,
            0,
            parameter.as_ptr() as isize,
            SMTO_ABORTIFHUNG,
            5000,
            std::ptr::null_mut(),
        );
    }
}

#[command]
pub fn pixi_cli_status() -> CliStatus {
    cli_status()
}

#[command]
pub async fn pixi_cli_install() -> Result<CliInstallReport, Error> {
    let report = tokio::task::spawn_blocking(install_cli)
        .await
        .into_diagnostic()??;
    Ok(report)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn shell_config_matches_pixi_install_script() {
        let home = Path::new("/home/paxton");
        let bin_dir = home.join(".pixi/bin");

        assert_eq!(
            shell_config("zsh", home, &bin_dir),
            Some((
                home.join(".zshrc"),
                "export PATH=\"/home/paxton/.pixi/bin:$PATH\"".to_string()
            ))
        );
        assert_eq!(
            shell_config("fish", home, &bin_dir),
            Some((
                home.join(".config/fish/config.fish"),
                "set -gx PATH \"/home/paxton/.pixi/bin\" $PATH".to_string()
            ))
        );
        assert_eq!(shell_config("nu", home, &bin_dir), None);
    }

    #[test]
    fn copy_executable_creates_parent_and_sets_mode() {
        use std::os::unix::fs::PermissionsExt;

        let dir = std::env::temp_dir().join(format!("pixi-gui-cli-test-{}", std::process::id()));
        let source = dir.join("source");
        let target = dir.join("nested/bin/pixi");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(&source, b"#!/bin/sh\n").unwrap();

        copy_executable(&source, &target).unwrap();

        assert_eq!(std::fs::read(&target).unwrap(), b"#!/bin/sh\n");
        let mode = std::fs::metadata(&target).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o755);
        // No temporary file is left behind
        assert_eq!(
            std::fs::read_dir(target.parent().unwrap()).unwrap().count(),
            1
        );

        std::fs::remove_dir_all(&dir).unwrap();
    }
}
