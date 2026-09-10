import { Reports } from "@/components/Insights";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("reports"); return <Reports />; }
