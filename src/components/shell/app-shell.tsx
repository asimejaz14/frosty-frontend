"use client";

import * as DM from "@radix-ui/react-dropdown-menu";
import {
  ArrowClockwise,
  ChartLineUp,
  ClockCounterClockwise,
  DotsThreeOutline,
  ForkKnife,
  GearSix,
  Key,
  MagnifyingGlass,
  Plus,
  Receipt,
  SignOut,
  Snowflake,
  SquaresFour,
  UsersThree,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useEffect, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Avatar, Kbd } from "@/components/ui/data";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";
import { ease, spring } from "@/lib/motion";
import { ChangePasswordDialog } from "@/components/auth/change-password-dialog";
import { hasSession, onSessionExpired } from "@/lib/auth-token";
import { DEMO } from "@/lib/demo";
import { useMounted } from "@/lib/hooks";
import { statusOf, useLogout, useMe, useOrders, useSettings } from "@/lib/queries";
import { NewOrderProvider, useNewOrder } from "./new-order";
import { OrderSearch } from "./order-search";
import { ThemeToggle } from "./theme-toggle";
import { displayUsername } from "@/lib/username";

const NAV = [
  { href: "/", label: "Dashboard", icon: SquaresFour },
  { href: "/orders", label: "Orders", icon: Receipt },
  { href: "/menu", label: "Menu", icon: ForkKnife },
  { href: "/customers", label: "Customers", icon: UsersThree },
  { href: "/reports", label: "Reports", icon: ChartLineUp },
  { href: "/audit", label: "Audit log", icon: ClockCounterClockwise },
] as const;

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

/** Public routes render without the app chrome or the session check. */
const PUBLIC_ROUTES = ["/login"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (PUBLIC_ROUTES.includes(pathname)) return <>{children}</>;
  return <AuthGate>{children}</AuthGate>;
}

/**
 * Client-side gate: no token, or a token the API rejects, sends the user to
 * sign-in with a `next` link back. The API still enforces auth on every call.
 */
function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const mounted = useMounted();
  const me = useMe();
  const loginUrl = `/login?next=${encodeURIComponent(pathname)}`;
  const signedOut = mounted && (!hasSession() || statusOf(me.error) === 401);

  useEffect(
    () =>
      onSessionExpired(() => {
        qc.clear();
        toast.message("Your session ended", { id: "session-expired", description: "Sign in again to continue." });
        router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      }),
    [qc, router],
  );
  useEffect(() => {
    if (signedOut) router.replace(loginUrl);
  }, [signedOut, loginUrl, router]);

  if (me.data)
    return (
      <NewOrderProvider>
        <SignedInShell>{children}</SignedInShell>
      </NewOrderProvider>
    );
  if (me.isError && !signedOut)
    return (
      <Splash>
        <p className="text-sm font-medium">Could not reach the server</p>
        <p className="mt-1 text-sm text-ink-3">Check the connection, then try again.</p>
        <Button className="mt-4" size="sm" icon={<ArrowClockwise weight="bold" />} onClick={() => me.refetch()}>
          Try again
        </Button>
      </Splash>
    );
  return <Splash />;
}

function Splash({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <motion.span
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3, ease: ease.out }}
        className="mb-5 flex size-12 items-center justify-center rounded-[14px] bg-ink text-bg"
      >
        <Snowflake weight="bold" className="size-6" />
      </motion.span>
      {children ?? <span className="sr-only">Loading</span>}
    </div>
  );
}

function SignedInShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { openNewOrder } = useNewOrder();
  const [searchOpen, setSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const running = useOrders({ status: "running" });
  const runningCount = running.data?.length ?? 0;
  useSettings(); // keeps the business clock in sync

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const section = pathname.split("/")[1] ?? "";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md supports-[backdrop-filter]:bg-bg/75">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:gap-6">
          <Link href="/" className="press flex items-center gap-2.5 rounded-full pr-2" aria-label="Frosty Terrace, dashboard">
            <span className="flex size-9 items-center justify-center rounded-[11px] bg-ink text-bg">
              <Snowflake weight="bold" className="size-[18px]" />
            </span>
            <span className="flex flex-col whitespace-nowrap leading-none lg:hidden xl:flex">
              <span className="text-[15px] font-semibold tracking-[-0.02em]">Frosty Terrace</span>
              <span className="mt-1 text-[11px] font-medium text-ink-3">Point of sale</span>
            </span>
          </Link>
          {DEMO && (
            <Link
              href="/settings#demo"
              title="You are looking at demo data. Open Settings to turn it off."
              className="press -ml-2 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text lg:-ml-4"
            >
              Demo
            </Link>
          )}

          <nav aria-label="Main" className="hidden flex-1 justify-center lg:flex">
            <ul className="flex items-center gap-0.5 rounded-full border border-line bg-surface-2/70 p-1">
              {NAV.map((n) => {
                const active = isActive(pathname, n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-medium transition-colors duration-200",
                        active ? "text-bg" : "text-ink-2 hover:text-ink",
                      )}
                    >
                      {active && (
                        <motion.span layoutId="nav-pill" transition={spring.snappy} className="absolute inset-0 rounded-full bg-ink" />
                      )}
                      <span className="relative">{n.label}</span>
                      {n.href === "/orders" && runningCount > 0 && (
                        <span
                          className={cn(
                            "tabular relative rounded-full px-1.5 text-[11px] leading-[17px] transition-colors",
                            active ? "bg-accent text-accent-ink" : "bg-accent-soft text-accent-text",
                          )}
                          aria-label={`${runningCount} running`}
                        >
                          {runningCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="press hidden h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-sm text-ink-3 transition-colors whitespace-nowrap hover:border-line-strong hover:text-ink min-[1400px]:flex"
            >
              <MagnifyingGlass weight="bold" className="size-4" />
              <span className="pr-4">Find order</span>
              <Kbd>Ctrl K</Kbd>
            </button>
            <IconButton label="Find order" className="min-[1400px]:hidden" onClick={() => setSearchOpen(true)}>
              <MagnifyingGlass weight="bold" />
            </IconButton>
            <ThemeToggle />
            <Link href="/settings" aria-label="Settings" title="Settings" className={cn("hidden lg:block")}>
              <span
                className={cn(
                  "press flex size-10 items-center justify-center rounded-full transition-colors hover:bg-surface-3/70",
                  section === "settings" ? "bg-surface-3 text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                <GearSix weight="bold" className="size-[18px] transition-transform duration-500 ease-[var(--ease-out)] hover:rotate-90" />
              </span>
            </Link>
            <UserMenu />
            <span className="ml-2 hidden sm:block">
              <Button variant="accent" icon={<Plus weight="bold" />} onClick={openNewOrder} title="Start a new order (shortcut: N)" aria-keyshortcuts="n">
                New order
              </Button>
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-12 lg:pt-8">
        <motion.div
          key={section}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: ease.out }}
        >
          {children}
        </motion.div>
      </main>

      <MobileTabBar
        pathname={pathname}
        runningCount={runningCount}
        onNewOrder={openNewOrder}
        onMore={() => setMoreOpen(true)}
      />
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} pathname={pathname} />
      <OrderSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

function UserMenu() {
  const me = useMe();
  const logout = useLogout();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  if (!me.data) return <span className="ml-1 size-9 rounded-full skeleton" />;
  const signOut = () =>
    logout.mutate(undefined, {
      onSettled: () => {
        router.replace("/login");
        toast.success("Signed out");
      },
    });
  const base = "flex w-full cursor-pointer items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-sm outline-none transition-colors";
  const item = `${base} text-ink-2 data-[highlighted]:bg-surface-2 data-[highlighted]:text-ink`;
  return (
    <>
      <DM.Root open={open} onOpenChange={setOpen}>
        <DM.Trigger asChild>
          <button
            type="button"
            className="press ml-1 flex items-center gap-2 rounded-full p-0.5 pr-0.5 transition-colors hover:bg-surface-3/70 min-[1400px]:pr-3"
            aria-label={`Signed in as ${me.data.name}. Account menu`}
          >
            <Avatar name={me.data.name} size={36} />
            <span className="hidden whitespace-nowrap text-left leading-tight min-[1400px]:block">
              <span className="block text-[13px] font-semibold">{me.data.name}</span>
              <span className="block text-[11px] text-ink-3">On shift</span>
            </span>
          </button>
        </DM.Trigger>
        <AnimatePresence>
          {open && (
            <DM.Portal forceMount>
              <DM.Content asChild forceMount align="end" sideOffset={8}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: ease.out } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
                  style={{ transformOrigin: "var(--radix-dropdown-menu-content-transform-origin)" }}
                  className="z-50 w-64 rounded-[16px] border border-line bg-surface p-1.5 shadow-lg outline-none"
                >
                  <div className="flex items-center gap-3 px-2.5 pb-2.5 pt-1.5">
                    <Avatar name={me.data.name} size={36} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{me.data.name}</p>
                      <p className="truncate text-xs text-ink-3">{displayUsername(me.data.username)}</p>
                    </div>
                  </div>
                  <p className="mx-2.5 mb-1.5 rounded-[10px] bg-surface-2 px-2.5 py-2 text-xs text-ink-2">
                    Everything you do is recorded under your name. Sign out before handing over the till.
                  </p>
                  <DM.Item onSelect={() => setPwOpen(true)} className={item}>
                    <Key className="size-4" /> Change password
                  </DM.Item>
                  <DM.Item asChild>
                    <Link href="/settings" className={item}>
                      <GearSix className="size-4" /> Settings
                    </Link>
                  </DM.Item>
                  <DM.Separator className="my-1.5 h-px bg-line" />
                  <DM.Item onSelect={signOut} className={cn(base, "text-danger data-[highlighted]:bg-danger-soft")}>
                    <SignOut weight="bold" className="size-4" /> Sign out
                  </DM.Item>
                </motion.div>
              </DM.Content>
            </DM.Portal>
          )}
        </AnimatePresence>
      </DM.Root>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </>
  );
}

const TAB_ITEMS = [NAV[0], NAV[1], null, NAV[4]] as const;

function MobileTabBar({
  pathname,
  runningCount,
  onNewOrder,
  onMore,
}: {
  pathname: string;
  runningCount: number;
  onNewOrder: () => void;
  onMore: () => void;
}) {
  const moreActive = ["/menu", "/customers", "/audit", "/settings"].some((p) => pathname.startsWith(p));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid h-[68px] max-w-md grid-cols-5 items-center px-2">
        {TAB_ITEMS.map((n) =>
          n === null ? (
            <li key="new" className="flex justify-center">
              <button
                type="button"
                onClick={onNewOrder}
                aria-label="New order"
                className="press flex size-12 items-center justify-center rounded-full bg-accent text-accent-ink shadow-md"
              >
                <Plus weight="bold" className="size-5" />
              </button>
            </li>
          ) : (
            <li key={n.href}>
              <TabLink href={n.href} label={n.label} icon={n.icon} active={isActive(pathname, n.href)} badge={n.href === "/orders" ? runningCount : 0} />
            </li>
          ),
        )}
        <li>
          <button
            type="button"
            onClick={onMore}
            className={cn("flex w-full flex-col items-center gap-1 py-1 text-[11px] font-medium", moreActive ? "text-ink" : "text-ink-3")}
          >
            <DotsThreeOutline weight={moreActive ? "fill" : "regular"} className="size-[22px]" />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

function TabLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
}: {
  href: string;
  label: string;
  icon: (typeof NAV)[number]["icon"];
  active: boolean;
  badge: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn("relative flex flex-col items-center gap-1 py-1 text-[11px] font-medium transition-colors", active ? "text-ink" : "text-ink-3")}
    >
      <span className="relative">
        <Icon weight={active ? "fill" : "regular"} className="size-[22px]" />
        {badge > 0 && (
          <span className="tabular absolute -right-2.5 -top-1 rounded-full bg-accent px-1 text-[10px] leading-[15px] text-accent-ink">
            {badge}
          </span>
        )}
      </span>
      {label}
    </Link>
  );
}

function MoreSheet({ open, onOpenChange, pathname }: { open: boolean; onOpenChange: (o: boolean) => void; pathname: string }) {
  const items = [NAV[2], NAV[3], NAV[5], { href: "/settings", label: "Settings", icon: GearSix }] as const;
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="More">
      <ul className="grid grid-cols-2 gap-2">
        {items.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                onClick={() => onOpenChange(false)}
                className={cn(
                  "press flex h-24 flex-col justify-between rounded-[16px] border p-4 text-sm font-medium",
                  active ? "border-ink bg-ink text-bg" : "border-line bg-surface-2 text-ink",
                )}
              >
                <n.icon className="size-6" weight={active ? "fill" : "regular"} />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
