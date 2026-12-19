import type { Metadata } from "next";
import { OrderWorkspace } from "@/components/orders/order-workspace";

export const metadata: Metadata = { title: "Order" };

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  return <OrderWorkspace id={id} />;
}
