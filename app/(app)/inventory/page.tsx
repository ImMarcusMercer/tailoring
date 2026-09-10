import { Inventory } from "@/components/Operations";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("inventory"); return <Inventory />; }
