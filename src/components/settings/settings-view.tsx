"use client";

import { Desktop, Moon, Printer, Sun } from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/data";
import { Field, Input, Segmented, Switch } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { businessDateOf } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { businessDayWindow, clockLabel, formatBusinessDate } from "@/lib/format";
import { printHtml, setPrintPrefs, usePrintPrefs } from "@/lib/print";
import { useSettings, useUpdateSettings } from "@/lib/queries";
import { testSlipHtml } from "@/lib/receipt";
import { switchTheme } from "@/lib/theme-switch";
import { AccountSection, StaffSection } from "./staff-section";
import { useMounted } from "@/lib/hooks";
import { DemoSection } from "./demo-section";
import { TablesSection } from "./tables-section";

function Section({ id, title, description, children }: { id?: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 grid gap-5 border-t border-line py-8 first:border-t-0 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-2">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function PrintingSection({ business }: { business: string }) {
  const prefs = usePrintPrefs();
  const rows = [
    ["items", "Print a slip when items are added", "Lists only the new items. Items added within a second or two share one slip."],
    ["receipt", "Print the receipt when an order is completed", "Every item, the total and the payment. Completed orders can be printed again from their page."],
  ] as const;
  return (
    <div className="flex max-w-xl flex-col gap-5">
      <ul className="divide-y divide-line rounded-[16px] border border-line">
        {rows.map(([key, label, hint]) => (
          <li key={key} className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium">{label}</p>
              <p className="mt-0.5 text-[13px] text-ink-2">{hint}</p>
            </div>
            <Switch checked={prefs[key]} onChange={(v) => setPrintPrefs({ [key]: v })} label={label} />
          </li>
        ))}
      </ul>
      <div>
        <Button variant="secondary" icon={<Printer weight="bold" />} onClick={() => void printHtml(testSlipHtml(business))}>
          Print a test
        </Button>
      </div>
    </div>
  );
}

export function SettingsView() {
  const settings = useSettings();
  const update = useUpdateSettings();
  // Edits on top of the saved values; null means "not edited". Reading the
  // saved value directly means the form is filled even when settings were
  // already cached before this page opened.
  const [nameDraft, setName] = useState<string | null>(null);
  const [hourDraft, setHour] = useState<number | null>(null);
  const name = nameDraft ?? settings.data?.businessName ?? "";
  const hour = hourDraft ?? settings.data?.dayStartHour ?? 4;
  const mounted = useMounted();
  const { theme } = useTheme();
  const pointer = useRef<{ x: number; y: number } | null>(null);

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
                  {
                    onSuccess: () => {
                      setName(null);
                      setHour(null);
                      toast.success("Settings saved", { description: "The change is recorded in the audit log." });
                    },
                  },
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

        <Section title="Tables" description="The areas and tables staff choose from on an order. Each area has its own numbers, and orders show both, like Inside 5.">
          {settings.data ? <TablesSection saved={settings.data.tableAreas} /> : <Skeleton className="h-64" />}
        </Section>

        <Section title="Appearance" description="Light suits daytime service; dark is easier on the eyes on the terrace at night.">
          {mounted ? (
            <div
              className="w-fit"
              onPointerDown={(e) => {
                pointer.current = { x: e.clientX, y: e.clientY };
              }}
            >
            <Segmented
              ariaLabel="Theme"
              value={(theme as "light" | "dark" | "system") ?? "system"}
              onChange={(t) => {
                switchTheme(t, pointer.current);
                pointer.current = null;
              }}
              options={[
                { value: "light", label: "Light", icon: <Sun /> },
                { value: "dark", label: "Dark", icon: <Moon /> },
                { value: "system", label: "Match device", icon: <Desktop /> },
              ]}
            />
            </div>
          ) : (
            <Skeleton className="h-10 w-80" />
          )}
        </Section>

        <Section title="Receipt printing" description="For this device only. Switch it on at the till that has the receipt printer, and leave it off on phones.">
          <PrintingSection business={settings.data?.businessName ?? "Frosty Terrace"} />
        </Section>

        <Section title="Your account" description="You are signed in as this person. Sign out from the account menu before handing over the till.">
          <AccountSection />
        </Section>

        <Section title="Staff accounts" description="Everyone who can sign in. There is a single role in this release, so any signed-in person can add, deactivate or reset accounts.">
          <StaffSection />
        </Section>

        <Section id="demo" title="Demo data" description="Show the whole portal with a sample restaurant. Everything works, but it is saved only on this device and nothing goes to the server.">
          <DemoSection ready={!!settings.data} />
        </Section>

      </div>

    </div>
  );
}
