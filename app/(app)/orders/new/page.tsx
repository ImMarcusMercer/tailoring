import { Checkout } from "@/components/OrderPages";
import { requireSection } from "@/lib/authz";
export default async function Page({ searchParams }: { searchParams: Promise<{design?:string;size?:string}> }) {
  await requireSection("orders");
  const p = await searchParams;
  return <Checkout designId={p.design || ""} selectedSize={p.size || "M"}/>;
}
