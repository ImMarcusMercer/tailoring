import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isDemoMode } from "./supabase/config";
import {accountRoles,type Role} from "./types";
import {cookies} from 'next/headers';
import {guestCookie} from './guest-access';

export type AssuranceLevel = "aal1" | "aal2";
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  demo: boolean;
  aal: AssuranceLevel;
  guest?: boolean;
};

export function guestUser():CurrentUser{return {id:'guest',name:'Guest',email:'',phone:'',role:'customer',demo:false,aal:'aal1',guest:true};}

export async function getCurrentUser({allowGuest=false}:{allowGuest?:boolean}={}): Promise<CurrentUser> {
  if (isDemoMode()) {
    if((await cookies()).get(guestCookie)?.value==='1'){
      if(allowGuest)return guestUser();
      redirect('/auth');
    }
    // Server-only local demonstration persona; never changes connected authorization.
    const customerDemo=process.env.DEMO_ACCOUNT_ROLE==='customer';
    return {
      id: customerDemo?"demo-customer":"demo-owner",
      name: customerDemo?"Demo Customer":"Shop Owner",
      email: customerDemo?"customer@example.invalid":"owner@example.invalid",
      phone: "",
      role: customerDemo?"customer":"owner",
      demo: true,
      aal: "aal2",
    };
  }

  const supabase = await createClient();
  if (!supabase) {if(allowGuest)return guestUser();redirect("/auth?error=Service%20temporarily%20unavailable");}

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : "";
  if (claimsError || !userId) {if(allowGuest)return guestUser();redirect("/auth");}

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("display_name, phone, role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw new Error("We could not load your account profile. Please try again.");

  const role = accountRoles.includes(profile?.role as Role)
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
