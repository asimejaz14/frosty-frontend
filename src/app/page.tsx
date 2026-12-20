import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";

// The root layout's title template only applies below it, so the home page spells it out.
export const metadata: Metadata = { title: { absolute: "Dashboard - Frosty" } };

export default function DashboardPage() {
  return <DashboardView />;
}
