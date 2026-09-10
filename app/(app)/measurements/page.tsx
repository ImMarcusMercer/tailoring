import { Measurements } from "@/components/Operations";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("measurements"); return <Measurements />; }
