import { Reports } from "@/components/Insights";
import { requireRole } from "@/lib/authz";
export default async function Page() { await requireRole("staff"); return <Reports />; }
