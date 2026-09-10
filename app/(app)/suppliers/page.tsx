import { Suppliers } from "@/components/Operations";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("suppliers"); return <Suppliers />; }
