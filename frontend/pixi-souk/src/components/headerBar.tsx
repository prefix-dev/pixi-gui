import {
  useCanGoBack,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  CircleArrowUpIcon,
  CompassIcon,
  PackageCheckIcon,
} from "lucide-react";

import { AppMenu } from "shared/components/common/appMenu";
import { Button } from "shared/components/shadcn/button";
import { Tabs, TabsList, TabsTrigger } from "shared/components/shadcn/tabs";

export function HeaderBar() {
  const router = useRouter();
  const navigate = useNavigate();
  const canGoBack = useCanGoBack();
  const { pathname } = useLocation();

  const view = ["/explore", "/installed", "/updates"].find(
    (view) => view === pathname,
  );

  const goBack = () => {
    if (canGoBack) {
      router.history.back();
    } else {
      navigate({ to: "/explore", replace: true });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-pfx-m px-pfx-l py-pfx-sm">
      <div className="flex-1">
        {!view && (
          <Button variant="ghost" size="icon" title="Back" onClick={goBack}>
            <ArrowLeftIcon />
          </Button>
        )}
      </div>
      <div className="h-12">
        {view && (
          <Tabs value={view} onValueChange={(to) => navigate({ to })}>
            <TabsList className="h-12 *:py-0">
              <TabsTrigger value="/explore">
                <CompassIcon />
                Explore
              </TabsTrigger>
              <TabsTrigger value="/installed">
                <PackageCheckIcon />
                Installed
              </TabsTrigger>
              <TabsTrigger value="/updates">
                <CircleArrowUpIcon />
                Updates
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </div>
      <div className="flex flex-1 justify-end">
        <AppMenu />
      </div>
    </div>
  );
}
