"use client";

import { ArrowClockwise, Desktop, Moon, Sun } from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/data";
import { Field, Input, Segmented } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { PageHeader } from "@/components/ui/page-header";
import { API_MODE } from "@/lib/api";
import { businessDateOf } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { businessDayWindow, clockLabel, formatBusinessDate } from "@/lib/format";
import { useResetDemo, useSettings, useUpdateSettings } from "@/lib/queries";
import { AccountSection, StaffSection } from "./staff-section";
import { useMounted, useOnChange } from "@/lib/hooks";

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-line py-8 first:border-t-0 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-2">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function SettingsView() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const [name, setName] = useState("");
  const [hour, setHour] = useState(4);
  const mounted = useMounted();
  const { theme, setTheme } = useTheme();
  const reset = useResetDemo();
  const [confirmReset, setConfirmReset] = useState(false);

  useOnChange(settings.data, (d) => {
    if (!d) return;
    setName(d.businessName);
    setHour(d.dayStartHour);
  });

  const dirty = settings.data && (name.trim() !== settings.data.businessName || hour !== settings.data.dayStartHour);
  const preview = settings.data ? businessDateOf(new Date(), { tz: settings.data.timezone, startHour: hour }) : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" description="Business configuration for this POS. There is a single staff role in this release." />
      <div className="rounded-[var(--radius-card)] border border-line bg-surface px-5 sm:px-8">
        <Section title="Business" description="Used for business dates, reports and exports.">
          {!settings.data ? (
            <Skeleton className="h-64" />
          ) : (
            <form
              className="flex max-w-xl flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return;
                update.mutate(
                  { businessName: name.trim(), dayStartHour: hour },
                  { onSuccess: () => toast.success("Settings saved", { description: "The change is recorded in the audit log." }) },
                );
              }}
            >
              <Field label="Business name" htmlFor="s-name" error={!name.trim() ? "Name is required" : null}>
                <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Timezone" htmlFor="s-tz" hint="Fixed for this location.">
                  <Input id="s-tz" value={settings.data.timezone} readOnly disabled />
                </Field>
                <Field label="Currency" htmlFor="s-cur">
                  <Input id="s-cur" value="Pakistani Rupee (PKR)" readOnly disabled />
                </Field>
              </div>
              <Field label="Business day starts at" htmlFor="s-hour">
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9">
                  {Array.from({ length: 9 }, (_, h) => (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={hour === h}
                      onClick={() => setHour(h)}
                      className={cn(
                        "press tabular h-10 rounded-[12px] border text-sm font-medium transition-colors",
                        hour === h ? "border-ink bg-ink text-bg" : "border-line bg-surface-2 text-ink-2 hover:text-ink",
                      )}
                    >
                      {clockLabel(h).replace(":00", "")}
                    </button>
                  ))}
                </div>
              </Field>
              <div className="rounded-[16px] border border-line bg-surface-2 p-4 text-sm">
                <p>
                  Each business date runs from <span className="font-semibold">{businessDayWindow(hour)}</span>.
                </p>
                {preview && (
                  <p className="mt-1 text-ink-2">
                    Right now that is <span className="font-medium text-ink">{formatBusinessDate(preview)}</span>.
                  </p>
                )}
                {hour !== settings.data.dayStartHour && (
                  <p className="mt-2 text-[13px] text-warning">
                    Existing orders keep the business date they were given. Only new orders and report boundaries use the new cutoff.
                  </p>
                )}
              </div>
              <div>
                <Button type="submit" variant="primary" disabled={!dirty || !name.trim()} loading={update.isPending}>
                  Save changes
                </Button>
              </div>
            </form>
          )}
        </Section>

        <Section title="Appearance" description="Light suits daytime service; dark is easier on the eyes on the terrace at night.">
          {mounted ? (
            <Segmented
              ariaLabel="Theme"
              value={(theme as "light" | "dark" | "system") ?? "system"}
              onChange={setTheme}
              options={[
                { value: "light", label: "Light", icon: <Sun /> },
                { value: "dark", label: "Dark", icon: <Moon /> },
                { value: "system", label: "Match device", icon: <Desktop /> },
              ]}
            />
          ) : (
            <Skeleton className="h-10 w-80" />
          )}
        </Section>

        <Section title="Your account" description="You are signed in as this person. Sign out from the account menu before handing over the till.">
          <AccountSection />
        </Section>

        <Section title="Staff accounts" description="Everyone who can sign in. There is a single role in this release, so any signed-in person can add, deactivate or reset accounts.">
          <StaffSection />
        </Section>

        <Section title="Data source" description="Where orders, menu and reports are read from.">
          <div className="flex max-w-xl flex-col gap-4">
            <div className="flex items-center justify-between rounded-[16px] border border-line p-4">
              <div>
                <p className="font-medium">{API_MODE === "mock" ? "Demo data in this browser" : "Live API"}</p>
                <p className="text-sm text-ink-2">
                  {API_MODE === "mock"
                    ? "A local mock with sample history. Set NEXT_PUBLIC_API_MODE=http to use the backend."
                    : process.env.NEXT_PUBLIC_API_URL ?? "/api"}
                </p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", API_MODE === "mock" ? "bg-warning-soft text-warning" : "bg-success-soft text-success")}>
                {API_MODE === "mock" ? "Mock" : "Live"}
              </span>
            </div>
            {API_MODE === "mock" && (
              <div>
                <Button variant="secondary" icon={<ArrowClockwise weight="bold" />} onClick={() => setConfirmReset(true)}>
                  Restore demo data
                </Button>
              </div>
            )}
          </div>
        </Section>
      </div>

      <Dialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        size="sm"
        title="Restore demo data?"
        description="Orders, customers, menu edits and audit history created in this browser will be replaced with fresh sample data. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>Keep my data</Button>
            <Button variant="danger" loading={reset.isPending} onClick={() => reset.mutate(undefined, { onSuccess: () => setConfirmReset(false) })}>
              Restore
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Only this browser is affected. Nothing is sent anywhere.</p>
      </Dialog>
    </div>
  );
}
