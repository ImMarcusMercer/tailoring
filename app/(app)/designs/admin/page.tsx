import { DesignAdmin } from "@/components/DesignPages";
import { requireAdmin } from "@/lib/authz";
export default async function Page() { await requireAdmin({ requireAal2: true }); return <DesignAdmin />; }
