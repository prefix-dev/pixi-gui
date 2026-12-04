use pixi_api::global::{EnvironmentName, EnvironmentUpdates, PackageUpdate};
use pixi_apps_backend_macros::command;
use serde::Serialize;

use crate::error::Error;
use crate::session::Session;
use crate::utils::{self, spawn_local};

#[derive(Serialize)]
pub struct EnvironmentUpdateResult {
    name: EnvironmentName,
    updated: Vec<PackageUpdate>,
    error: Option<Error>,
}

#[command]
pub async fn update_environments(
    session: Session,
    names: Option<Vec<EnvironmentName>>,
) -> Result<Vec<EnvironmentUpdateResult>, Error> {
    spawn_local(move || async move {
        let result = utils::global_context(session)
            .await?
            .update_environments(names)
            .await?;

        Ok(result
            .into_upgraded_packages()
            .into_iter()
            .map(|(name, outcome)| match outcome {
                Ok(updated) => EnvironmentUpdateResult {
                    name,
                    updated,
                    error: None,
                },
                Err(err) => EnvironmentUpdateResult {
                    name,
                    updated: Vec::new(),
                    error: Some(err.into()),
                },
            })
            .collect())
    })
    .await
}

#[command]
pub async fn check_environment_updates(
    session: Session,
    names: Option<Vec<EnvironmentName>>,
) -> Result<Vec<EnvironmentUpdates>, Error> {
    spawn_local(move || async move {
        Ok(utils::global_context(session)
            .await?
            .check_environment_updates(names)
            .await)
    })
    .await
}
