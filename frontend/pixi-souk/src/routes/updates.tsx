import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  RefreshCwIcon,
  TagIcon,
} from "lucide-react";

import { CircularIcon } from "shared/components/common/circularIcon";
import { PreferencesGroup } from "shared/components/common/preferencesGroup";
import { Row } from "shared/components/common/row";
import { Button } from "shared/components/shadcn/button";
import { Spinner } from "shared/components/shadcn/spinner";
import type { GlobalEnvironment } from "shared/lib/pixi/global/list";
import { cn } from "shared/lib/utils";

import { UpdateAllButton, UpdateButton } from "@/components/actionButton";

import {
  environmentPackage,
  refreshUpdates,
  useCheckingUpdates,
  useUpdates,
  useUpdatesChecked,
  useUpdatesError,
} from "@/lib/environments";

export const Route = createFileRoute("/updates")({
  component: UpdatesComponent,
});

function UpdatesComponent() {
  const navigate = Route.useNavigate();
  const { environments, defaultChannels } =
    getRouteApi("__root__").useLoaderData();
  const updates = useUpdates();
  const checking = useCheckingUpdates();
  const checked = useUpdatesChecked();
  const error = useUpdatesError();

  const outdated = environments.filter((environment) =>
    updates.has(environment.name),
  );

  const title = outdated.length
    ? `${outdated.length} ${outdated.length === 1 ? "Update" : "Updates"} Available`
    : error
      ? "Couldn't Check for Updates"
      : checked
        ? "No Updates Available"
        : "Checking for Updates…";

  const packageLink = (environment: GlobalEnvironment) => {
    const pkg = environmentPackage(environment, defaultChannels);
    return pkg && (() => navigate({ to: "/package", search: pkg }));
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-5xl flex-col px-pfx-l pb-pfx-l">
        <div
          className={cn(
            "flex flex-col items-center gap-pfx-m pt-pfx-ml pb-pfx-l",
            !outdated.length && "flex-1 justify-center",
          )}
        >
          {!outdated.length && error && (
            <CircleAlertIcon className="size-16 text-destructive" />
          )}
          {!outdated.length && !error && checked && (
            <CircleCheckIcon className="size-16" />
          )}
          <h2 className="pb-pfx-s font-display text-3xl">{title}</h2>
          {error && <p className="text-muted-foreground">{error}</p>}
          <div className="flex gap-pfx-s">
            <UpdateAllButton labeled />
            <Button
              variant="secondary"
              disabled={checking}
              onClick={refreshUpdates}
            >
              {checking ? <Spinner /> : <RefreshCwIcon />}
              Check for Updates
            </Button>
          </div>
        </div>
        {outdated.length > 0 && (
          <PreferencesGroup>
            {outdated.map((environment) => (
              <Row
                key={environment.name}
                prefix={<CircularIcon icon="package" />}
                title={environment.name}
                meta={
                  environment.dependencies.length === 1
                    ? (updates.get(environment.name) ?? []).map((pkg) => ({
                        icon: TagIcon,
                        label: `${pkg.installed} → ${pkg.latest}`,
                      }))
                    : undefined
                }
                subtitle={
                  environment.dependencies.length === 1
                    ? undefined
                    : (updates.get(environment.name) ?? [])
                        .map(
                          (pkg) =>
                            `${pkg.name} ${pkg.installed} → ${pkg.latest}`,
                        )
                        .join(", ")
                }
                onClick={packageLink(environment)}
                suffix={<UpdateButton environment={environment} />}
              />
            ))}
          </PreferencesGroup>
        )}
      </div>
    </div>
  );
}
