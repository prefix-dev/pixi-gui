use std::path::PathBuf;
use std::process::Stdio;
use std::str::FromStr;

use pixi_api::global::EnvironmentName;
use pixi_api::rattler_conda_types::menuinst::Tracker;
use pixi_apps_backend_macros::command;
use tokio::process::Command;

use crate::error::Error;
use crate::session::Session;
use crate::utils::{self, spawn_local};

#[command]
pub async fn manifest(session: Session) -> Result<PathBuf, Error> {
    let context = utils::global_context(session).await?;
    Ok(context.manifest_path())
}

/// Opens the first menu shortcut installed for a global environment
#[command]
pub async fn open_shortcut(session: Session, name: String) -> Result<(), Error> {
    let mut command = spawn_local(move || async move {
        let env_name = EnvironmentName::from_str(&name)?;
        let environment = utils::global_context(session)
            .await?
            .get_environment(&env_name)
            .await?;

        environment
            .records
            .iter()
            .filter(|record| environment.shortcuts.contains(record.name()))
            .flat_map(|record| &record.installed_system_menus)
            .find_map(|tracker| match tracker {
                #[cfg(target_os = "macos")]
                Tracker::MacOs(tracker) => {
                    let mut command = Command::new("open");
                    command.arg(&tracker.app_folder);
                    Some(command)
                }
                #[cfg(target_os = "linux")]
                Tracker::Linux(tracker) => {
                    let mut command = Command::new("gio");
                    command.arg("launch").arg(tracker.paths.first()?);
                    Some(command)
                }
                #[cfg(target_os = "windows")]
                Tracker::Windows(tracker) => {
                    use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;
                    let mut command = Command::new("cmd");
                    command
                        .args(["/C", "start", ""])
                        .arg(tracker.shortcuts.first()?)
                        .creation_flags(CREATE_NO_WINDOW);
                    Some(command)
                }
                _ => None,
            })
            .ok_or_else(|| Error::from(miette::miette!("no shortcut installed for '{name}'")))
    })
    .await?;

    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let status = command
        .status()
        .await
        .map_err(|err| miette::miette!("failed to launch the shortcut: {err}"))?;

    if !status.success() {
        return Err(miette::miette!("launching the shortcut failed ({status})").into());
    }

    Ok(())
}
