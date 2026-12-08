import { createFileRoute } from "@tanstack/react-router";
import { CompassIcon, SearchIcon, TagIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { CircularIcon } from "shared/components/common/circularIcon";
import { PreferencesGroup } from "shared/components/common/preferencesGroup";
import { Row } from "shared/components/common/row";
import { Input } from "shared/components/shadcn/input";
import { Spinner } from "shared/components/shadcn/spinner";
import { type PackageMetadata } from "shared/lib/pixi/default/package";
import { searchPackages } from "shared/lib/pixi/default/search";
import { channelLabel } from "shared/lib/utils";

import { PackageButton } from "@/components/actionButton";

export const Route = createFileRoute("/explore")({
  component: ExploreComponent,
  validateSearch: (search): { q?: string } => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
});

function ExploreComponent() {
  const { q = "" } = Route.useSearch();
  const query = q.trim();
  const navigate = Route.useNavigate();

  // The latest response, with the query it belongs to
  const [response, setResponse] = useState<{
    query: string;
    results?: PackageMetadata[];
    error?: string;
  } | null>(null);

  // Responses for an older query are not shown, and the debounce delay counts
  // as searching, so "No packages found" doesn't flash
  const current = response?.query === query ? response : null;
  const results = current?.results ?? null;
  const searchError = current?.error ?? "";

  useEffect(() => {
    if (!query) {
      return;
    }

    // Set by the cleanup once the search changes, so outdated results are dropped
    let cancelled = false;

    const timeoutId = setTimeout(() => {
      searchPackages(query)
        .then((results) => !cancelled && setResponse({ query, results }))
        .catch(
          (error) => !cancelled && setResponse({ query, error: String(error) }),
        );
    }, 150); // 150ms debounce

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [query]);

  const renderPackage = (pkg: PackageMetadata) => (
    <Row
      key={`${pkg.channel}/${pkg.name}`}
      prefix={<CircularIcon icon="package" />}
      title={pkg.name}
      meta={[
        ...(pkg.latest_version
          ? [{ icon: TagIcon, label: pkg.latest_version }]
          : []),
        { icon: CompassIcon, label: channelLabel(pkg.channel) },
      ]}
      subtitle={pkg.summary ?? undefined}
      onClick={() =>
        navigate({
          to: "/package",
          search: { name: pkg.name, channel: pkg.channel },
        })
      }
      suffix={<PackageButton pkg={pkg} />}
    />
  );

  const placeholder = searchError || "No packages found";

  return (
    <div className="flex h-full flex-col">
      {/* Outside of the scrolled results, so it stays at the top */}
      <div className="mx-auto flex h-15 w-full max-w-5xl px-pfx-l pb-pfx-sm">
        <Input
          autoFocus
          className="flex-1"
          placeholder="Search for packages…"
          value={q}
          // Typing replaces the history entry, so going back leaves the search
          onChange={(event) =>
            navigate({
              search: { q: event.target.value || undefined },
              replace: true,
            })
          }
          onKeyDown={(event) => {
            if (event.key === "Escape") navigate({ search: {}, replace: true });
          }}
          icon={<SearchIcon />}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-5xl flex-col px-pfx-l pb-pfx-l">
          {query &&
            (current ? (
              <PreferencesGroup placeholder={placeholder}>
                {(results ?? []).map(renderPackage)}
              </PreferencesGroup>
            ) : (
              <div className="flex flex-1 items-center justify-center">
                <Spinner className="size-8" />
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
