import { Designs } from "@/components/DesignPages";
import { requireSection } from "@/lib/authz";
export default async function Page() { await requireSection("designs"); return <Designs />; }
