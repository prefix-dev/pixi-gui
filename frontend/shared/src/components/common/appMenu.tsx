import { Link } from "@tanstack/react-router";
import {
  AppWindowIcon,
  BookOpenTextIcon,
  BoxesIcon,
  EllipsisVerticalIcon,
  InfoIcon,
  SquareTerminalIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { AboutDialog } from "#components/common/aboutDialog";
import { Button } from "#components/shadcn/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#components/shadcn/dropdown-menu";

import { describeCliInstall, getCliStatus, installCli } from "#lib/pixiCli";
import { platform } from "#lib/platform";
import { openExternal } from "#lib/utils";
import { getAppName } from "#lib/version";

interface AppMenuProps {
  showChangeWorkspace?: boolean;
  showNewWindow?: boolean;
}

export function AppMenu({
  showChangeWorkspace = false,
  showNewWindow = false,
}: AppMenuProps) {
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const [appName, setAppName] = useState<string>("");
  const [canInstallCli, setCanInstallCli] = useState(false);

  useEffect(() => {
    getAppName().then(setAppName);
  }, []);

  // Only installer builds bundle a pixi which can be installed as command line tool
  useEffect(() => {
    getCliStatus()
      .then((status) => setCanInstallCli(status.bundled && !status.installed))
      .catch((error) => console.error("Failed to get pixi CLI status:", error));
  }, []);

  const handleInstallCli = async () => {
    try {
      const report = await installCli();
      setCanInstallCli(false);
      toast.success("pixi command line tool installed", {
        description: describeCliInstall(report),
      });
    } catch (error) {
      toast.error(`Failed to install the pixi command line tool: ${error}`);
    }
  };

  const handleNewWindow = async () => {
    try {
      await platform.openNewWindow();
    } catch (error) {
      console.error("Failed to open new window:", error);
    }
  };

  const handleDocumentation = () => {
    openExternal("https://pixi.prefix.dev/");
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon">
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {showChangeWorkspace && (
          <DropdownMenuItem asChild>
            <Link to={"/"}>
              <BoxesIcon /> Change Workspace
            </Link>
          </DropdownMenuItem>
        )}
        {showChangeWorkspace && <DropdownMenuSeparator />}
        {showNewWindow && (
          <DropdownMenuItem onClick={handleNewWindow}>
            <AppWindowIcon /> New Window
          </DropdownMenuItem>
        )}
        {canInstallCli && (
          <DropdownMenuItem onClick={handleInstallCli}>
            <SquareTerminalIcon /> Install Command Line Tool
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={handleDocumentation}>
          <BookOpenTextIcon /> Documentation
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setIsAboutDialogOpen(true)}>
          <InfoIcon /> About {appName}
        </DropdownMenuItem>
      </DropdownMenuContent>

      {isAboutDialogOpen && (
        <AboutDialog
          open={true}
          onOpenChange={(open) => !open && setIsAboutDialogOpen(false)}
        />
      )}
    </DropdownMenu>
  );
}
