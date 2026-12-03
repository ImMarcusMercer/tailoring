import { Checkout } from "@/components/OrderPages";
import { requireSection } from "@/lib/authz";
export default async function Page({ searchParams }: { searchParams: Promise<{design?:string;size?:string;sex?:string}> }) {
  await requireSection("orders");
  const p = await searchParams;
  return <Checkout key={`${p.design}-${p.size}-${p.sex}`} designId={p.design || ""} selectedSize={p.size || "M"} selectedSex={p.sex}/>;
}
