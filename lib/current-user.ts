import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isDemoMode } from "./supabase/config";
import type { Role } from "./types";

export type AssuranceLevel = "aal1" | "aal2";
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  demo: boolean;
  aal: AssuranceLevel;
};

const roles: Role[] = ["owner", "admin", "staff", "customer"];

export async function getCurrentUser(): Promise<CurrentUser> {
  if (isDemoMode()) {
    return {
      id: "demo-owner",
      name: "Demo Owner",
      email: "owner@demo.local",
      role: "owner",
      demo: true,
      aal: "aal2",
    };
  }

  const supabase = await createClient();
  if (!supabase) redirect("/auth?error=Supabase%20is%20not%20configured");

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : "";
  if (claimsError || !userId) redirect("/auth");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw new Error(`Unable to load account profile: ${profileError.message}`);

  const role = roles.includes(profile?.role as Role)
    ? (profile?.role as Role)
    : "customer";
  const email = typeof claims?.email === "string" ? claims.email : "";
  const aal: AssuranceLevel = claims?.aal === "aal2" ? "aal2" : "aal1";

  return {
    id: userId,
    name: profile?.display_name || email.split("@")[0] || "User",
    email,
    role,
    demo: false,
    aal,
  };
}
