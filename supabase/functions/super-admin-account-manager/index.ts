import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});

function temporaryPassword(length = 14) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => chars[b % chars.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Server configuration is incomplete" }, 500);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: callerData, error: callerError } = await caller.auth.getUser();
  if (callerError || !callerData.user) return json({ error: "Invalid session" }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: superAdmin, error: roleError } = await admin.from("system_admins")
    .select("user_id").eq("user_id", callerData.user.id).eq("role", "super_admin").eq("is_active", true).maybeSingle();
  if (roleError || !superAdmin) return json({ error: "Ruhusa ya Super Admin inahitajika." }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Taarifa si sahihi." }, 400); }
  const action = String(body.action || "list");

  if (action === "list") {
    const [schoolsResult, adminsResult, membersResult, staffResult, systemAdminsResult] = await Promise.all([
      admin.from("schools").select("id, school_name"),
      admin.from("school_admin_profiles").select("id, school_id, user_id, username, created_at"),
      admin.from("school_members").select("school_id, user_id, is_active, role, created_at").eq("role", "school_admin"),
      admin.from("school_staff_accounts").select("id, school_id, user_id, display_name, email, phone, role, is_active, created_at"),
      admin.from("system_admins").select("user_id, role, is_active"),
    ]);
    const failure = schoolsResult.error || adminsResult.error || membersResult.error || staffResult.error || systemAdminsResult.error;
    if (failure) return json({ error: failure.message }, 500);
    const schoolNames = new Map((schoolsResult.data || []).map((s: any) => [s.id, s.school_name]));
    const rows: any[] = [];
    const adminAccounts = new Map<string, any>();
    for (const item of adminsResult.data || []) adminAccounts.set(item.user_id, { ...item });
    // Some older School Admin accounts were created in school_members without a
    // school_admin_profiles row. Include them too, and use email as login identifier.
    for (const member of membersResult.data || []) {
      const existing = adminAccounts.get(member.user_id);
      if (existing) {
        existing.is_active = member.is_active;
        continue;
      }
      adminAccounts.set(member.user_id, {
        id: member.user_id, user_id: member.user_id, school_id: member.school_id,
        username: null, created_at: member.created_at, is_active: member.is_active,
      });
    }
    for (const item of adminAccounts.values()) {
      const { data: authData } = await admin.auth.admin.getUserById(item.user_id);
      const email = authData?.user?.email || "";
      const username = item.username || authData?.user?.user_metadata?.username || "";
      rows.push({
        id: item.id, user_id: item.user_id, account_type: "school_admin",
        name: authData?.user?.user_metadata?.display_name || "School Admin",
        username, login_identifier: username || email, email,
        school_id: item.school_id, school_name: schoolNames.get(item.school_id) || "Shule haijulikani",
        role: "Msimamizi wa shule", is_active: item.is_active ?? !authData?.user?.banned_until,
        created_at: item.created_at,
      });
    }
    for (const item of staffResult.data || []) {
      const { data: authData } = await admin.auth.admin.getUserById(item.user_id);
      const roleLabels: Record<string, string> = {
        class_teacher: "Mwalimu wa darasa", head_teacher: "Mwalimu Mkuu",
        accountant: "Mhasibu", teacher: "Mwalimu", academic: "Academic",
      };
      rows.push({
        id: item.id, user_id: item.user_id, account_type: "school_staff",
        name: item.display_name, username: item.phone || item.email || authData?.user?.email || "",
        login_identifier: item.phone || item.email || authData?.user?.email || "",
        email: item.email || authData?.user?.email || "",
        phone: item.phone || "", school_id: item.school_id,
        school_name: schoolNames.get(item.school_id) || "Shule haijulikani",
        role: roleLabels[item.role] || item.role, is_active: item.is_active,
        created_at: item.created_at,
      });
    }
    for (const item of systemAdminsResult.data || []) {
      const { data: authData } = await admin.auth.admin.getUserById(item.user_id);
      rows.push({
        id: item.user_id, user_id: item.user_id, account_type: "system_admin",
        name: authData?.user?.user_metadata?.display_name || "Super Admin",
        username: authData?.user?.email || "", login_identifier: authData?.user?.email || "",
        email: authData?.user?.email || "", school_id: null, school_name: "Mfumo mzima",
        role: item.role === "super_admin" ? "Super Admin" : item.role,
        is_active: item.is_active, created_at: authData?.user?.created_at || null,
      });
    }
    rows.sort((a, b) => String(a.school_name).localeCompare(String(b.school_name)) || String(a.name).localeCompare(String(b.name)));
    return json({ success: true, accounts: rows });
  }

  if (action === "reset_password") {
    const userId = String(body.user_id || "");
    const accountType = String(body.account_type || "");
    if (!userId || !["school_admin", "school_staff", "system_admin"].includes(accountType)) {
      return json({ error: "Akaunti iliyochaguliwa si sahihi." }, 400);
    }
    let exists = false;
    if (accountType === "school_admin") {
      const [{ data: profile, error: profileError }, { data: membership, error: membershipError }] = await Promise.all([
        admin.from("school_admin_profiles").select("user_id").eq("user_id", userId).maybeSingle(),
        admin.from("school_members").select("user_id").eq("user_id", userId).eq("role", "school_admin").maybeSingle(),
      ]);
      if (profileError || membershipError) return json({ error: profileError?.message || membershipError?.message }, 500);
      exists = !!profile || !!membership;
    } else if (accountType === "school_staff") {
      const { data, error } = await admin.from("school_staff_accounts").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500);
      exists = !!data;
    } else {
      const { data, error } = await admin.from("system_admins").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500);
      exists = !!data;
    }
    if (!exists) return json({ error: "Akaunti haikupatikana au haipo tena." }, 404);

    const password = temporaryPassword();
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
    if (updateError) return json({ error: updateError.message }, 400);
    return json({ success: true, temporary_password: password, message: "Password mpya ya muda imetengenezwa. Ionyeshe kwa mwenye akaunti mara moja." });
  }

  return json({ error: "Kitendo hakitambuliki." }, 400);
});
