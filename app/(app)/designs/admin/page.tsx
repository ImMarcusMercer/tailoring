import { redirect } from "next/navigation";
import { DesignAdmin } from "@/components/DesignPages";
import { requireAdmin } from "@/lib/authz";

export default async function Page({ searchParams }: { searchParams: Promise<{ create?: string; custom?: string }> }) {
  await requireAdmin({ requireAal2: true });
  const params = await searchParams;
  if (params.create === "1") redirect("/designs/studio");
  return <DesignAdmin initialCustom={params.custom === "1"} />;
}
