import { DesignAdmin } from "@/components/DesignPages";
import { requireAdmin } from "@/lib/authz";

export default async function Page({ searchParams }: { searchParams: Promise<{ create?: string; custom?: string }> }) {
  await requireAdmin({ requireAal2: true });
  const params = await searchParams;
  return <DesignAdmin initialCreate={params.create === "1"} initialCustom={params.custom === "1"} />;
}
