import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { TagIcon } from "lucide-react";

import { CircularIcon } from "shared/components/common/circularIcon";
import { PreferencesGroup } from "shared/components/common/preferencesGroup";
import { Row } from "shared/components/common/row";
import type { GlobalEnvironment } from "shared/lib/pixi/global/list";

import { UninstallButton } from "@/components/actionButton";

import { environmentPackage } from "@/lib/environments";

export const Route = createFileRoute("/installed")({
  component: InstalledComponent,
});

function InstalledComponent() {
  const navigate = Route.useNavigate();
  const { environments, defaultChannels } =
    getRouteApi("__root__").useLoaderData();

  const packageLink = (environment: GlobalEnvironment) => {
    const pkg = environmentPackage(environment, defaultChannels);
    return pkg && (() => navigate({ to: "/package", search: pkg }));
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-pfx-l pb-pfx-l">
        <PreferencesGroup placeholder="No installed packages">
          {environments.map((environment) => (
            <Row
              key={environment.name}
              prefix={<CircularIcon icon="package" />}
              title={environment.name}
              // One package: its version. Several packages: each name with its version.
              meta={
                environment.version
                  ? [{ icon: TagIcon, label: environment.version }]
                  : undefined
              }
              subtitle={
                environment.version
                  ? undefined
                  : environment.dependencies
                      .map(({ name, version }) =>
                        version ? `${name} ${version}` : name,
                      )
                      .join(", ")
              }
              onClick={packageLink(environment)}
              suffix={<UninstallButton environment={environment} />}
            />
          ))}
        </PreferencesGroup>
      </div>
    </div>
  );
}
