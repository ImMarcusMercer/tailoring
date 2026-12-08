import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getConfiguredAppUrl } from "@/lib/supabase/config";

const schema = z.object({
  email: z.string().trim().email().max(254),
  display_name: z.string().trim().min(2).max(120),
  role: z.enum(["admin", "staff", "designer", "customer"]),
});

function originAllowed(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser/server clients still require authenticated owner + AAL2.
  const configured = getConfiguredAppUrl();
  const requestOrigin = new URL(request.url).origin;
  return origin === requestOrigin || (!!configured && origin === configured);
}

export async function POST(request: Request) {
  if (!originAllowed(request)) return NextResponse.json({ error: "This request could not be verified." }, { status: 403 });

  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "The account service is temporarily unavailable." }, { status: 503 });
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const actor = typeof claims?.sub === "string" ? claims.sub : "";
  if (!actor) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", actor).maybeSingle();
  if (profile?.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
  if (claims?.aal !== "aal2") return NextResponse.json({ error: "Two-factor verification is required for user invitations." }, { status: 403 });

  let input: z.infer<typeof schema>;
  try {
    input = schema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Enter a valid name, email, and role." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "User invitations are not available right now. Please contact the site administrator." }, { status: 503 });

  const redirectBase = getConfiguredAppUrl() || new URL(request.url).origin;
  const { data, error } = await admin.auth.admin.inviteUserByEmail(input.email, {
    data: { display_name: input.display_name },
    redirectTo: `${redirectBase}/auth/callback?next=/auth/update-password`,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data.user) return NextResponse.json({ error: "Invitation did not return a user." }, { status: 500 });

  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: data.user.id, display_name: input.display_name, role: input.role }, { onConflict: "id" });
  if (profileError) return NextResponse.json({ error: profileError.message }, { status: 500 });

  await admin.from("audit_logs").insert({
    actor_id: actor,
    action: "user.invite",
    entity_table: "profiles",
    entity_id: data.user.id,
    old_data: null,
    new_data: { role: input.role, display_name: input.display_name },
  });

  return NextResponse.json({ ok: true, id: data.user.id });
}
