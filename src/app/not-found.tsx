import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-sm font-medium text-ink-3">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">This page does not exist</h1>
      <p className="mt-2 text-sm text-ink-2">Check the address, or head back to the dashboard.</p>
      <Link href="/" className="press mt-6 inline-flex h-10 items-center rounded-full bg-ink px-4 text-sm font-medium text-bg">
        Go to dashboard
      </Link>
    </div>
  );
}
