import { Suppliers } from "@/components/Operations";
import { requireRole } from "@/lib/authz";
export default async function Page() { await requireRole("staff"); return <Suppliers />; }
