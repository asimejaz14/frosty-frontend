"use client";

import { PencilSimple, Plus, UsersThree } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, IconButton } from "@/components/ui/button";
import { AnimatedNumber, Avatar, EmptyState, Panel, Skeleton } from "@/components/ui/data";
import { useToday } from "@/components/ui/date";
import { Field, Input, SearchInput, Segmented } from "@/components/ui/form";
import { Sheet } from "@/components/ui/overlay";
import { PageHeader } from "@/components/ui/page-header";
import { businessDateOf } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import { formatBusinessDateShort, formatDateTime } from "@/lib/format";
import { fadeUp, staggerParent } from "@/lib/motion";
import { useCustomers, useSaveCustomer } from "@/lib/queries";
import type { CustomerWithStats } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

type Sort = "visits" | "recent" | "name";
const PAGE = 40;

export function CustomersView() {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const all = useCustomers("");
  const filtered = useCustomers(q);
  const [sort, setSort] = useState<Sort>("visits");
  const [editing, setEditing] = useState<CustomerWithStats | "new" | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const today = useToday();

  const stats = useMemo(() => {
    const list = all.data ?? [];
    const month = today?.slice(0, 7);
    return {
      total: list.length,
      newThisMonth: month ? list.filter((c) => businessDateOf(c.createdAt).startsWith(month)).length : 0,
      repeat: list.filter((c) => c.visits >= 2).length,
      top: list[0],
    };
  }, [all.data, today]);

  const rows = useMemo(() => {
    const list = [...(filtered.data ?? [])];
    if (sort === "recent") list.sort((a, b) => (b.lastVisitAt ?? "").localeCompare(a.lastVisitAt ?? ""));
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [filtered.data, sort]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Customers"
        description="Basic records for recognising regulars. A visit is one completed order; cancelled and running orders do not count."
        actions={<Button variant="primary" icon={<Plus weight="bold" />} onClick={() => setEditing("new")}>Add customer</Button>}
      />

      <motion.div variants={staggerParent(0.05)} initial="hidden" animate="show" className="grid grid-cols-2 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface lg:grid-cols-4">
        {[
          { label: "Registered customers", value: stats.total },
          { label: "New this month", value: stats.newThisMonth },
          { label: "Returning (2+ visits)", value: stats.repeat },
        ].map((s, i) => (
          <motion.div key={s.label} variants={fadeUp} className={cn("border-line p-5 sm:p-6", i < 2 && "border-r", i < 2 && "border-b lg:border-b-0", i === 2 && "border-b lg:border-b-0 lg:border-r")}>
            <p className="text-sm text-ink-2">{s.label}</p>
            {all.isPending ? <Skeleton className="mt-3 h-9 w-16" /> : <p className="mt-2 text-[36px] font-light leading-none tracking-[-0.04em]"><AnimatedNumber value={s.value} /></p>}
          </motion.div>
        ))}
        <motion.div variants={fadeUp} className="p-5 sm:p-6">
          <p className="text-sm text-ink-2">Most frequent</p>
          {stats.top ? (
            <div className="mt-2 flex items-center gap-3">
              <Avatar name={stats.top.name} size={38} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{stats.top.name}</p>
                <p className="text-xs text-ink-3">{stats.top.visits} completed visits</p>
              </div>
            </div>
          ) : (
            <Skeleton className="mt-3 h-9 w-40" />
          )}
        </motion.div>
      </motion.div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setLimit(PAGE); }} placeholder="Search by name" className="sm:w-80" />
        <Segmented
          ariaLabel="Sort customers"
          size="sm"
          value={sort}
          onChange={setSort}
          options={[
            { value: "visits", label: "Most visits" },
            { value: "recent", label: "Recent visit" },
            { value: "name", label: "Name" },
          ]}
        />
      </div>

      <Panel className="overflow-hidden">
        {filtered.isPending ? (
          <div className="flex flex-col gap-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<UsersThree />}
            title={q ? `No customer named “${q}”` : "No customers yet"}
            body={q ? "Names are not unique, so check spelling or add a new record." : "Customers are added when starting an order or from here."}
            action={<Button icon={<Plus weight="bold" />} onClick={() => setEditing("new")}>Add customer</Button>}
          />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_120px_200px_160px_56px] border-b border-line px-6 py-3 text-xs font-medium text-ink-3 md:grid">
              <span>Customer</span>
              <span className="text-right">Visits</span>
              <span className="pl-8">Last visit</span>
              <span>Customer since</span>
              <span />
            </div>
            <ul>
              {rows.slice(0, limit).map((c, i) => (
                <motion.li
                  key={c.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { delay: Math.min(i, 12) * 0.015 } }}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 border-b border-line/70 px-4 py-3 last:border-0 sm:px-6 md:grid-cols-[minmax(0,1fr)_120px_200px_160px_56px]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={c.name} size={36} />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{c.name}</p>
                      <p className="font-mono text-[11px] text-ink-3">{c.id}</p>
                    </div>
                  </div>
                  <p className="text-right">
                    <span className="tabular text-[15px] font-semibold">{c.visits}</span>
                    <span className="ml-1 text-xs text-ink-3 md:hidden">visits</span>
                  </p>
                  <p className="hidden pl-8 text-sm text-ink-2 md:block">{c.lastVisitAt ? formatDateTime(c.lastVisitAt) : <span className="text-ink-3">No completed visit</span>}</p>
                  <p className="hidden text-sm text-ink-3 md:block">{formatBusinessDateShort(businessDateOf(c.createdAt))}</p>
                  <IconButton label={`Edit ${c.name}`} size="sm" onClick={() => setEditing(c)} className="justify-self-end">
                    <PencilSimple />
                  </IconButton>
                </motion.li>
              ))}
            </ul>
            {rows.length > limit && (
              <div className="flex items-center justify-center gap-3 border-t border-line p-4">
                <span className="text-xs text-ink-3">Showing {limit} of {rows.length}</span>
                <Button size="sm" onClick={() => setLimit((l) => l + PAGE)}>Show more</Button>
              </div>
            )}
          </>
        )}
      </Panel>

      <CustomerSheet customer={editing === "new" ? null : editing} open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} />
    </div>
  );
}

function CustomerSheet({ customer, open, onOpenChange }: { customer: CustomerWithStats | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSaveCustomer();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const existing = useCustomers(open && !customer ? name.trim() : "");
  useOnChange(open ? (customer?.id ?? "new") : null, (k) => {
    if (k === null) return;
    setName(customer?.name ?? "");
    setTouched(false);
  });
  const err = touched && !name.trim() ? "Name is required" : null;
  const sameName = !customer && name.trim() ? (existing.data ?? []).filter((c) => c.name.toLowerCase() === name.trim().toLowerCase()) : [];

  function submit() {
    setTouched(true);
    if (!name.trim()) return;
    save.mutate(
      { id: customer?.id, name },
      {
        onSuccess: (c) => {
          toast.success(customer ? "Customer updated" : `${c.name} added`);
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={customer ? "Edit customer" : "New customer"}
      description={customer ? "Name changes are recorded in the audit log." : "Only a name is needed."}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{customer ? "Save" : "Add customer"}</Button>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field
          label="Full name"
          htmlFor="c-name"
          error={err}
          hint={sameName.length ? `${sameName.length} customer${sameName.length > 1 ? "s" : ""} already use this name. A separate record will be created.` : undefined}
        >
          <Input id="c-name" autoFocus value={name} aria-invalid={!!err} onChange={(e) => setName(e.target.value)} placeholder="e.g. Hira Malik" />
        </Field>
        {customer && (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-line bg-line">
            {[
              ["Completed visits", String(customer.visits)],
              ["Last visit", customer.lastVisitAt ? formatDateTime(customer.lastVisitAt) : "None yet"],
              ["Customer since", formatBusinessDateShort(businessDateOf(customer.createdAt))],
              ["Record ID", customer.id],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface p-4">
                <dt className="text-xs text-ink-3">{k}</dt>
                <dd className={cn("mt-1 text-sm font-medium", k === "Record ID" && "font-mono text-xs")}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
