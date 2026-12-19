"use client";

import { ForkKnife, PencilSimple, Plus } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState, Money, Panel, Skeleton } from "@/components/ui/data";
import { Field, Input, SearchInput, Segmented, Switch } from "@/components/ui/form";
import { Sheet } from "@/components/ui/overlay";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { spring } from "@/lib/motion";
import { useMenu, useSaveMenuItem, useToggleAvailability } from "@/lib/queries";
import type { CategoryId, MenuItem, MenuItemInput } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

const CATS: { value: CategoryId; label: string; short: string }[] = [
  { value: "shisha", label: "Shisha flavors", short: "Shisha" },
  { value: "food", label: "Food", short: "Food" },
  { value: "beverage", label: "Drinks & beverages", short: "Drinks" },
];

export function MenuView() {
  const menu = useMenu();
  const toggle = useToggleAvailability();
  const [cat, setCat] = useState<CategoryId>("shisha");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<MenuItem | "new" | null>(null);
  const q = useDeferredValue(search.trim().toLowerCase());

  const counts = useMemo(() => {
    const c: Record<CategoryId, number> = { food: 0, beverage: 0, shisha: 0 };
    for (const m of menu.data ?? []) c[m.categoryId]++;
    return c;
  }, [menu.data]);

  const rows = (menu.data ?? [])
    .filter((m) => (q ? m.name.toLowerCase().includes(q) : m.categoryId === cat))
    .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name));
  const unavailable = rows.filter((r) => !r.available).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Menu"
        description="Items and default prices. Prices can still be adjusted on each order; history keeps the price at the time of sale."
        actions={
          <Button variant="primary" icon={<Plus weight="bold" />} onClick={() => setEditing("new")}>
            Add item
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          ariaLabel="Menu category"
          value={cat}
          onChange={(c) => {
            setCat(c);
            setSearch("");
          }}
          options={CATS.map((c) => ({ value: c.value, label: <><span className="sm:hidden">{c.short}</span><span className="hidden sm:inline">{c.label}</span></>, count: counts[c.value] }))}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Search all items" className="sm:w-72" />
      </div>

      {cat === "shisha" && !q && (
        <p className="-mt-1 text-[13px] text-ink-3">
          Flavors are listed individually. Combinations are built on each order, priced at the highest selected flavor by default.
        </p>
      )}

      <Panel className="overflow-hidden">
        {menu.isPending ? (
          <div className="flex flex-col gap-3 p-5">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ForkKnife />}
            title={q ? "No items match" : "No items in this category"}
            body={q ? "Try another name." : "Add the first item to start selling it."}
            action={!q && <Button onClick={() => setEditing("new")} icon={<Plus weight="bold" />}>Add item</Button>}
          />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_140px_150px_170px_56px] items-center border-b border-line px-6 py-3 text-xs font-medium text-ink-3 md:grid">
              <span>Item</span>
              <span className="text-right">Base price</span>
              <span className="pl-6">Availability</span>
              <span>Last updated</span>
              <span />
            </div>
            <ul>
              <AnimatePresence initial={false}>
                {rows.map((m) => (
                  <motion.li
                    key={m.id}
                    layout
                    transition={spring.layout}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line/70 px-4 py-3.5 last:border-0 sm:px-6 md:grid-cols-[minmax(0,1fr)_140px_150px_170px_56px]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {m.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.imageUrl} alt="" className="size-10 shrink-0 rounded-[10px] object-cover" />
                      ) : null}
                      <div className="min-w-0">
                        <p className={cn("truncate text-[15px] font-medium", !m.available && "text-ink-3")}>{m.name}</p>
                        {(q || m.description) && (
                          <p className="truncate text-[13px] text-ink-3">
                            {q ? CATS.find((c) => c.value === m.categoryId)!.label : m.description}
                          </p>
                        )}
                      </div>
                    </div>
                    <Money value={m.basePrice} className={cn("text-right text-[15px] font-semibold", !m.available && "text-ink-3")} />
                    <label className="flex items-center gap-2.5 md:pl-6">
                      <Switch
                        checked={m.available}
                        label={`${m.name} available`}
                        onChange={(v) =>
                          toggle.mutate(
                            { id: m.id, available: v },
                            { onSuccess: () => toast.success(`${m.name} is ${v ? "available" : "marked unavailable"}`) },
                          )
                        }
                      />
                      <span className={cn("text-[13px]", m.available ? "text-ink-2" : "text-ink-3")}>{m.available ? "Available" : "Unavailable"}</span>
                    </label>
                    <span className="hidden text-[13px] text-ink-3 md:block">{formatDateTime(m.updatedAt)}</span>
                    <IconButton label={`Edit ${m.name}`} size="sm" onClick={() => setEditing(m)} className="justify-self-end">
                      <PencilSimple />
                    </IconButton>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {unavailable > 0 && (
              <p className="border-t border-line px-6 py-3 text-xs text-ink-3">
                {unavailable} unavailable {unavailable === 1 ? "item is" : "items are"} greyed out on new orders until switched back on.
              </p>
            )}
          </>
        )}
      </Panel>

      <MenuItemSheet
        item={editing === "new" ? null : editing}
        open={editing !== null}
        defaultCategory={cat}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </div>
  );
}

function MenuItemSheet({
  item,
  open,
  onOpenChange,
  defaultCategory,
}: {
  item: MenuItem | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultCategory: CategoryId;
}) {
  const save = useSaveMenuItem();
  const [form, setForm] = useState<MenuItemInput>({ categoryId: defaultCategory, name: "", basePrice: 0, available: true });
  const [priceText, setPriceText] = useState("");
  const [touched, setTouched] = useState(false);

  useOnChange(open ? (item?.id ?? "new") : null, (k) => {
    if (k === null) return;
    setTouched(false);
    if (item) {
      setForm({ categoryId: item.categoryId, name: item.name, description: item.description, basePrice: item.basePrice, available: item.available, imageUrl: item.imageUrl });
      setPriceText(String(item.basePrice));
    } else {
      setForm({ categoryId: defaultCategory, name: "", basePrice: 0, available: true });
      setPriceText("");
    }
  });

  const nameErr = touched && !form.name.trim() ? "Name is required" : null;
  const priceErr = touched && !(Number(priceText) > 0) ? "Enter a price above zero" : null;
  const urlErr = form.imageUrl && !/^https?:\/\//.test(form.imageUrl) ? "Use a full http(s) image link" : null;

  function submit() {
    setTouched(true);
    if (!form.name.trim() || !(Number(priceText) > 0) || urlErr) return;
    // An emptied field is sent as null when editing, so the server clears it.
    const empty = item ? null : undefined;
    save.mutate(
      {
        id: item?.id,
        input: {
          ...form,
          name: form.name.trim(),
          description: form.description?.trim() || empty,
          imageUrl: form.imageUrl?.trim() || empty,
          basePrice: Number(priceText),
        },
      },
      {
        onSuccess: (m) => {
          toast.success(item ? `${m.name} updated` : `${m.name} added to the menu`);
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? "Edit item" : "New menu item"}
      description={item ? "Changes apply to new order lines only." : "It becomes available for new orders right away."}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            {item ? "Save changes" : "Add item"}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Category">
          <Segmented
            ariaLabel="Category"
            stretch
            value={form.categoryId}
            onChange={(c) => setForm((f) => ({ ...f, categoryId: c }))}
            options={CATS.map((c) => ({ value: c.value, label: c.short }))}
          />
        </Field>
        <Field label="Name" htmlFor="m-name" error={nameErr}>
          <Input id="m-name" value={form.name} aria-invalid={!!nameErr} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={form.categoryId === "shisha" ? "e.g. Pineapple" : "e.g. Chicken Shawarma"} />
        </Field>
        <Field label="Base price" htmlFor="m-price" error={priceErr} hint={form.categoryId === "shisha" ? "Default serving price when this flavor is the priciest in a mix." : "Default selling price; staff can adjust per order."}>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-3">Rs</span>
            <Input id="m-price" inputMode="numeric" className="tabular pl-11" aria-invalid={!!priceErr} value={priceText} onChange={(e) => setPriceText(e.target.value.replace(/[^\d]/g, ""))} placeholder="0" />
          </div>
        </Field>
        <Field label="Description (optional)" htmlFor="m-desc">
          <textarea
            id="m-desc"
            rows={3}
            value={form.description ?? ""}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="w-full resize-none rounded-[16px] border border-line-strong bg-surface px-4 py-3 text-[15px] outline-none transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)]"
          />
        </Field>
        <Field label="Image link (optional)" htmlFor="m-img" error={urlErr}>
          <div className="flex items-center gap-3">
            <Input id="m-img" value={form.imageUrl ?? ""} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="https://" />
            {form.imageUrl && !urlErr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.imageUrl} alt="" className="size-11 shrink-0 rounded-[12px] border border-line object-cover" />
            )}
          </div>
        </Field>
        <div className="flex items-center justify-between rounded-[16px] border border-line px-4 py-3.5">
          <div>
            <p className="text-sm font-medium">Available for new orders</p>
            <p className="text-xs text-ink-3">Turn off when out of stock tonight.</p>
          </div>
          <Switch checked={form.available} label="Available" onChange={(v) => setForm((f) => ({ ...f, available: v }))} />
        </div>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
