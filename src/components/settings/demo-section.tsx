"use client";

import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/data";
import { Switch } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { DEMO, HAS_SERVER } from "@/lib/demo";
import { leaveDemo, startDemo } from "@/lib/demo-switch";
import { useMounted } from "@/lib/hooks";
import { useResetDemo } from "@/lib/queries";

/** Turns demo data on or off for this device, and starts the demo over. */
export function DemoSection({ ready }: { ready: boolean }) {
  const mounted = useMounted();
  const reset = useResetDemo();
  const [switching, setSwitching] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  // The "Demo" label in the header links here; wait until the sections above have their height.
  useEffect(() => {
    if (ready && mounted && window.location.hash === "#demo") root.current?.scrollIntoView({ block: "center" });
  }, [ready, mounted]);
  if (!mounted) return <Skeleton className="h-20 max-w-xl" />;

  const change = (on: boolean) => {
    if (switching || on === DEMO) return;
    setSwitching(true);
    // Let the switch finish moving before the page reloads.
    setTimeout(() => {
      try {
        if (on) startDemo();
        else leaveDemo();
      } catch {
        setSwitching(false);
        toast.error("Demo data couldn't be turned on", { description: "This browser isn't letting the portal save data on this device." });
      }
    }, 220);
  };

  return (
    <div ref={root} className="flex max-w-xl scroll-mt-28 flex-col gap-4">
      <div className="flex items-center justify-between gap-4 rounded-[16px] border border-line p-4">
        <div>
          <p className="text-sm font-medium">Use demo data</p>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {!HAS_SERVER
              ? "Always on here, because this copy of the portal isn't connected to a server."
              : DEMO
                ? "On. Turn it off to go back to your real orders and sign-in."
                : "Off. Turning it on opens a sample restaurant. Your real orders aren't touched."}
          </p>
        </div>
        <Switch checked={switching ? !DEMO : DEMO} onChange={change} disabled={!HAS_SERVER || switching} label="Use demo data" />
      </div>
      {DEMO && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={<ArrowCounterClockwise weight="bold" />} onClick={() => setConfirm(true)}>
            Start the demo over
          </Button>
          <p className="text-[13px] text-ink-3">Changes made in the demo stay on this device.</p>
        </div>
      )}
      <Dialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Start the demo over?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep changes
            </Button>
            <Button variant="primary" loading={reset.isPending} onClick={() => reset.mutate(undefined, { onSuccess: () => setConfirm(false) })}>
              Start over
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">
          Every order, price and setting changed in the demo goes back to the original sample data. Your real data isn&apos;t affected.
        </p>
      </Dialog>
    </div>
  );
}
