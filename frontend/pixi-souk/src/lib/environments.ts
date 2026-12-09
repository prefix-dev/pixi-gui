import { useSyncExternalStore } from "react";

import type { PackageMetadata } from "shared/lib/pixi/default/package";
import type { GlobalEnvironment } from "shared/lib/pixi/global/list";
import {
  type PackageUpdate,
  checkEnvironmentUpdates,
} from "shared/lib/pixi/global/update";

export type BusyAction = "install" | "uninstall" | "update";

let busy: ReadonlyMap<string, BusyAction> = new Map();
let updates: ReadonlyMap<string, PackageUpdate[]> = new Map();
let updatesCheck = 0;
let changedSinceCheck = new Set<string>();
let checkingUpdates = false;
let updatesChecked = false;
let updatesError: string | undefined;
const listeners = new Set<() => void>();

/** The key of an environment in `busy` */
const busyKey = (environmentName: string, channelUrl: string) =>
  `${channelUrl}/${environmentName}`;

export function isInstallable(pkg: PackageMetadata, platform: string | null) {
  return (
    platform === null ||
    pkg.platforms.some((p) => p === platform || p === "noarch")
  );
}

/** The URL of the channel an environment comes from, its first one */
export function environmentChannelUrl(environment: GlobalEnvironment): string {
  return environment.channels[0]?.url ?? "";
}

/** Marks the environment as being installed, uninstalled or updated, or as idle with `undefined` */
export function setBusyEnvironment(
  environmentName: string,
  channelUrl: string,
  action: BusyAction | undefined,
) {
  const key = busyKey(environmentName, channelUrl);
  const next = new Map(busy);
  if (action) {
    next.set(key, action);
  } else {
    next.delete(key);
  }
  busy = next;
  listeners.forEach((listener) => listener());
}

/** Checks all environments for updates in the background */
export function refreshUpdates() {
  const check = ++updatesCheck;
  changedSinceCheck = new Set();
  checkingUpdates = true;
  listeners.forEach((listener) => listener());
  checkEnvironmentUpdates()
    .then((result) => {
      if (check !== updatesCheck) return;
      updatesChecked = true;
      updatesError = undefined;
      updates = new Map(
        result
          .filter(({ name }) => !changedSinceCheck.has(name))
          .map(({ name, packages }) => [name, packages]),
      );
    })
    .catch((error) => {
      console.error("Failed to check for updates:", error);
      if (check !== updatesCheck) return;
      updatesError = String(error);
    })
    .finally(() => {
      if (check !== updatesCheck) return;
      checkingUpdates = false;
      listeners.forEach((listener) => listener());
    });
}

/** Drops the updates of `environmentNames`, e.g. once they are updated, until the next check */
export function dismissUpdates(environmentNames: string[]) {
  const next = new Map(updates);
  environmentNames.forEach((name) => {
    next.delete(name);
    changedSinceCheck.add(name);
  });
  updates = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What each busy environment is busy with; look it up with `environmentBusyAction` */
export function useBusyEnvironments(): ReadonlyMap<string, BusyAction> {
  return useSyncExternalStore(subscribe, () => busy);
}

/** What the environment is busy with in `busy`, from `useBusyEnvironments`, if anything */
export function environmentBusyAction(
  busy: ReadonlyMap<string, BusyAction>,
  environmentName: string,
  channelUrl: string,
): BusyAction | undefined {
  return busy.get(busyKey(environmentName, channelUrl));
}

/** Whether an environment named `environmentName` is busy, from any channel */
export function isBusyEnvironmentName(environmentName: string): boolean {
  return [...busy.keys()].some((key) => key.endsWith(`/${environmentName}`));
}

/** The direct dependencies of each environment with available updates */
export function useUpdates(): ReadonlyMap<string, PackageUpdate[]> {
  return useSyncExternalStore(subscribe, () => updates);
}

/** Whether a check for updates is running */
export function useCheckingUpdates(): boolean {
  return useSyncExternalStore(subscribe, () => checkingUpdates);
}

/** Whether a check for updates succeeded yet */
export function useUpdatesChecked(): boolean {
  return useSyncExternalStore(subscribe, () => updatesChecked);
}

/** The error of the last check for updates, if it failed */
export function useUpdatesError(): string | undefined {
  return useSyncExternalStore(subscribe, () => updatesError);
}

/** The environment providing the package `packageName` from the channel at `channelUrl` */
export function findEnvironment(
  environments: GlobalEnvironment[],
  packageName: string,
  channelUrl: string,
): GlobalEnvironment | undefined {
  return environments.find(
    (environment) =>
      environment.channels.some(({ url }) => url === channelUrl) &&
      environment.dependencies.some(
        (dependency) => dependency.name === packageName,
      ),
  );
}

/** The package whose page shows the environment, if it has just one */
export function environmentPackage(
  environment: GlobalEnvironment,
  defaultChannels: string[],
): { name: string; channel: string; environment: string } | undefined {
  const [pkg, ...rest] = environment.dependencies;
  const channel = environment.channels[0]?.channel ?? defaultChannels[0];
  if (!pkg || rest.length > 0 || !channel) return undefined;
  return { name: pkg.name, channel, environment: environment.name };
}
