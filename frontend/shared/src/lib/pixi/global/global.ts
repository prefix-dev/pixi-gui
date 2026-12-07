import { invoke } from "#lib/platform";

export function getManifest(): Promise<string> {
  return invoke<string>("global/manifest");
}

export function openShortcut(name: string): Promise<void> {
  return invoke<void>("global/open_shortcut", { name });
}
