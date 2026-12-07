import { TanStackDevtools } from "@tanstack/react-devtools";
import { Outlet, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { useEffect } from "react";
import { toast } from "sonner";

import { ConnectionBanner } from "shared/components/common/connectionBanner";
import { showConfirm } from "shared/components/common/genericDialog";
import { answerConfirm } from "shared/lib/confirm";
import { subscribe } from "shared/lib/event";
import {
  describeCliInstall,
  dismissCliPrompt,
  getCliStatus,
  installCli,
  isCliPromptDismissed,
} from "shared/lib/pixiCli";
import "shared/styles/fonts.css";
import "shared/styles/globals.css";

export const Route = createRootRoute({
  component: RootComponent,
});

// Effects run twice in development (StrictMode), the user should only be asked once
let cliPromptStarted = false;

/** Offers to install the bundled pixi as command line tool, once. */
async function offerCliInstall() {
  if (cliPromptStarted) return;
  cliPromptStarted = true;

  const status = await getCliStatus();
  if (!status.bundled || status.installed) return;
  if (await isCliPromptDismissed()) return;

  const install = await showConfirm(
    "Install the pixi command line tool?",
    "Pixi GUI comes with its own copy of pixi. Install it to use the pixi command in your terminal as well. You can also do this later from the menu.",
    "Install",
    "Not Now",
  );
  await dismissCliPrompt();
  if (!install) return;

  try {
    const report = await installCli();
    toast.success("pixi command line tool installed", {
      description: describeCliInstall(report),
    });
  } catch (error) {
    toast.error(`Failed to install the pixi command line tool: ${error}`);
  }
}

function RootComponent() {
  // Listen for notifications
  useEffect(() => {
    const unsubscribe = subscribe("notification", (notification) => {
      switch (notification.level) {
        case "error":
          toast.error(notification.message);
          break;
        case "warning":
          toast.warning(notification.message);
          break;
        case "success":
          toast.success(notification.message);
          break;
        default:
          toast.info(notification.message);
          break;
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Listen for confirm requests
  useEffect(() => {
    const unsubscribeConfirm = subscribe(
      "confirm-request",
      async ({ id, title, message, okLabel, cancelLabel }) => {
        const value = await showConfirm(title, message, okLabel, cancelLabel);
        answerConfirm(id, value).catch((error) =>
          console.error("Failed to answer confirm request:", error),
        );
      },
    );

    return () => {
      unsubscribeConfirm();
    };
  }, []);

  // The installers don't ask for the pixi command line tool, the app does on its first start
  useEffect(() => {
    offerCliInstall().catch((error) =>
      console.error("Failed to offer the pixi CLI installation:", error),
    );
  }, []);

  // Listen for editors that failed to start
  useEffect(() => {
    const unsubscribeEditorError = subscribe("editor-failed", (payload) => {
      const reason =
        payload.exitCode != null
          ? `Exit code: ${payload.exitCode}`
          : payload.signal != null
            ? `Signal: ${payload.signal}`
            : "Unknown exit status";

      toast.error("Editor process error", {
        description: (
          <div className="flex flex-col gap-2 mt-1">
            <div>
              Process <code className="font-bold">{payload.command}</code>{" "}
              exited with an error in{" "}
              <code className="font-bold">{payload.environment}</code> (
              {payload.workspace}). [{reason}]
            </div>
            {payload.stderr.length > 0 && (
              <pre className="max-h-32 overflow-y-auto rounded bg-muted p-2 font-mono text-[11px] leading-tight whitespace-pre-wrap">
                {payload.stderr.join("\n")}
              </pre>
            )}
          </div>
        ),
        duration: 10000, // Give them extra time to read the error log
      });
    });

    return () => {
      unsubscribeEditorError();
    };
  }, []);

  return (
    <>
      <ConnectionBanner />
      <Outlet />
      {import.meta.env.DEV && (
        <TanStackDevtools
          config={{
            position: "bottom-left",
          }}
          plugins={[
            {
              name: "Tanstack Router",
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
      )}
    </>
  );
}
