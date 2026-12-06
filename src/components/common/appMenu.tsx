import { Link } from "@tanstack/react-router";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AppWindowIcon,
  BookOpenTextIcon,
  BoxesIcon,
  EllipsisVerticalIcon,
  InfoIcon,
  SquareTerminalIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { AboutDialog } from "@/components/common/aboutDialog";
import { InstallCliDialog } from "@/components/pixi/installCliDialog";
import { Button } from "@/components/shadcn/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/shadcn/dropdown-menu";

import { getCliStatus } from "@/lib/pixi/cli";
import { openNewWindow } from "@/lib/window";

interface AppMenuProps {
  showChangeWorkspace?: boolean;
}

export function AppMenu({ showChangeWorkspace = false }: AppMenuProps) {
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const [isInstallCliDialogOpen, setIsInstallCliDialogOpen] = useState(false);
  const [canInstallCli, setCanInstallCli] = useState(false);

  // Only installer builds bundle a pixi which can be installed as command line tool
  useEffect(() => {
    getCliStatus()
      .then((status) => setCanInstallCli(status.bundled && !status.installed))
      .catch((error) => console.error("Failed to get pixi CLI status:", error));
  }, []);

  const handleNewWindow = async () => {
    try {
      await openNewWindow();
    } catch (error) {
      console.error("Failed to open new window:", error);
    }
  };

  const handleDocumentation = async () => {
    try {
      await openUrl("https://pixi.prefix.dev/");
    } catch (error) {
      console.error("Failed to open help URL:", error);
    }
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
        <DropdownMenuItem onClick={handleNewWindow}>
          <AppWindowIcon /> New Window
        </DropdownMenuItem>
        {canInstallCli && (
          <DropdownMenuItem onClick={() => setIsInstallCliDialogOpen(true)}>
            <SquareTerminalIcon /> Install Command Line Tool
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={handleDocumentation}>
          <BookOpenTextIcon /> Documentation
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setIsAboutDialogOpen(true)}>
          <InfoIcon /> About Pixi GUI
        </DropdownMenuItem>
      </DropdownMenuContent>

      {isAboutDialogOpen && (
        <AboutDialog
          open={true}
          onOpenChange={(open) => !open && setIsAboutDialogOpen(false)}
        />
      )}
      {isInstallCliDialogOpen && (
        <InstallCliDialog
          open={true}
          onOpenChange={(open) => !open && setIsInstallCliDialogOpen(false)}
          onInstalled={() => setCanInstallCli(false)}
        />
      )}
    </DropdownMenu>
  );
}
