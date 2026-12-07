import { createFileRoute } from "@tanstack/react-router";
import { sampleSize } from "es-toolkit";
import {
  CodeIcon,
  CompassIcon,
  CpuIcon,
  DatabaseIcon,
  FlaskConicalIcon,
  PackageIcon,
  SearchIcon,
  SparklesIcon,
  TagIcon,
  TerminalIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Chip } from "shared/components/common/chip";
import { CircularIcon } from "shared/components/common/circularIcon";
import { PreferencesGroup } from "shared/components/common/preferencesGroup";
import { Row } from "shared/components/common/row";
import { Input } from "shared/components/shadcn/input";
import { Spinner } from "shared/components/shadcn/spinner";
import {
  type PackageMetadata,
  packageMetadata,
} from "shared/lib/pixi/default/package";
import { searchPackages } from "shared/lib/pixi/default/search";
import { channelLabel, cn } from "shared/lib/utils";

import { PackageButton } from "@/components/actionButton";

import curated from "@/lib/curated.json";

export const Route = createFileRoute("/explore")({
  component: ExploreComponent,
  validateSearch: (search): { q?: string } => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
});

const headerIcons = [
  // Beside the title
  {
    icon: SparklesIcon,
    className: "top-3 right-[calc(50%+13rem)] size-4 text-pfx-primary-alt",
  },
  {
    icon: TerminalIcon,
    className:
      "top-10 right-[calc(50%+15rem)] size-6 rotate-6 text-pfx-primary-alt",
  },
  {
    icon: PackageIcon,
    className:
      "top-2 right-[calc(50%+20rem)] size-8 -rotate-12 text-pfx-secondary opacity-45",
  },
  {
    icon: SparklesIcon,
    className:
      "top-3 left-[calc(50%+13rem)] size-4 text-pfx-secondary opacity-50",
  },
  {
    icon: CpuIcon,
    className:
      "top-10 left-[calc(50%+15rem)] size-6 -rotate-12 text-pfxgsl-500 opacity-45",
  },
  {
    icon: DatabaseIcon,
    className:
      "top-2 left-[calc(50%+20rem)] size-8 rotate-12 text-pfx-secondary opacity-45",
  },
  // Beside the suggestions
  {
    icon: FlaskConicalIcon,
    className:
      "top-44 right-[calc(50%+19rem)] size-7 rotate-12 text-pfxgsl-500 opacity-45",
  },
  {
    icon: CodeIcon,
    className:
      "top-44 left-[calc(50%+19rem)] size-7 -rotate-6 text-pfx-primary-alt",
  },
];

function ExploreComponent() {
  const { q = "" } = Route.useSearch();
  const query = q.trim();
  const navigate = Route.useNavigate();

  // Picked once per visit, so the sections stay put while searching
  const [sections] = useState(() =>
    curated.sections.map(({ title, packages }) => ({
      title,
      packages: sampleSize(packages, 4),
    })),
  );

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

  const setQuery = (q: string) =>
    // Typing replaces the history entry, so going back leaves the search
    navigate({ search: { q: q || undefined }, replace: true });

  const placeholder = searchError || "No packages found";

  return (
    <div className="h-full overflow-x-hidden overflow-y-auto">
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col px-pfx-l pb-pfx-l">
        <div
          aria-hidden
          className={cn(
            "pointer-events-none transition-opacity duration-200 ease-out motion-reduce:transition-none",
            query && "opacity-0",
          )}
        >
          {headerIcons.map(({ icon: Icon, className }) => (
            <Icon
              key={className}
              strokeWidth={1.75}
              className={cn("absolute", className)}
            />
          ))}
        </div>
        <div
          aria-hidden={!!query}
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
            query ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <h2 className="pt-pfx-ml pb-pfx-s text-center font-display text-3xl">
              Search the Conda Ecosystem
            </h2>
          </div>
        </div>
        <div className="sticky top-0 z-10 flex justify-center py-pfx-m before:absolute before:inset-y-0 before:right-[calc(-50vw+50%)] before:left-[calc(-50vw+50%)] before:-z-10 before:bg-pfxgsl-50 dark:before:bg-pfxgsd-800">
          <Input
            autoFocus
            className="w-full max-w-xl"
            placeholder="Search for packages…"
            value={q}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
            icon={<SearchIcon />}
          />
        </div>
        {query &&
          (current ? (
            <PreferencesGroup placeholder={placeholder}>
              {(results ?? []).map((pkg) => (
                <PackageRow key={`${pkg.channel}/${pkg.name}`} pkg={pkg} />
              ))}
            </PreferencesGroup>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <Spinner className="size-8" />
            </div>
          ))}
        <div className={query ? "hidden" : undefined}>
          <ul className="mx-auto flex max-w-xl flex-wrap justify-center gap-pfx-s py-pfx-s">
            {curated.suggestedQueries.map((suggestion) => (
              <Chip
                key={suggestion}
                title={suggestion}
                size="sm"
                onClick={() => setQuery(suggestion)}
              />
            ))}
          </ul>
          {sections.map(({ title, packages }) => (
            <CuratedSection key={title} title={title} packages={packages} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CuratedSection({
  title,
  packages,
}: {
  title: string;
  packages: string[];
}) {
  const [loaded, setLoaded] = useState<PackageMetadata[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled(
      packages.map((name) => packageMetadata(name, "conda-forge")),
    ).then((results) => {
      if (cancelled) return;
      setLoaded(
        results.flatMap((result) =>
          result.status === "fulfilled" ? [result.value] : [],
        ),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [packages]);

  return (
    <PreferencesGroup
      title={title}
      placeholder={loaded ? "Couldn't load packages" : "Loading…"}
    >
      {(loaded ?? []).map((pkg) => (
        <PackageRow key={pkg.name} pkg={pkg} />
      ))}
    </PreferencesGroup>
  );
}

function PackageRow({ pkg }: { pkg: PackageMetadata }) {
  const navigate = Route.useNavigate();
  return (
    <Row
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
}
