import { requireSection } from "@/lib/authz";
import CustomDesignRequests from "@/components/CustomDesignRequests";

export default async function Page() {
  await requireSection("designs");
  return <CustomDesignRequests />;
}
