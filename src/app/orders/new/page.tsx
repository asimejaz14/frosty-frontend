import type { Metadata } from "next";
import { NewOrderWorkspace } from "@/components/orders/new-order-workspace";

export const metadata: Metadata = { title: "New order" };

export default function NewOrderPage() {
  return <NewOrderWorkspace />;
}
