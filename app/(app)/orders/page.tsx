import { Orders } from "@/components/OrderPages";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("orders"); return <Orders />; }
