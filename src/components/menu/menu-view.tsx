"use client";

import { ForkKnife, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState, Money, Panel, Skeleton } from "@/components/ui/data";
import { Field, Input, SearchInput, Segmented, Switch } from "@/components/ui/form";
import { Dialog, HelpTip, Sheet } from "@/components/ui/overlay";
import { SectionChips } from "@/components/ui/section-chips";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber } from "@/lib/format";
import { collapse, rowIn } from "@/lib/motion";
import { groupBySection, OTHER_SECTION, sameSection, sectionOf } from "@/lib/menu-sections";
import { useDeleteMenuItem, useMenu, useSaveMenuItem, useSaveShishaTier, useShishaTiers, useToggleAvailability } from "@/lib/queries";
import type { CategoryId, MenuItem, MenuItemInput, ShishaTier, ShishaTierId } from "@/lib/types";
import { duplicateMessage, findDuplicate, MAX_FLAVORS } from "@/lib/mock/rules";
import { useOnChange } from "@/lib/hooks";

const CATS: { value: CategoryId; label: string; short: string }[] = [
  { value: "shisha", label: "Shisha", short: "Shisha" },
  { value: "food", label: "Food", short: "Food" },
  { value: "beverage", label: "Drinks & beverages", short: "Drinks" },
];

export function MenuView() {
  const menu = useMenu();
  const toggle = useToggleAvailability();
  const [cat, setCat] = useState<CategoryId>("shisha");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<MenuItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const [deletedId, setDeletedId] = useState<string | null>(null);
  const [section, setSection] = useState<string | null>(null);
  const q = useDeferredValue(search.trim().toLowerCase());

  const counts = useMemo(() => {
    const c: Record<CategoryId, number> = { food: 0, beverage: 0, shisha: 0 };
    for (const m of menu.data ?? []) c[m.categoryId]++;
    return c;
  }, [menu.data]);

  const inCat = (menu.data ?? []).filter((m) => m.categoryId === cat);
  const sections = cat === "shisha" ? [] : groupBySection(inCat).map((g) => ({ name: g.name, count: g.items.length }));
  const activeSection = section && sections.some((s) => s.name === section) ? section : null;
  const rows = (menu.data ?? [])
    .filter((m) => (q ? m.name.toLowerCase().includes(q) : m.categoryId === cat && (!activeSection || sameSection(sectionOf(m), activeSection))))
    .sort((a, b) => Number(b.available) - Number(a.available) || a.name.localeCompare(b.name));
  const unavailable = rows.filter((r) => !r.available).length;
  // Food and drinks are listed under section headings; shisha and search results are one list.
  const grouped = !q && cat !== "shisha" ? groupBySection(rows) : [{ name: "", items: rows }];
  const starts = grouped.map((_, gi) => grouped.slice(0, gi).reduce((n, g) => n + g.items.length, 0));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Menu"
        description="What you sell and the usual prices. Staff can still change a price on an order, and past orders keep the price they were sold at."
        actions={
          <Button variant="primary" icon={<Plus weight="bold" />} onClick={() => setEditing("new")}>
            {cat === "shisha" && !q ? "Add flavor" : "Add item"}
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
            setSection(null);
          }}
          options={CATS.map((c) => ({ value: c.value, label: <><span className="sm:hidden">{c.short}</span><span className="hidden sm:inline">{c.label}</span></>, count: counts[c.value] }))}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Search all items" className="sm:w-72" />
      </div>

      {cat === "shisha" && !q && <ShishaPrices />}
      {cat !== "shisha" && !q && sections.length > 1 && (
        <SectionChips sections={sections} total={inCat.length} value={activeSection} onChange={setSection} />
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
            <div className="hidden grid-cols-[minmax(0,1fr)_120px_150px_140px_76px] items-center border-b border-line px-6 py-3 text-xs font-medium text-ink-3 md:grid">
              <span>Item</span>
              <span className="text-right">{cat === "shisha" && !q ? "Type" : "Price"}</span>
              <span className="flex items-center gap-1.5 pl-6">
                Availability
                <HelpTip label="What does Available mean?">
                  Switch off when something runs out. It stays on the menu, but staff can&apos;t add it to orders until you switch it back on.
                </HelpTip>
              </span>
              <span>Last updated</span>
              <span />
            </div>
            {grouped.map((g, gi) => (
              <section key={g.name || "all"} aria-label={g.name || undefined}>
                {g.name && (
                  <h3 className={cn("flex items-baseline gap-2 bg-surface-2/70 px-4 py-2 text-xs font-semibold text-ink-2 sm:px-6", gi > 0 && "border-t border-line")}>
                    {g.name}
                    <span className="font-normal text-ink-3">{g.items.length}</span>
                  </h3>
                )}
                <ul>
                  <AnimatePresence initial={false} custom={deletedId}>
                    {g.items.map((m, i) => (
                  <motion.li
                    key={m.id}
                    layout="position"
                    {...rowIn(starts[gi]! + i)}
                    // A deleted row closes up; rows filtered out just fade.
                    variants={{ gone: (id: string | null) => (id === m.id ? collapse : { opacity: 0, transition: { duration: 0.12 } }) }}
                    exit="gone"
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line/70 px-4 py-3.5 last:border-0 sm:px-6 md:grid-cols-[minmax(0,1fr)_120px_150px_140px_76px]"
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
                            {q ? [CATS.find((c) => c.value === m.categoryId)!.label, m.categoryId !== "shisha" ? sectionOf(m) : null].filter(Boolean).join(" · ") : m.description}
                          </p>
                        )}
                      </div>
                    </div>
                    {m.categoryId === "shisha" ? (
                      <span className="justify-self-end">
                        <TierBadge tier={m.shishaTier} />
                      </span>
                    ) : (
                      <Money value={m.basePrice} className={cn("text-right text-[15px] font-semibold", !m.available && "text-ink-3")} />
                    )}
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
                    <span className="flex items-center gap-1 justify-self-end">
                      <IconButton label={`Edit ${m.name}`} size="sm" onClick={() => setEditing(m)}>
                        <PencilSimple />
                      </IconButton>
                      <IconButton label={`Delete ${m.name}`} size="sm" onClick={() => setDeleting(m)} className="hover:bg-danger-soft hover:text-danger">
                        <Trash />
                      </IconButton>
                    </span>
                  </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </section>
            ))}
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
        defaultSection={cat !== "shisha" && activeSection !== OTHER_SECTION ? activeSection : null}
        onOpenChange={(o) => !o && setEditing(null)}
      />
      <DeleteDialog item={deleting} onDeleted={setDeletedId} onClose={() => setDeleting(null)} />
    </div>
  );
}

function DeleteDialog({ item, onDeleted, onClose }: { item: MenuItem | null; onDeleted: (id: string) => void; onClose: () => void }) {
  const remove = useDeleteMenuItem();
  // Kept while the dialog closes, so the name doesn't vanish mid-animation.
  const [shown, setShown] = useState(item);
  useOnChange(item, (i) => i && setShown(i));
  const flavor = shown?.categoryId === "shisha";
  return (
    <Dialog
      open={!!item}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={`Delete ${shown?.name ?? "item"}?`}
      description={`This takes the ${flavor ? "flavor" : "item"} off the menu for good. Past orders and reports keep it. If it has only run out, mark it unavailable instead.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep {flavor ? "flavor" : "item"}
          </Button>
          <Button
            variant="danger"
            icon={<Trash weight="bold" />}
            loading={remove.isPending}
            onClick={() =>
              item &&
              remove.mutate(item.id, {
                onSuccess: () => {
                  onDeleted(item.id);
                  onClose();
                  toast.success(`${item.name} deleted from the menu`);
                },
              })
            }
          >
            Delete
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}

function MenuItemSheet({
  item,
  open,
  onOpenChange,
  defaultCategory,
  defaultSection,
}: {
  item: MenuItem | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultCategory: CategoryId;
  defaultSection?: string | null;
}) {
  const save = useSaveMenuItem();
  const [form, setForm] = useState<MenuItemInput>({ categoryId: defaultCategory, name: "", basePrice: 0, available: true });
  const [priceText, setPriceText] = useState("");
  const [touched, setTouched] = useState(false);

  useOnChange(open ? (item?.id ?? "new") : null, (k) => {
    if (k === null) return;
    setTouched(false);
    if (item) {
      setForm({ categoryId: item.categoryId, name: item.name, description: item.description, basePrice: item.basePrice, available: item.available, imageUrl: item.imageUrl, shishaTier: item.shishaTier ?? (item.categoryId === "shisha" ? "normal" : null), section: item.categoryId === "shisha" ? null : sectionOf(item) === OTHER_SECTION ? null : sectionOf(item) });
      setPriceText(String(item.basePrice));
    } else {
      setForm({ categoryId: defaultCategory, name: "", basePrice: 0, available: true, shishaTier: defaultCategory === "shisha" ? "normal" : null, section: defaultSection ?? null });
      setPriceText("");
    }
  });

  const tiers = useShishaTiers();
  const menu = useMenu();
  const isShisha = form.categoryId === "shisha";
  const knownSections = groupBySection((menu.data ?? []).filter((m) => m.categoryId === form.categoryId))
    .map((g) => g.name)
    .filter((n) => n !== OTHER_SECTION);
  // Checked for new items and when the name, category or type changes, so other edits always save.
  const renamed =
    !item ||
    form.categoryId !== item.categoryId ||
    form.name.trim().toLowerCase() !== item.name.toLowerCase() ||
    (isShisha && (form.shishaTier ?? "normal") !== (item.shishaTier ?? "normal"));
  const duplicate = renamed && !save.isPending ? findDuplicate(menu.data ?? [], form, item?.id) : undefined;
  const nameErr = touched && !form.name.trim() ? "Name is required" : duplicate && open ? duplicateMessage(duplicate) : null;
  const priceErr = touched && !isShisha && !(Number(priceText) > 0) ? "Enter a price above zero" : null;
  const urlErr = form.imageUrl && !/^https?:\/\//.test(form.imageUrl) ? "Use a full http(s) image link" : null;

  function submit() {
    setTouched(true);
    if (!form.name.trim() || duplicate || (!isShisha && !(Number(priceText) > 0)) || urlErr) return;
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
          basePrice: isShisha ? 0 : Number(priceText),
          shishaTier: isShisha ? (form.shishaTier ?? "normal") : null,
          section: isShisha ? null : form.section?.trim().replace(/\s+/g, " ") || null,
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
      title={item ? (item.categoryId === "shisha" ? "Edit flavor" : "Edit item") : isShisha ? "New shisha flavor" : "New menu item"}
      description={item ? "Changes apply to items added from now on. Past orders keep their price." : "Staff can add it to orders right away."}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            {item ? "Save changes" : isShisha ? "Add flavor" : "Add item"}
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
            onChange={(c) => setForm((f) => ({ ...f, categoryId: c, shishaTier: c === "shisha" ? (f.shishaTier ?? "normal") : null, section: c === f.categoryId ? f.section : null }))}
            options={CATS.map((c) => ({ value: c.value, label: c.short }))}
          />
        </Field>
        <Field label="Name" htmlFor="m-name" error={nameErr}>
          <Input id="m-name" value={form.name} aria-invalid={!!nameErr} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={form.categoryId === "shisha" ? "e.g. Pineapple" : "e.g. Chicken Shawarma"} />
        </Field>
        {isShisha ? (
          <Field
            label="Shisha type"
            hint={`A ${tiers.data?.find((t) => t.id === (form.shishaTier ?? "normal"))?.name ?? ""} shisha costs Rs ${formatNumber(tiers.data?.find((t) => t.id === (form.shishaTier ?? "normal"))?.price ?? 0)}. Flavors don't have their own price.`}
          >
            <Segmented
              ariaLabel="Shisha type"
              stretch
              value={form.shishaTier ?? "normal"}
              onChange={(t) => setForm((f) => ({ ...f, shishaTier: t }))}
              options={(tiers.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
            />
          </Field>
        ) : (
          <Field label="Price" htmlFor="m-price" error={priceErr} hint="The usual price. Staff can still change it on an order.">
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-3">Rs</span>
              <Input id="m-price" inputMode="numeric" className="tabular pl-11" aria-invalid={!!priceErr} value={priceText} onChange={(e) => setPriceText(e.target.value.replace(/[^\d]/g, ""))} placeholder="0" />
            </div>
          </Field>
        )}
        {!isShisha && (
          <Field label="Section" htmlFor="m-section" hint="Groups the menu, for example Pizza or Shakes. Pick one or type a new one.">
            <Input
              id="m-section"
              maxLength={40}
              value={form.section ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, section: e.target.value }))}
              placeholder={form.categoryId === "food" ? "e.g. Pizza" : "e.g. Shakes"}
              autoComplete="off"
            />
            {knownSections.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {knownSections.map((n) => {
                  const on = (form.section ?? "").trim().toLowerCase() === n.toLowerCase();
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setForm((f) => ({ ...f, section: n }))}
                      className={cn(
                        "press h-8 rounded-full border px-3 text-[13px] transition-colors",
                        on ? "border-ink bg-ink text-bg" : "border-line bg-surface-2 text-ink-2 hover:text-ink",
                      )}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        )}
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
            <p className="text-xs text-ink-3">Turn off when it runs out. Staff won&apos;t be able to add it until you turn it back on.</p>
          </div>
          <Switch checked={form.available} label="Available" onChange={(v) => setForm((f) => ({ ...f, available: v }))} />
        </div>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function TierBadge({ tier }: { tier?: ShishaTierId | null }) {
  const premium = tier === "premium";
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium",
        premium ? "bg-accent-soft text-accent-text" : "bg-surface-3 text-ink-2",
      )}
    >
      {premium ? "Premium" : "Normal"}
    </span>
  );
}

/** The two shisha prices. Every shisha of a type costs the same, whatever the flavors. */
function ShishaPrices() {
  const tiers = useShishaTiers();
  return (
    <Panel className="p-4 sm:p-5">
      <div className="mb-3.5 flex items-center gap-2">
        <h2 className="text-[15px] font-semibold">Shisha prices</h2>
        <HelpTip label="How shisha pricing works">
          A shisha is priced by its type, not by its flavors. A customer can mix up to {MAX_FLAVORS} flavors, but they must all be the same type.
          Changing a price here affects new orders only.
        </HelpTip>
      </div>
      {tiers.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-[76px] rounded-[16px]" />
          <Skeleton className="h-[76px] rounded-[16px]" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(tiers.data ?? []).map((t) => (
            <TierPrice key={t.id} tier={t} />
          ))}
        </div>
      )}
      <p className="mt-3 text-[13px] text-ink-3">
        Each flavor below is either Normal or Premium. One shisha can mix up to {MAX_FLAVORS} flavors of the same type.
      </p>
    </Panel>
  );
}

function TierPrice({ tier }: { tier: ShishaTier }) {
  const save = useSaveShishaTier();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(String(tier.price));
  const valid = Number(text) > 0;

  function commit() {
    if (!valid) return;
    const price = Number(text);
    if (price === tier.price) return setEditing(false);
    save.mutate(
      { id: tier.id, patch: { price } },
      {
        onSuccess: (t) => {
          setEditing(false);
          toast.success(`${t.name} shisha is now Rs ${formatNumber(t.price)}`, { description: "New orders use this price." });
        },
      },
    );
  }

  return (
    <div className="flex min-h-[76px] items-center justify-between gap-3 rounded-[16px] border border-line bg-surface-2/60 px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{tier.name} shisha</p>
        <p className="text-xs text-ink-3">Updated {formatDateTime(tier.updatedAt)}</p>
      </div>
      {editing ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            commit();
          }}
        >
          <span className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-3">Rs</span>
            <input
              autoFocus
              inputMode="numeric"
              aria-label={`${tier.name} shisha price`}
              aria-invalid={!valid}
              value={text}
              onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              className="tabular h-10 w-28 rounded-full border border-accent bg-surface pl-8 pr-3 text-sm font-semibold shadow-[0_0_0_4px_var(--accent-soft)] outline-none aria-[invalid=true]:border-danger"
            />
          </span>
          <Button type="submit" size="sm" variant="primary" loading={save.isPending} disabled={!valid}>
            Save
          </Button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setText(String(tier.price));
            setEditing(true);
          }}
          title={`Change the ${tier.name} shisha price`}
          className="press flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 hover:border-line-strong"
        >
          <span className="tabular text-[17px] font-semibold">
            <span className="mr-0.5 text-xs font-medium text-ink-3">Rs</span>
            {formatNumber(tier.price)}
          </span>
          <PencilSimple weight="bold" className="size-3.5 text-ink-3" />
        </button>
      )}
    </div>
  );
}
