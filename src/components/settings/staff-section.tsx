"use client";

import { Key, PencilSimple, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { ChangePasswordDialog, MIN_PASSWORD } from "@/components/auth/change-password-dialog";
import { PasswordInput } from "@/components/auth/password-input";
import { Button, IconButton } from "@/components/ui/button";
import { Avatar, Skeleton } from "@/components/ui/data";
import { Field, Input, Switch } from "@/components/ui/form";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { useOnChange } from "@/lib/hooks";
import { useMe, useResetStaffPassword, useSaveStaff, useStaff } from "@/lib/queries";
import type { Staff } from "@/lib/types";
import { USERNAME_RE, displayUsername } from "@/lib/username";


/** The signed-in person's own account. */
export function AccountSection() {
  const me = useMe();
  const [pwOpen, setPwOpen] = useState(false);
  if (!me.data) return <Skeleton className="h-16 max-w-xl" />;
  return (
    <div className="flex max-w-xl flex-wrap items-center gap-4 rounded-[16px] border border-line p-4">
      <Avatar name={me.data.name} size={44} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{me.data.name}</p>
        <p className="text-sm text-ink-3">
          {displayUsername(me.data.username)}
          {me.data.lastSignInAt && <> · signed in {formatDateTime(me.data.lastSignInAt)}</>}
        </p>
      </div>
      <Button icon={<Key weight="bold" />} onClick={() => setPwOpen(true)}>
        Change password
      </Button>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </div>
  );
}

/** Staff accounts. Single role: anyone signed in can manage accounts in this release. */
export function StaffSection() {
  const staff = useStaff();
  const me = useMe();
  const save = useSaveStaff();
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [resetting, setResetting] = useState<Staff | null>(null);

  return (
    <div className="flex max-w-xl flex-col gap-3">
      {staff.isPending ? (
        <Skeleton className="h-48" />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[16px] border border-line">
          {staff.data?.map((s) => {
            const self = s.id === me.data?.id;
            return (
              <li key={s.id} className={cn("flex items-center gap-3 px-4 py-3", !s.active && "bg-surface-2/60")}>
                <Avatar name={s.name} size={36} />
                <div className="min-w-0 flex-1">
                  <p className={cn("flex items-center gap-2 truncate font-medium", !s.active && "text-ink-3")}>
                    {s.name}
                    {self && <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">You</span>}
                    {!s.active && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-ink-3">Deactivated</span>}
                  </p>
                  <p className="truncate text-xs text-ink-3">
                    {displayUsername(s.username)} · {s.lastSignInAt ? `last signed in ${formatDateTime(s.lastSignInAt)}` : "never signed in"}
                  </p>
                </div>
                <IconButton label={`Reset password for ${s.name}`} size="sm" onClick={() => setResetting(s)} disabled={self}>
                  <Key />
                </IconButton>
                <IconButton label={`Edit ${s.name}`} size="sm" onClick={() => setEditing(s)}>
                  <PencilSimple />
                </IconButton>
                <Switch
                  checked={s.active}
                  disabled={self || save.isPending}
                  label={`${s.name} can sign in`}
                  onChange={(v) =>
                    save.mutate(
                      { id: s.id, input: { active: v } },
                      {
                        onSuccess: () => toast.success(v ? `${s.name} can sign in again` : `${s.name} is deactivated and signed out`),
                        onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update"),
                      },
                    )
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-ink-3">
        Deactivating keeps the person&apos;s history in reports and the audit log. Use your own password change for your account.
      </p>
      <div>
        <Button icon={<Plus weight="bold" />} onClick={() => setEditing("new")}>
          Add staff account
        </Button>
      </div>
      <StaffSheet staff={editing === "new" ? null : editing} open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} />
      <ResetPasswordDialog staff={resetting} onOpenChange={(o) => !o && setResetting(null)} />
    </div>
  );
}

function StaffSheet({ staff, open, onOpenChange }: { staff: Staff | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const save = useSaveStaff();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  useOnChange(open ? (staff?.id ?? "new") : null, (k) => {
    if (k === null) return;
    setName(staff?.name ?? "");
    setUsername(staff?.username ?? "");
    setPassword("");
    setTouched(false);
    save.reset();
  });

  const nameErr = touched && !name.trim() ? "Name is required" : null;
  const userErr = touched && !USERNAME_RE.test(username) ? "3 to 64 lowercase letters, numbers, dots or dashes, or an email address" : null;
  const passErr = !staff && touched && password.length < MIN_PASSWORD ? `At least ${MIN_PASSWORD} characters` : null;
  const serverErr = save.error instanceof Error ? save.error.message : null;

  function submit() {
    setTouched(true);
    if (!name.trim() || !USERNAME_RE.test(username) || (!staff && password.length < MIN_PASSWORD)) return;
    save.mutate(
      { id: staff?.id, input: staff ? { name, username } : { name, username, password } },
      {
        onSuccess: (s) => {
          toast.success(staff ? "Account updated" : `${s.name} can now sign in as ${displayUsername(s.username)}`);
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={staff ? "Edit staff account" : "New staff account"}
      description={staff ? "Changes are recorded in the audit log." : "Share the temporary password in person; they can change it after signing in."}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>{staff ? "Save" : "Create account"}</Button>
        </>
      }
    >
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {serverErr && <p role="alert" className="rounded-[14px] bg-danger-soft px-4 py-3 text-sm text-danger">{serverErr}</p>}
        <Field label="Full name" htmlFor="st-name" error={nameErr}>
          <Input id="st-name" autoFocus value={name} aria-invalid={!!nameErr} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Username" htmlFor="st-user" error={userErr} hint="Used to sign in. A short name or an email address, no spaces.">
          <Input
            id="st-user"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            aria-invalid={!!userErr}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
          />
        </Field>
        {!staff && (
          <Field label="Temporary password" htmlFor="st-pass" error={passErr} hint={`At least ${MIN_PASSWORD} characters.`}>
            <PasswordInput id="st-pass" autoComplete="new-password" value={password} aria-invalid={!!passErr} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function ResetPasswordDialog({ staff, onOpenChange }: { staff: Staff | null; onOpenChange: (o: boolean) => void }) {
  const reset = useResetStaffPassword();
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState(false);
  useOnChange(staff?.id ?? null, () => {
    setPassword("");
    setTouched(false);
    reset.reset();
  });
  const err = touched && password.length < MIN_PASSWORD ? `At least ${MIN_PASSWORD} characters` : null;
  const serverErr = reset.error instanceof Error ? reset.error.message : null;

  function submit() {
    setTouched(true);
    if (!staff || password.length < MIN_PASSWORD) return;
    reset.mutate(
      { id: staff.id, password },
      {
        onSuccess: () => {
          toast.success(`Password reset for ${staff.name}`);
          onOpenChange(false);
        },
      },
    );
  }

  return (
    <Dialog
      open={!!staff}
      onOpenChange={onOpenChange}
      size="sm"
      title={staff ? `Reset password for ${staff.name}` : "Reset password"}
      description="They will be signed out everywhere and use this password next time."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={reset.isPending} onClick={submit}>Reset password</Button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="New temporary password" htmlFor="rp-pass" error={serverErr ?? err}>
          <PasswordInput id="rp-pass" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
