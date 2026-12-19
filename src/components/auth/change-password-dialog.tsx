"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { useOnChange } from "@/lib/hooks";
import { useChangePassword } from "@/lib/queries";
import { PasswordInput } from "./password-input";

export const MIN_PASSWORD = 8;

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  useOnChange(open, (o) => {
    if (!o) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setTouched(false);
    change.reset();
  });

  const nextErr = touched && next.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters` : null;
  const confirmErr = touched && confirm !== next ? "Passwords do not match" : null;
  const serverErr = change.error instanceof Error ? change.error.message : null;

  function submit() {
    setTouched(true);
    if (!current || next.length < MIN_PASSWORD || confirm !== next) return;
    change.mutate({ currentPassword: current, newPassword: next }, { onSuccess: () => onOpenChange(false) });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Change password"
      description="Other devices stay signed in until their session ends."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={change.isPending} onClick={submit}>Change password</Button>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Current password" htmlFor="pw-current" error={serverErr ?? (touched && !current ? "Enter your current password" : null)}>
          <PasswordInput id="pw-current" autoComplete="current-password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" htmlFor="pw-next" error={nextErr} hint={`At least ${MIN_PASSWORD} characters.`}>
          <PasswordInput id="pw-next" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field label="Confirm new password" htmlFor="pw-confirm" error={confirmErr}>
          <PasswordInput id="pw-confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
