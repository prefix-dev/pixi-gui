import { invoke } from "#lib/platform";

export interface PackageUpdate {
  name: string;
  installed: string;
  latest: string;
}

export interface EnvironmentUpdates {
  name: string;
  packages: PackageUpdate[];
}

export interface EnvironmentUpdateResult {
  name: string;
  updated: PackageUpdate[];
  error: string | null;
}

export function updateEnvironments(
  names: string[] | null = null,
): Promise<EnvironmentUpdateResult[]> {
  return invoke<EnvironmentUpdateResult[]>("global/update_environments", {
    names,
  });
}

export function checkEnvironmentUpdates(
  names: string[] | null = null,
): Promise<EnvironmentUpdates[]> {
  return invoke<EnvironmentUpdates[]>("global/check_environment_updates", {
    names,
  });
}
