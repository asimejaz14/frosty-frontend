"use client";

import { DotsSixVertical, Plus, Trash, X } from "@phosphor-icons/react";
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import { collapse, ease, spring } from "@/lib/motion";
import { useUpdateSettings } from "@/lib/queries";
import { checkAreas, cleanAreas, DEFAULT_TABLE_AREAS, hasTable, MAX_TABLE_NAME, nextTableNumber } from "@/lib/tables";
import type { TableArea } from "@/lib/types";

/** Table areas ("Main Hall", "Outside") and the tables in each. */
export function TablesSection({ saved }: { saved?: TableArea[] }) {
  const update = useUpdateSettings();
  // Edits on top of the saved areas; null means "not edited".
  const [draft, setDraft] = useState<TableArea[] | null>(null);
  const areas = draft ?? saved ?? DEFAULT_TABLE_AREAS;
  const problem = checkAreas(areas);
  const dirty = !!draft && JSON.stringify(cleanAreas(draft)) !== JSON.stringify(saved);
  const total = areas.reduce((n, a) => n + a.tables.length, 0);

  // A server without table areas would drop the change without saying so.
  if (!saved)
    return (
      <div className="max-w-xl rounded-[16px] border border-line bg-surface-2 p-4 text-sm">
        <ul className="flex flex-col gap-1">
          {areas.map((a) => (
            <li key={a.id}>
              <span className="font-medium">{a.name}</span>
              <span className="text-ink-2">, tables {a.tables[0]} to {a.tables.at(-1)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-ink-3">These can be changed here once the server is updated.</p>
      </div>
    );

  const move = (id: string, by: -1 | 1) => {
    const from = areas.findIndex((a) => a.id === id);
    const to = from + by;
    if (to < 0 || to >= areas.length) return;
    const next = [...areas];
    [next[from], next[to]] = [next[to]!, next[from]!];
    setDraft(next);
  };
  const change = (id: string, patch: Partial<TableArea>) => setDraft(areas.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  return (
    <form
      className="flex max-w-xl flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (problem || !dirty) return;
        update.mutate(
          { tableAreas: cleanAreas(areas) },
          {
            onSuccess: () => {
              setDraft(null);
              toast.success("Tables saved", { description: "Staff see the new list on orders right away." });
            },
          },
        );
      }}
    >
      {/* Staff see the areas in this order when they pick a table. */}
      <Reorder.Group axis="y" values={areas.map((a) => a.id)} onReorder={(ids: string[]) => setDraft(ids.map((id) => areas.find((a) => a.id === id)!))}>
        <AnimatePresence initial={false}>
          {areas.map((a) => (
            <AreaCard
              key={a.id}
              area={a}
              onChange={(patch) => change(a.id, patch)}
              onMove={areas.length > 1 ? (by) => move(a.id, by) : undefined}
              onRemove={areas.length > 1 ? () => setDraft(areas.filter((x) => x.id !== a.id)) : undefined}
            />
          ))}
        </AnimatePresence>
      </Reorder.Group>
      <button
        type="button"
        onClick={() => setDraft([...areas, { id: `area_${Date.now().toString(36)}`, name: "", tables: [] }])}
        className="press flex h-11 items-center justify-center gap-1.5 rounded-[16px] border border-dashed border-line-strong text-sm font-medium text-ink-2 hover:text-ink"
      >
        <Plus weight="bold" className="size-3.5" /> Add an area
      </button>
      {problem && dirty && (
        <p role="alert" className="mt-4 text-[13px] text-danger">
          {problem}
        </p>
      )}
      <div className="mt-4 flex items-center gap-2">
        <Button type="submit" variant="primary" disabled={!dirty || !!problem} loading={update.isPending}>
          Save tables
        </Button>
        {dirty && (
          <Button variant="ghost" type="button" onClick={() => setDraft(null)}>
            Undo changes
          </Button>
        )}
        <span className="ml-auto text-[13px] text-ink-3">
          {total} {total === 1 ? "table" : "tables"}
        </span>
      </div>
    </form>
  );
}

function AreaCard({
  area,
  onChange,
  onMove,
  onRemove,
}: {
  area: TableArea;
  onChange: (patch: Partial<TableArea>) => void;
  /** Left out when there is only one area. */
  onMove?: (by: -1 | 1) => void;
  onRemove?: () => void;
}) {
  const controls = useDragControls();
  const [lifted, setLifted] = useState(false);
  const [text, setText] = useState("");
  const next = nextTableNumber(area);
  const name = text.trim() || next;
  const taken = hasTable(area, name);
  const label = area.name.trim() || "this area";

  function add() {
    if (taken) return;
    onChange({ tables: [...area.tables, name] });
    setText("");
  }

  return (
    <Reorder.Item
      value={area.id}
      layout="position"
      dragListener={false}
      dragControls={controls}
      onDragStart={() => setLifted(true)}
      onDragEnd={() => setLifted(false)}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto", transition: { duration: 0.26, ease: ease.out } }}
      exit={collapse}
      transition={{ layout: spring.layout }}
      className="relative"
    >
    <section
      aria-label={label}
      className={cn(
        "mb-4 flex flex-col gap-3 rounded-[16px] border bg-surface p-4 transition-[scale,box-shadow,border-color] duration-200 ease-[var(--ease-out)]",
        lifted ? "scale-[1.02] border-line-strong shadow-lg" : "border-line",
      )}
    >
      <div className="flex items-center gap-2">
        {onMove && (
          <button
            type="button"
            aria-label={`Move ${label}. Drag, or press the up and down arrow keys`}
            title="Drag to change the order"
            onPointerDown={(e) => controls.start(e)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              onMove(e.key === "ArrowUp" ? -1 : 1);
            }}
            className={cn(
              "-ml-1 flex h-11 w-8 shrink-0 touch-none items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink",
              lifted ? "cursor-grabbing" : "cursor-grab",
            )}
          >
            <DotsSixVertical weight="bold" className="size-5" />
          </button>
        )}
        <Input
          aria-label="Area name"
          placeholder="Area name, e.g. Rooftop"
          maxLength={MAX_TABLE_NAME - 2}
          value={area.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="font-medium"
        />
        {onRemove && (
          <IconButton type="button" label={`Remove ${label}`} onClick={onRemove} className="hover:bg-danger-soft hover:text-danger">
            <Trash />
          </IconButton>
        )}
      </div>
      {area.tables.length > 0 && (
        <ul className="relative flex flex-wrap gap-1.5">
          <AnimatePresence initial={false} mode="popLayout">
          {area.tables.map((t) => (
            <motion.li
              key={t}
              layout="position"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.14 } }}
              transition={spring.layout}
              className="flex h-8 items-center rounded-full border border-line bg-surface-2 pl-3 pr-1 text-[13px] font-medium">
              <span className="tabular">{t}</span>
              <button
                type="button"
                onClick={() => onChange({ tables: area.tables.filter((x) => x !== t) })}
                aria-label={`Remove table ${t} from ${label}`}
                title={`Remove table ${t} from ${label}`}
                className="press ml-1 flex size-6 items-center justify-center rounded-full text-ink-3 hover:bg-danger-soft hover:text-danger"
              >
                <X weight="bold" className="size-3" />
              </button>
            </motion.li>
          ))}
          </AnimatePresence>
        </ul>
      )}
      <div className="flex items-center gap-2">
        <span className="w-28">
          <Input
            aria-label={`New table in ${label}`}
            placeholder={next}
            maxLength={MAX_TABLE_NAME}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter adds the table instead of saving the whole form.
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
        </span>
        <Button type="button" size="sm" icon={<Plus weight="bold" />} disabled={taken} onClick={add}>
          Add table
        </Button>
        {taken && <span className="text-[13px] text-danger">Already in {label}</span>}
      </div>
    </section>
    </Reorder.Item>
  );
}
