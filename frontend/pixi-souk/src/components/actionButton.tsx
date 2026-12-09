import { getRouteApi, useRouter } from "@tanstack/react-router";
import { CircleArrowUpIcon, DownloadIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { showConfirm } from "shared/components/common/genericDialog";
import { Button } from "shared/components/shadcn/button";
import { Spinner } from "shared/components/shadcn/spinner";
import type { PackageMetadata } from "shared/lib/pixi/default/package";
import { installEnvironment } from "shared/lib/pixi/global/install";
import type { GlobalEnvironment } from "shared/lib/pixi/global/list";
import { uninstallEnvironment } from "shared/lib/pixi/global/uninstall";
import { updateEnvironments } from "shared/lib/pixi/global/update";
import { channelLabel } from "shared/lib/utils";

import {
  dismissUpdates,
  environmentBusyAction,
  environmentChannelUrl,
  findEnvironment,
  isBusyEnvironmentName,
  isInstallable,
  setBusyEnvironment,
  useBusyEnvironments,
  useUpdates,
} from "@/lib/environments";

type Router = ReturnType<typeof useRouter>;

/** Reloads the installed environments */
const reloadEnvironments = (router: Router) =>
  router.invalidate({
    sync: true,
    filter: (match) => match.routeId === "__root__",
  });

type BaseProps = {
  icon: ReactNode;
  label: string;
  /** Tooltip of the unlabeled button; the label by default */
  title?: string;
  /** Tooltip while the action is running, e.g. "Installing…" */
  runningTitle: string;
  /** Disables the button, as one of its environments is busy */
  busy: boolean;
  /** Shows progress, as this button's action is running */
  running: boolean;
  /** Shows the labeled button less prominently than a primary action */
  secondary?: boolean;
  /** Disables the button, as its action can't be done, e.g. installing a package without a build for this machine */
  disabled?: boolean;
  /** Shows the label next to the icon */
  labeled?: boolean;
  onClick: () => void;
};

function ActionButtonBase(props: BaseProps) {
  const icon = props.running ? <Spinner /> : props.icon;
  return props.labeled ? (
    <Button
      variant={props.secondary ? "secondary" : "default"}
      disabled={props.busy || props.disabled}
      onClick={props.onClick}
    >
      {icon}
      {props.label}
    </Button>
  ) : (
    <Button
      size="icon"
      variant="ghost"
      title={props.running ? props.runningTitle : (props.title ?? props.label)}
      disabled={props.busy || props.disabled}
      onClick={props.onClick}
    >
      {icon}
    </Button>
  );
}

/** Installs the package, or uninstalls the environment providing it */
export function PackageButton({
  pkg,
  labeled,
}: {
  pkg: PackageMetadata;
  labeled?: boolean;
}) {
  const { environments } = getRouteApi("__root__").useLoaderData();
  const environment = findEnvironment(environments, pkg.name, pkg.channel_url);

  return environment ? (
    <UninstallButton environment={environment} labeled={labeled} />
  ) : (
    <InstallButton pkg={pkg} labeled={labeled} />
  );
}

/** Installs the package into an environment of its own name */
export function InstallButton({
  pkg,
  labeled,
}: {
  pkg: PackageMetadata;
  labeled?: boolean;
}) {
  const router = useRouter();
  const { environments, defaultChannels, platform } =
    getRouteApi("__root__").useLoaderData();
  const installable = isInstallable(pkg, platform);
  const busyAction = environmentBusyAction(
    useBusyEnvironments(),
    pkg.name,
    pkg.channel_url,
  );

  const install = async () => {
    if (!defaultChannels.includes(pkg.channel)) {
      const confirmed = await showConfirm(
        "Install from a Non-Default Channel?",
        `"${pkg.name}" comes from "${channelLabel(pkg.channel)}", which isn't one of your default channels. ` +
          "Installed packages can run any code on your computer, so only install from channels you trust. " +
          "Install it anyway?",
        "Install",
      );
      if (!confirmed) return;
    }

    // Another environment already has the name, e.g. one with a package of the same name from
    // another channel. pixi would add the package to that environment, from its channels.
    if (
      environments.some((environment) => environment.name === pkg.name) ||
      isBusyEnvironmentName(pkg.name)
    ) {
      toast.error(
        `Can't install ${pkg.name}: an environment named "${pkg.name}" already exists`,
      );
      return;
    }

    setBusyEnvironment(pkg.name, pkg.channel_url, "install");
    try {
      // Pin the package to its channel, but keep the default channels for its dependencies.
      // The package's channel stays first, as it identifies the environment's origin.
      await installEnvironment(
        pkg.name,
        { [pkg.name]: { channel: pkg.channel } },
        {
          channels: [
            pkg.channel,
            ...defaultChannels.filter((channel) => channel !== pkg.channel),
          ],
          platform: null,
          expose: [],
          with: [],
          force_reinstall: false,
          no_shortcuts: false,
        },
      );
      await reloadEnvironments(router);
      toast.success(`Successfully installed ${pkg.name}`);
    } catch (error) {
      toast.error(`Failed to install ${pkg.name}: ${error}`);
    } finally {
      setBusyEnvironment(pkg.name, pkg.channel_url, undefined);
    }
  };

  return (
    <ActionButtonBase
      icon={<DownloadIcon />}
      label="Install"
      runningTitle="Installing…"
      busy={busyAction !== undefined}
      running={busyAction === "install"}
      disabled={!installable}
      labeled={labeled}
      onClick={() => void install()}
    />
  );
}

/** Uninstalls the environment */
export function UninstallButton({
  environment,
  labeled,
}: {
  environment: GlobalEnvironment;
  labeled?: boolean;
}) {
  const router = useRouter();
  const { name } = environment;
  const channelUrl = environmentChannelUrl(environment);
  const busyAction = environmentBusyAction(
    useBusyEnvironments(),
    name,
    channelUrl,
  );

  const uninstall = async () => {
    const confirmed = await showConfirm(
      "Uninstall Package",
      `Uninstall "${name}" and remove its environment?`,
      "Uninstall",
    );
    if (!confirmed) return;

    setBusyEnvironment(name, channelUrl, "uninstall");
    try {
      await uninstallEnvironment(name);
      await reloadEnvironments(router);
      dismissUpdates([name]);
      toast.success(`Successfully uninstalled ${name}`);
    } catch (error) {
      toast.error(`Failed to uninstall ${name}: ${error}`);
    } finally {
      setBusyEnvironment(name, channelUrl, undefined);
    }
  };

  return (
    <ActionButtonBase
      icon={<Trash2Icon className="text-destructive" />}
      label="Uninstall"
      runningTitle="Uninstalling…"
      busy={busyAction !== undefined}
      running={busyAction === "uninstall"}
      secondary
      labeled={labeled}
      onClick={() => void uninstall()}
    />
  );
}

/** Updates the environments, then reports each environment's outcome */
async function update(router: Router, environments: GlobalEnvironment[]) {
  for (const environment of environments) {
    setBusyEnvironment(
      environment.name,
      environmentChannelUrl(environment),
      "update",
    );
  }
  try {
    const results = await updateEnvironments(
      environments.map((environment) => environment.name),
    );
    await reloadEnvironments(router);

    dismissUpdates(
      results.filter(({ error }) => !error).map(({ name }) => name),
    );

    for (const { name, updated, error } of results) {
      if (error) {
        toast.error(`Failed to update ${name}: ${error}`);
      } else if (updated.length > 0) {
        toast.success(`Updated ${name}`);
      } else {
        toast.success(`${name} is already up to date`);
      }
    }
  } catch (error) {
    toast.error(`Failed to update: ${error}`);
  } finally {
    for (const environment of environments) {
      setBusyEnvironment(
        environment.name,
        environmentChannelUrl(environment),
        undefined,
      );
    }
  }
}

/** Updates the environment; only shown while updates are available */
export function UpdateButton({
  environment,
  labeled,
}: {
  environment: GlobalEnvironment;
  labeled?: boolean;
}) {
  const router = useRouter();
  const hasUpdates = useUpdates().has(environment.name);
  const busyAction = environmentBusyAction(
    useBusyEnvironments(),
    environment.name,
    environmentChannelUrl(environment),
  );

  if (!hasUpdates && busyAction !== "update") return null;

  return (
    <ActionButtonBase
      icon={<CircleArrowUpIcon />}
      label="Update"
      runningTitle="Updating…"
      secondary
      busy={busyAction !== undefined}
      running={busyAction === "update"}
      labeled={labeled}
      onClick={() => void update(router, [environment])}
    />
  );
}

/** Updates every environment with available updates; only shown while there are any */
export function UpdateAllButton({ labeled }: { labeled?: boolean }) {
  const router = useRouter();
  const { environments } = getRouteApi("__root__").useLoaderData();
  const updates = useUpdates();
  const busy = useBusyEnvironments();

  const outdated = environments.filter((environment) =>
    updates.has(environment.name),
  );
  if (!outdated.length) return null;

  // Leaves out the environments already busy, e.g. updating through their own button
  const idle = outdated.filter(
    (environment) =>
      environmentBusyAction(
        busy,
        environment.name,
        environmentChannelUrl(environment),
      ) === undefined,
  );

  // No progress here, as each environment's own button shows it
  return (
    <ActionButtonBase
      icon={<CircleArrowUpIcon />}
      label="Install All Updates"
      runningTitle="Updating…"
      busy={!idle.length}
      running={false}
      labeled={labeled}
      onClick={() => void update(router, idle)}
    />
  );
}
