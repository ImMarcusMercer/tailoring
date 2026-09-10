import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/authz";

export default async function Page() {
  await requireAdmin({ requireAal2: true });
  redirect("/designs/admin?custom=1");
}
