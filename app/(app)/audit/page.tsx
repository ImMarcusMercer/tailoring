import { Audit } from "@/components/Insights";
import { requireAdmin } from "@/lib/authz";
export default async function Page() { await requireAdmin(); return <Audit />; }
