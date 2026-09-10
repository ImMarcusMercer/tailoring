import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isDemoMode } from "./supabase/config";
import type { Role } from "./types";

export type AssuranceLevel = "aal1" | "aal2";
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  demo: boolean;
  aal: AssuranceLevel;
};

const roles: Role[] = ["owner", "admin", "staff", "customer"];

export async function getCurrentUser(): Promise<CurrentUser> {
  if (isDemoMode()) {
    return {
      id: "demo-owner",
      name: "Shop Owner",
      email: "owner@example.invalid",
      phone: "",
      role: "owner",
      demo: true,
      aal: "aal2",
    };
  }

  const supabase = await createClient();
  if (!supabase) redirect("/auth?error=Service%20temporarily%20unavailable");

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : "";
  if (claimsError || !userId) redirect("/auth");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, phone, role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw new Error("We could not load your account profile. Please try again.");

  const role = roles.includes(profile?.role as Role)
    ? (profile?.role as Role)
    : "customer";
  const email = typeof claims?.email === "string" ? claims.email : "";
  const aal: AssuranceLevel = claims?.aal === "aal2" ? "aal2" : "aal1";

  return {
    id: userId,
    name: profile?.display_name || email.split("@")[0] || "User",
    email,
    phone: profile?.phone || "",
    role,
    demo: false,
    aal,
  };
}
