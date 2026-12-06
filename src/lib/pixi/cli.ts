import { invoke } from "@tauri-apps/api/core";
import { LazyStore } from "@tauri-apps/plugin-store";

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
  path_update: PathUpdate;
}

export async function getCliStatus(): Promise<CliStatus> {
  return invoke<CliStatus>("pixi_cli_status");
}

export async function installCli(): Promise<CliInstallReport> {
  return invoke<CliInstallReport>("install_pixi_cli");
}

const store = new LazyStore("cli.json");

export async function isCliPromptDismissed(): Promise<boolean> {
  return (await store.get<boolean>("promptDismissed")) ?? false;
}

export async function dismissCliPrompt(): Promise<void> {
  await store.set("promptDismissed", true);
  await store.save();
}
