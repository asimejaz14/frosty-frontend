"use client";

import { ArrowLeft, CaretUp, PencilSimple, Clock, Printer, Prohibit, Receipt, Wallet } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Change, describe, EVENT_META, EventIcon } from "@/components/audit/event-row";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState, Money, Panel, Skeleton, StatusBadge } from "@/components/ui/data";
import { useNow } from "@/components/ui/date";
import { DrawnCheck } from "@/components/ui/effects";
import { Segmented } from "@/components/ui/form";
import { Dialog, HelpTip } from "@/components/ui/overlay";
import { getClock } from "@/lib/business-day";
import { cn } from "@/lib/cn";
import {
  clockLabel,
  formatBusinessDate,
  formatDateTime,
  formatElapsed,
  formatFullDateTime,
  formatNumber,
  formatTime,
} from "@/lib/format";
import { ease, fadeUp, staggerParent } from "@/lib/motion";
import { useAudit, useOrder, useOrderAction, usePrintReceipt } from "@/lib/queries";
import { printItemsAgain } from "@/lib/print";
import type { Order } from "@/lib/types";
import { CancelDialog } from "./cancel-dialog";
import { CheckoutDialog } from "./checkout-dialog";
import { MenuPicker, type AddItem } from "./menu-picker";
import { customerInput, OrderDetailsFields } from "./order-details";
import { TicketLines, TicketTotals } from "./ticket";

export function OrderWorkspace({ id }: { id: string }) {
  const { data: order, isPending, error } = useOrder(id);
  const [checkout, setCheckout] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [sheet, setSheet] = useState(false);
  const action = useOrderAction(id);
  const add: AddItem = (input, done) => action.mutate({ type: "add", input }, { onSuccess: () => done?.() });
  // Name the tab after the order, so several open tickets can be told apart.
  const number = order?.number;
  useEffect(() => {
    if (number) document.title = `Order #${number} - Frosty`;
  }, [number]);

  if (isPending) return <WorkspaceSkeleton />;
  if (error || !order)
    return (
      <EmptyState
        icon={<Receipt />}
        title="Order not found"
        body="It may have been opened from an old link."
        action={
          <Link href="/orders">
            <Button>Back to orders</Button>
          </Link>
        }
      />
    );

  const running = order.status === "running";
  const qty = order.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <motion.div variants={staggerParent(0.05)} initial="hidden" animate="show" className="flex flex-col gap-5">
      {running ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="flex min-w-0 flex-col gap-5">
            <motion.div variants={fadeUp}>
              <OrderHeader order={order} onCancel={() => setCancel(true)} />
            </motion.div>
            <motion.div variants={fadeUp}>
              <Panel className="p-4 sm:p-6">
                <MenuPicker items={order.items} onAdd={add} adding={action.isPending} />
              </Panel>
            </motion.div>
          </div>
          <motion.aside variants={fadeUp} className="hidden lg:sticky lg:top-[88px] lg:block">
            <TicketPanel order={order} onCheckout={() => setCheckout(true)} />
          </motion.aside>
        </div>
      ) : (
        <motion.div variants={fadeUp} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="flex min-w-0 flex-col gap-5">
            <OrderHeader order={order} onCancel={() => setCancel(true)} />
            <ClosedSummary order={order} />
          </div>
          <Panel className="p-5 sm:p-6">
            <h2 className="mb-4 text-[15px] font-semibold">Activity</h2>
            <ActivityList orderId={order.id} />
          </Panel>
        </motion.div>
      )}

      {/* Phone / tablet: ticket lives in a bottom bar + sheet */}
      {running && (
        <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 px-3 pb-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="press mx-auto flex h-14 w-full max-w-md items-center justify-between rounded-full bg-ink pl-5 pr-2 text-bg shadow-lg"
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <CaretUp weight="bold" className="size-4" />
              Ticket, {qty} {qty === 1 ? "item" : "items"}
            </span>
            <span className="flex items-center gap-2 rounded-full bg-bg/10 px-4 py-2 text-sm font-semibold">
              <Money value={order.total} />
            </span>
          </button>
        </div>
      )}
      <Dialog open={sheet} onOpenChange={setSheet} title={`Ticket #${order.number}`} bodyClassName="flex flex-col overflow-hidden pb-0">
        <TicketBody order={order} onCheckout={() => { setSheet(false); setCheckout(true); }} />
      </Dialog>

      <CheckoutDialog order={order} open={checkout} onOpenChange={setCheckout} />
      <CancelDialog order={order} open={cancel} onOpenChange={setCancel} />
    </motion.div>
  );
}

function OrderHeader({ order, onCancel }: { order: Order; onCancel: () => void }) {
  const now = useNow(30_000);
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <Link href="/orders" className="group mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink">
          <ArrowLeft weight="bold" className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
          Orders
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="tabular text-[30px] font-semibold leading-none tracking-[-0.03em] sm:text-[34px]">#{order.number}</h1>
          <StatusBadge status={order.status} />
        </div>
        {order.status === "running" && <RunningDetails order={order} />}
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
          {order.status !== "running" && (
            <>
              <Meta label="Customer" value={order.customerName ?? "—"} />
              <Meta label="Table" value={order.tableNumber ?? "—"} />
            </>
          )}
          <Meta
            label="Business date"
            value={formatBusinessDate(order.businessDate)}
            help={
              <>
                The working day this order counts towards in reports. The day starts at {clockLabel(getClock().startHour)}, so an order
                taken at 1:00 AM still counts for the evening before.
              </>
            }
          />
          <Meta
            label={order.status === "running" ? "Open for" : "Started"}
            value={order.status === "running" ? formatElapsed(order.createdAt, now) : formatDateTime(order.createdAt)}
          />
        </dl>
      </div>
      {order.status === "running" && (
        <Button
          variant="danger-soft"
          icon={<Prohibit weight="bold" />}
          onClick={onCancel}
          className="self-start md:self-auto"
          title={order.items.length ? "Cancel if the customer left without paying" : "Nothing has been added, so the order is removed, not cancelled"}
        >
          {order.items.length ? "Cancel order" : "Discard order"}
        </Button>
      )}
    </header>
  );
}

function RunningDetails({ order }: { order: Order }) {
  const action = useOrderAction(order.id);
  return (
    <div className="mt-4">
      <OrderDetailsFields
        orderId={order.id}
        customerName={order.customerName ?? null}
        table={order.tableNumber ?? null}
        busy={action.isPending}
        onCustomer={(w) => action.mutate({ type: "details", input: customerInput(w) })}
        onTable={(t) => action.mutate({ type: "details", input: { tableNumber: t } })}
      />
    </div>
  );
}

function Meta({ label, value, help }: { label: string; value: string; help?: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <dt className="text-ink-3">{label}</dt>
      <dd className="font-medium">{value}</dd>
      {help && <HelpTip label={`What is ${label.toLowerCase()}?`}>{help}</HelpTip>}
    </div>
  );
}

function TicketPanel({ order, onCheckout }: { order: Order; onCheckout: () => void }) {
  return (
    <Panel className="flex h-[calc(100dvh-120px)] max-h-[860px] min-h-[480px] flex-col overflow-hidden">
      <TicketBody order={order} onCheckout={onCheckout} framed />
    </Panel>
  );
}

function TicketBody({ order, onCheckout, framed }: { order: Order; onCheckout: () => void; framed?: boolean }) {
  const [tab, setTab] = useState<"ticket" | "activity">("ticket");
  return (
    <>
      <div className={cn("flex items-center justify-between gap-3", framed && "px-5 pt-5")}>
        <Segmented
          ariaLabel="Ticket view"
          size="sm"
          value={tab}
          onChange={setTab}
          options={[
            { value: "ticket", label: "Ticket", count: order.items.length },
            { value: "activity", label: "Activity" },
          ]}
        />
        <span className="flex items-center gap-1 text-xs text-ink-3">Tap a price <PencilSimple weight="bold" className="size-3" /> to change it</span>
      </div>
      <div className={cn("scroll-thin min-h-[160px] flex-1 overflow-y-auto", framed ? "px-5" : "-mx-2 mt-2 px-2")}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, x: tab === "ticket" ? -8 : 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: tab === "ticket" ? -8 : 8 }}
            transition={{ duration: 0.18, ease: ease.out }}
            className="py-2"
          >
            {tab === "ticket" ? <TicketLines order={order} /> : <ActivityList orderId={order.id} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className={cn("border-t border-line bg-surface-2/50", framed ? "px-5 pb-5 pt-4" : "-mx-6 mt-2 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4")}>
        <TicketTotals order={order} />
        <div className="mt-4 flex items-center gap-2">
          <Button
            variant="accent"
            size="xl"
            className="min-w-0 flex-1"
            disabled={!order.items.length}
            onClick={onCheckout}
            icon={<Wallet weight="bold" />}
          >
            Take payment
          </Button>
          <IconButton size="xl" tone="solid" label="Print all items again" disabled={!order.items.length} onClick={() => printItemsAgain(order)}>
            <Printer />
          </IconButton>
        </div>
      </div>
    </>
  );
}

function ClosedSummary({ order }: { order: Order }) {
  const pay = order.payments[0];
  const completed = order.status === "completed";
  const print = usePrintReceipt();
  return (
    <Panel className="overflow-hidden">
      <div
        className={cn(
          "flex flex-wrap items-center gap-4 border-b border-line px-5 py-5 sm:px-6",
          completed ? "bg-success-soft" : "bg-surface-2",
        )}
      >
        <motion.span
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", duration: 0.5, bounce: 0.3, delay: 0.1 }}
          className={cn("flex size-11 items-center justify-center rounded-full", completed ? "bg-success text-white" : "bg-surface-3 text-ink-2")}
        >
          {completed ? <DrawnCheck delay={260} className="size-6" /> : <Prohibit weight="bold" className="size-5" />}
        </motion.span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-[15px] font-semibold">
            {completed ? `Paid in ${pay?.method === "cash" ? "cash" : "online"}, Rs ${formatNumber(pay?.amount ?? order.total)}` : "Cancelled, no payment taken"}
          </p>
          <p className="text-sm text-ink-2">
            {completed
              ? `Completed ${formatFullDateTime(order.completedAt!)}${pay && pay.amountReceived > pay.amount ? `. Received Rs ${formatNumber(pay.amountReceived)}, change Rs ${formatNumber(pay.amountReceived - pay.amount)}` : ""}`
              : `${formatFullDateTime(order.cancelledAt!)}${order.cancellationReason ? `. ${order.cancellationReason}` : ""}`}
          </p>
        </div>
        {completed && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<Printer weight="bold" />} onClick={() => printItemsAgain(order)}>
              Print items
            </Button>
            <Button variant="secondary" icon={<Printer weight="bold" />} onClick={() => void print(order)}>
              Print receipt
            </Button>
          </div>
        )}
      </div>
      <div className="px-5 pt-2 sm:px-6">
        <TicketLines order={order} />
      </div>
      <div className="border-t border-line px-5 py-5 sm:px-6">
        <TicketTotals order={order} />
        {!completed && <p className="mt-3 text-xs text-ink-3">Cancelled orders are kept for history and excluded from revenue and visits.</p>}
      </div>
    </Panel>
  );
}

function ActivityList({ orderId }: { orderId: string }) {
  const audit = useAudit({ orderId });
  const events = audit.data?.pages.flatMap((p) => p.items) ?? [];
  if (audit.isPending)
    return (
      <div className="flex flex-col gap-3 py-2">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}
      </div>
    );
  if (!events.length) return <p className="py-8 text-center text-sm text-ink-3">No activity recorded.</p>;
  return (
    <ol className="relative flex flex-col gap-4 py-2">
      <span aria-hidden className="absolute bottom-4 left-4 top-4 w-px bg-line" />
      {events.map((e) => {
        const d = describe(e);
        return (
          <li key={e.id} className="relative flex gap-3">
            <EventIcon type={e.type} className="relative ring-4 ring-surface" />
            <div className="min-w-0 pt-0.5">
              <p className="text-sm">
                <span className="font-medium">{EVENT_META[e.type].label}</span>
                {d.main && <span className="text-ink-2">. {d.main}</span>}
              </p>
              {d.change && (
                <p className="mt-0.5">
                  <Change change={d.change} />
                </p>
              )}
              <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-3">
                <Clock className="size-3" />
                {formatTime(e.at)}, {e.actorName}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-5 w-[420px] max-w-full" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Skeleton className="h-[520px] rounded-[var(--radius-card)]" />
        <Skeleton className="hidden h-[520px] rounded-[var(--radius-card)] lg:block" />
      </div>
    </div>
  );
}
