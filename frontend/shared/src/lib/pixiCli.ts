import { invoke } from "#lib/platform";
import { createStore } from "#lib/settings";

export interface CliStatus {
  /** This build ships its own pixi, which can be installed as command line tool. */
  bundled: boolean;
  /** Path of an already installed pixi, if any. */
  installed: string | null;
  /** The app should offer the installation on its own (the installer could not ask). */
  prompt: boolean;
}

export type PathUpdate =
  | { kind: "unchanged" }
  | { kind: "updated"; detail: string }
  | { kind: "manual"; detail: string };

export interface CliInstallReport {
  path: string;
  copied: boolean;
  pathUpdate: PathUpdate;
}

export async function getCliStatus(): Promise<CliStatus> {
  return invoke<CliStatus>("pixi_cli_status");
}

export async function installCli(): Promise<CliInstallReport> {
  return invoke<CliInstallReport>("pixi_cli_install");
}

/** Tells the user what `installCli` did, and what is left to do. */
export function describeCliInstall({
  path,
  pathUpdate,
}: CliInstallReport): string {
  switch (pathUpdate.kind) {
    case "updated":
      return `Installed to ${path}. Open a new terminal to start using it.`;
    case "manual":
      return `Installed to ${path}. Add ${pathUpdate.detail} to your PATH to start using it.`;
    case "unchanged":
      return `Available at ${path}.`;
  }
}

const store = createStore("cli.json");

export async function isCliPromptDismissed(): Promise<boolean> {
  return (await store.get<boolean>("promptDismissed")) ?? false;
}

export async function dismissCliPrompt(): Promise<void> {
  await store.set("promptDismissed", true);
}
