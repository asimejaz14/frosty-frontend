"use client";

import { CheckCircle, DeviceMobile, Money as MoneyIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DrawnCheck } from "@/components/ui/effects";
import { Field, inputClass } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { spring } from "@/lib/motion";
import { useOrderAction } from "@/lib/queries";
import type { Order, PaymentMethod } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

/** Payment and completion (PRD 8.2): amount, method, confirm, complete. */
export function CheckoutDialog({ order, open, onOpenChange }: { order: Order; open: boolean; onOpenChange: (o: boolean) => void }) {
  const action = useOrderAction(order.id);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [amount, setAmount] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useOnChange(open, (o) => {
    if (!o) return;
    setMethod("cash");
    setAmount(String(order.total));
    setConfirmed(false);
  });

  const received = method === "online" ? order.total : Number(amount || 0);
  const short = received < order.total;
  const change = Math.max(0, received - order.total);
  const quick = [...new Set([order.total, Math.ceil(order.total / 500) * 500, Math.ceil(order.total / 1000) * 1000, Math.ceil(order.total / 5000) * 5000])];

  function complete() {
    if (action.isPending || short) return;
    action.mutate(
      { type: "checkout", input: { method, amountReceived: received } },
      {
        onSuccess: (o) => {
          onOpenChange(false);
          toast.success(`Order #${o.number} completed`, {
            description: `${method === "cash" ? "Cash" : "Online"} payment of Rs ${formatNumber(o.total)} recorded.`,
          });
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Take payment, order #${order.number}`}
      description="Take the money from the customer first, then record it here. This app doesn't charge cards."
      footer={
        <>
          {!confirmed && !short && (
            // Says why Complete is disabled; the tick box may be below the fold on short screens.
            <button
              type="button"
              onClick={() => {
                confirmRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                confirmRef.current?.focus({ preventScroll: true });
              }}
              className="mr-auto hidden text-left text-xs text-ink-3 underline decoration-dotted underline-offset-2 hover:text-ink sm:block"
            >
              Tick “money received” to complete
            </button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Back to ticket
          </Button>
          <Button variant="accent" disabled={!confirmed || short} loading={action.isPending} onClick={complete} icon={<CheckCircle weight="bold" />}>
            Complete order
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-end justify-between rounded-[16px] bg-surface-2 px-5 py-4">
          <span className="text-sm text-ink-2">
            Amount due
            {!!order.serviceCharge && <span className="block text-xs text-ink-3">Includes Rs {formatNumber(order.serviceCharge)} service charge</span>}
          </span>
          <span className="tabular text-[34px] font-semibold leading-none tracking-[-0.03em]">
            <span className="mr-1 text-base font-medium text-ink-3">Rs</span>
            {formatNumber(order.total)}
          </span>
        </div>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Payment method</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                ["cash", "Cash", "Counted at the till", MoneyIcon],
                ["online", "Online", "Bank transfer, Easypaisa, JazzCash", DeviceMobile],
              ] as const
            ).map(([m, label, sub, Icon]) => {
              const on = method === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setMethod(m);
                    setConfirmed(false);
                  }}
                  className={cn(
                    "press relative flex items-center gap-3 rounded-[16px] border p-4 text-left transition-[border-color,background-color] duration-200",
                    on ? "border-ink bg-surface shadow-[0_0_0_1px_var(--ink)]" : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  <span className={cn("flex size-10 items-center justify-center rounded-full transition-colors", on ? "bg-ink text-bg" : "bg-surface-2 text-ink-2")}>
                    <Icon className="size-5" />
                  </span>
                  <span>
                    <span className="block text-[15px] font-semibold">{label}</span>
                    <span className="block text-xs text-ink-3">{sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <AnimatePresence initial={false} mode="popLayout">
          {method === "cash" && (
            <motion.div
              key="cash"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden"
            >
              <Field label="Amount received" htmlFor="amount" error={short && amount ? `Rs ${formatNumber(order.total - received)} short. Split payments are not supported.` : null}>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-3">Rs</span>
                  <input
                    id="amount"
                    inputMode="numeric"
                    value={amount}
                    aria-invalid={short && !!amount}
                    onChange={(e) => {
                      setAmount(e.target.value.replace(/[^\d]/g, ""));
                      setConfirmed(false);
                    }}
                    className={cn(inputClass, "tabular h-12 pl-11 text-lg font-semibold")}
                  />
                </div>
              </Field>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {quick.map((v, i) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      setAmount(String(v));
                      setConfirmed(false);
                    }}
                    className={cn(
                      "press tabular h-8 rounded-full border px-3 text-[13px] font-medium transition-colors",
                      Number(amount) === v ? "border-ink bg-ink text-bg" : "border-line bg-surface-2 text-ink-2 hover:text-ink",
                    )}
                  >
                    {i === 0 ? "Exact" : `Rs ${formatNumber(v)}`}
                  </button>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between rounded-[14px] border border-dashed border-line-strong px-4 py-3">
                <span className="text-sm text-ink-2">Change to return</span>
                <span className="tabular text-lg font-semibold">Rs {formatNumber(change)}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          ref={confirmRef}
          type="button"
          role="checkbox"
          aria-checked={confirmed}
          disabled={short}
          onClick={() => setConfirmed((c) => !c)}
          className={cn(
            "press flex items-center gap-3 rounded-[16px] border p-4 text-left transition-colors duration-200 disabled:opacity-50",
            confirmed ? "border-success/40 bg-success-soft" : "border-line hover:border-line-strong",
          )}
        >
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-[8px] border-2 transition-colors duration-150",
              confirmed ? "border-success bg-success text-white" : "border-line-strong",
            )}
          >
            <AnimatePresence>
              {confirmed && (
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring.snappy}>
                  <DrawnCheck className="size-4" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          <span>
            <span className="block text-sm font-semibold">
              {method === "cash" ? `I received Rs ${formatNumber(received)} in cash` : `Online payment of Rs ${formatNumber(order.total)} has arrived`}
            </span>
            <span className="block text-xs text-ink-2">Tick this once the money is in hand. The order can&apos;t be completed without it.</span>
          </span>
        </button>
      </div>
    </Dialog>
  );
}
