"use client";

import { Prohibit, Trash } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { useDiscardOrder, useOrderAction } from "@/lib/queries";
import type { Order } from "@/lib/types";
import { useOnChange } from "@/lib/hooks";

const REASONS = ["Customer left before service", "Duplicate order", "Customer changed their mind", "Kitchen could not prepare"];

export function CancelDialog(props: { order: Order; open: boolean; onOpenChange: (o: boolean) => void }) {
  return props.order.items.length ? <CancelOrder {...props} /> : <DiscardOrder {...props} />;
}

/**
 * An order with nothing on it was never really started, so it is removed
 * instead of being kept as cancelled.
 */
function DiscardOrder({ order, open, onOpenChange }: { order: Order; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const discard = useDiscardOrder(order.id);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Discard order #${order.number}?`}
      description="This order has no items, so it is removed instead of cancelled. It won't show in orders or reports."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Keep order
          </Button>
          <Button
            variant="danger"
            icon={<Trash weight="bold" />}
            loading={discard.isPending}
            onClick={() =>
              discard.mutate(undefined, {
                onSuccess: () => {
                  onOpenChange(false);
                  toast(`Order #${order.number} discarded`);
                  router.replace("/orders");
                },
              })
            }
          >
            Discard order
          </Button>
        </>
      }
    >
      {null}
    </Dialog>
  );
}

function CancelOrder({ order, open, onOpenChange }: { order: Order; open: boolean; onOpenChange: (o: boolean) => void }) {
  const action = useOrderAction(order.id);
  const [reason, setReason] = useState("");
  useOnChange(open, (o) => o && setReason(""));

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title={`Cancel order #${order.number}?`}
      description={`The ticket of Rs ${formatNumber(order.total)} stays in history and reports as cancelled. It will not count as revenue or a customer visit.`}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Keep order
          </Button>
          <Button
            variant="danger"
            icon={<Prohibit weight="bold" />}
            loading={action.isPending}
            onClick={() =>
              action.mutate(
                { type: "cancel", reason: reason.trim() || undefined },
                {
                  onSuccess: () => {
                    onOpenChange(false);
                    toast(`Order #${order.number} cancelled`);
                  },
                },
              )
            }
          >
            Cancel order
          </Button>
        </>
      }
    >
      <Field label="Reason (optional)" htmlFor="cancel-reason">
        <div className="mb-1 flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={cn(
                "press h-8 rounded-full border px-3 text-[13px] transition-colors",
                reason === r ? "border-ink bg-ink text-bg" : "border-line bg-surface-2 text-ink-2 hover:text-ink",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <textarea
          id="cancel-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Add a note for the record"
          className="w-full resize-none rounded-[16px] border border-line-strong bg-surface px-4 py-3 text-[15px] outline-none transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)]"
        />
      </Field>
    </Dialog>
  );
}
