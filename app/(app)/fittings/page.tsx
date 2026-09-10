import { Fittings } from "@/components/Operations";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("fittings"); return <Fittings />; }
