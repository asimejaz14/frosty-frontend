"use client";

import { ArrowRight, Snowflake, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion, useSpring } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/components/ui/date";
import { DecodeText } from "@/components/ui/effects";
import { Field, Input, Switch } from "@/components/ui/form";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { hasSession } from "@/lib/auth-token";
import { cn } from "@/lib/cn";
import { DEMO, HAS_SERVER } from "@/lib/demo";
import { leaveDemo } from "@/lib/demo-switch";
import { useMounted } from "@/lib/hooks";
import { DEMO_PASSWORD, STAFF } from "@/lib/mock/seed";
import { ease, fadeUp, staggerParent } from "@/lib/motion";
import { useLogin, useMe } from "@/lib/queries";
import { PasswordInput } from "./password-input";

const TZ = "Asia/Karachi";
const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

/** Only same-site paths are allowed as a post-login destination. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && raw !== "/login" ? raw : "/";
}

export function LoginView() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const mounted = useMounted();
  const me = useMe();
  const login = useLogin();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [touched, setTouched] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Already signed in on this device: skip the form.
  useEffect(() => {
    if (mounted && hasSession() && me.data) router.replace(next);
  }, [mounted, me.data, next, router]);

  const userErr = touched && !username.trim() ? "Enter your username or email" : null;
  const passErr = touched && !password ? "Enter your password" : null;
  const serverErr = login.error instanceof Error ? login.error.message : null;

  function submit() {
    setTouched(true);
    if (!username.trim() || !password) return;
    login.mutate(
      { username: username.trim(), password, remember },
      {
        onSuccess: () => router.replace(next),
        onError: () => {
          setAttempt((a) => a + 1);
          setPassword("");
          setTouched(false);
          passwordRef.current?.focus();
        },
      },
    );
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <BrandPanel />

      <main className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5 lg:invisible">
            <span className="flex size-9 items-center justify-center rounded-[11px] bg-ink text-bg">
              <Snowflake weight="bold" className="size-[18px]" />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em]"><DecodeText text="Frosty Terrace" /></span>
          </span>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <motion.div variants={staggerParent(0.06)} initial="hidden" animate="show" className="w-full max-w-[380px]">
            <motion.h1 variants={fadeUp} className="text-[32px] font-semibold leading-tight tracking-[-0.03em]">
              Sign in
            </motion.h1>
            <motion.p variants={fadeUp} className="mt-2 text-[15px] text-ink-2">
              Use your staff account. Orders, payments and price changes are recorded under your name.
            </motion.p>

            <AnimatePresence initial={false}>
              {serverErr && (
                <motion.div
                  key="err"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: ease.out }}
                  className="overflow-hidden"
                >
                  <motion.div
                    key={attempt}
                    role="alert"
                    animate={{ x: [0, -6, 5, -3, 2, 0] }}
                    transition={{ duration: 0.36, ease: ease.out }}
                    className="mt-6 flex items-start gap-2.5 rounded-[14px] bg-danger-soft px-4 py-3 text-sm text-danger"
                  >
                    <WarningCircle weight="bold" className="mt-0.5 size-4 shrink-0" />
                    {serverErr}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.form
              variants={fadeUp}
              className="mt-7 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              noValidate
            >
              <Field label="Username or email" htmlFor="login-user" error={userErr}>
                <Input
                  id="login-user"
                  autoComplete="username"
                  // Shows the @ key on phone keyboards, since staff may sign in with an email address.
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  className="h-12"
                  value={username}
                  aria-invalid={!!userErr}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </Field>
              <Field label="Password" htmlFor="login-pass" error={passErr}>
                <PasswordInput
                  ref={passwordRef}
                  id="login-pass"
                  autoComplete="current-password"
                  className="h-12"
                  value={password}
                  aria-invalid={!!passErr}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <label className="mt-1 flex cursor-pointer items-center justify-between gap-4 rounded-[16px] border border-line px-4 py-3">
                <span>
                  <span className="block text-sm font-medium">Keep me signed in</span>
                  <span className="block text-xs text-ink-3">Only on this till. Otherwise you are signed out after the shift.</span>
                </span>
                <Switch checked={remember} onChange={setRemember} label="Keep me signed in on this device" />
              </label>
              <Button
                type="submit"
                variant="primary"
                size="xl"
                className="mt-2 w-full"
                loading={login.isPending}
                trailing={<ArrowRight weight="bold" />}
              >
                Sign in
              </Button>
            </motion.form>

            <motion.p variants={fadeUp} className="mt-6 text-center text-[13px] text-ink-3">
              Forgot your password? A colleague can reset it from Settings.
            </motion.p>

            {mounted && DEMO && (
              <motion.div variants={fadeUp} className="mt-8 rounded-[16px] border border-dashed border-line-strong p-4">
                <p className="text-xs font-medium text-ink-2">Demo accounts</p>
                <p className="mt-1 text-xs text-ink-3">
                  Password for all: <span className="font-mono text-ink-2">{DEMO_PASSWORD}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {STAFF.filter((s) => s.active).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setUsername(s.username);
                        setPassword(DEMO_PASSWORD);
                        login.reset();
                      }}
                      className={cn(
                        "press rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        username === s.username ? "border-ink bg-ink text-bg" : "border-line bg-surface hover:border-line-strong",
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                {HAS_SERVER && (
                  <button type="button" onClick={leaveDemo} className="mt-3 text-xs font-medium text-ink-2 underline underline-offset-4 hover:text-ink">
                    Leave the demo
                  </button>
                )}
              </motion.div>
            )}
          </motion.div>
        </div>
      </main>
    </div>
  );
}

/** Large-screen panel: the till's clock, since staff sign in at shift change. */
function BrandPanel() {
  const now = useNow(15_000);
  const mounted = useMounted();
  // The glow leans toward the pointer, a little behind it.
  const x = useSpring(0, { stiffness: 60, damping: 18 });
  const y = useSpring(0, { stiffness: 60, damping: 18 });
  const reduce = useReducedMotion();
  return (
    <aside
      onPointerMove={(e) => {
        if (reduce) return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.right) * 0.18);
        y.set((e.clientY - r.bottom) * 0.18);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
      className="sticky top-3 m-3 hidden h-[calc(100dvh-24px)] overflow-hidden rounded-[28px] bg-inverse p-10 text-inverse-ink lg:flex lg:flex-col"
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 -right-32 size-[520px] rounded-full opacity-60 blur-3xl"
        style={{ x, y, background: "radial-gradient(circle, color-mix(in oklab, var(--accent) 55%, transparent), transparent 65%)" }}
      />
      <div className="relative flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-[13px] bg-inverse-ink text-inverse">
          <Snowflake weight="bold" className="size-[22px]" />
        </span>
        <span className="leading-none">
          <span className="block text-[17px] font-semibold tracking-[-0.02em]"><DecodeText text="Frosty Terrace" /></span>
          <span className="mt-1.5 block text-[12px] text-inverse-ink-2">Point of sale</span>
        </span>
      </div>

      <div className="relative mt-auto">
        <p className="tabular text-[112px] font-light leading-[0.9] tracking-[-0.06em]">
          {mounted ? timeFmt.format(now) : "--:--"}
        </p>
        <p className="mt-4 text-lg text-inverse-ink-2">{mounted ? dateFmt.format(now) : "\u00a0"}</p>
        <p className="mt-10 max-w-sm text-sm leading-relaxed text-inverse-ink-2">
          Orders, shisha, payments and the daily closing for the terrace. Each person signs in with their own account so the audit log shows who did what.
        </p>
      </div>
    </aside>
  );
}
