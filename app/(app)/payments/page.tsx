import { Payments } from "@/components/OrderPages";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("payments"); return <Payments />; }
