import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/shadcn/dialog";

import { type CliInstallReport, installCli } from "@/lib/pixi/cli";

interface InstallCliDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInstalled?: () => void;
}

function describe({ path, path_update }: CliInstallReport): string {
  switch (path_update.kind) {
    case "updated":
      return `Installed to ${path}. Open a new terminal to start using it.`;
    case "manual":
      return `Installed to ${path}. Add ${path_update.detail} to your PATH to start using it.`;
    case "unchanged":
      return `Available at ${path}.`;
  }
}

export function InstallCliDialog({
  open,
  onOpenChange,
  onInstalled,
}: InstallCliDialogProps) {
  const [isInstalling, setIsInstalling] = useState(false);
  const [error, setError] = useState("");

  const handleInstall = async () => {
    setError("");
    setIsInstalling(true);

    try {
      const report = await installCli();
      toast.success("pixi command line tool installed", {
        description: describe(report),
      });
      onInstalled?.();
      onOpenChange(false);
    } catch (err) {
      setError(`Failed to install pixi: ${err}`);
    } finally {
      setIsInstalling(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Install the pixi command line tool?</DialogTitle>
          <DialogDescription>
            Pixi GUI comes with its own copy of pixi. Install it to use the{" "}
            <code>pixi</code> command in your terminal as well.
          </DialogDescription>
        </DialogHeader>

        {error && <p className="text-destructive">{error}</p>}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            Not Now
          </Button>
          <Button type="button" disabled={isInstalling} onClick={handleInstall}>
            {isInstalling ? "Installing…" : "Install"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
