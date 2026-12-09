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
  const callerId = callerData.user.id;
  const { data: superAdmin, error: roleError } = await admin.from("system_admins")
    .select("user_id").eq("user_id", callerId).eq("role", "super_admin").eq("is_active", true).maybeSingle();
  if (roleError) return json({ error: roleError.message }, 500);

  const isSuperAdmin = !!superAdmin;
  const allowedSchoolIds = new Set<string>();
  if (!isSuperAdmin) {
    const [{ data: profile, error: profileError }, { data: memberships, error: membershipsError }] = await Promise.all([
      admin.from("school_admin_profiles").select("school_id").eq("user_id", callerId).maybeSingle(),
      admin.from("school_members").select("school_id").eq("user_id", callerId).eq("role", "school_admin").eq("is_active", true),
    ]);
    if (profileError || membershipsError) return json({ error: profileError?.message || membershipsError?.message }, 500);
    if (profile?.school_id) allowedSchoolIds.add(profile.school_id);
    for (const item of memberships || []) if (item.school_id) allowedSchoolIds.add(item.school_id);
    if (allowedSchoolIds.size === 0) return json({ error: "Ruhusa ya Super Admin au School Admin inahitajika." }, 403);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Taarifa si sahihi." }, 400); }
  const action = String(body.action || "list");

  if (action === "list") {
    let schoolsQuery = admin.from("schools").select("id, school_name");
    let adminsQuery = admin.from("school_admin_profiles").select("id, school_id, user_id, username, created_at");
    let membersQuery = admin.from("school_members").select("school_id, user_id, is_active, role, created_at").eq("role", "school_admin");
    let staffQuery = admin.from("school_staff_accounts").select("id, school_id, user_id, display_name, email, phone, role, is_active, created_at");
    if (!isSuperAdmin) {
      const schoolIds = Array.from(allowedSchoolIds);
      schoolsQuery = schoolsQuery.in("id", schoolIds);
      adminsQuery = adminsQuery.in("school_id", schoolIds);
      membersQuery = membersQuery.in("school_id", schoolIds);
      staffQuery = staffQuery.in("school_id", schoolIds);
    }
    const [schoolsResult, adminsResult, membersResult, staffResult] = await Promise.all([
      schoolsQuery, adminsQuery, membersQuery, staffQuery,
    ]);
    const failure = schoolsResult.error || adminsResult.error || membersResult.error || staffResult.error;
    if (failure) return json({ error: failure.message }, 500);
    const schoolNames = new Map((schoolsResult.data || []).map((s: any) => [s.id, s.school_name]));
    const rows: any[] = [];
    const adminAccounts = new Map<string, any>();
    for (const item of adminsResult.data || []) adminAccounts.set(item.user_id, { ...item });
    // Older School Admin accounts may exist only in school_members.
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
    // Only platform Super Admins may view system-wide admin accounts.
    if (isSuperAdmin) {
      const { data: systemAdmins, error: systemAdminsError } = await admin.from("system_admins").select("user_id, role, is_active");
      if (systemAdminsError) return json({ error: systemAdminsError.message }, 500);
      for (const item of systemAdmins || []) {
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
    }
    rows.sort((a, b) => String(a.school_name).localeCompare(String(b.school_name)) || String(a.name).localeCompare(String(b.name)));
    return json({ success: true, accounts: rows, scope: isSuperAdmin ? "all_schools" : "own_school" });
  }


  if (action === "set_active" || action === "delete_account") {
    const userId = String(body.user_id || ""), accountType = String(body.account_type || "");
    if (!userId || !["school_admin", "school_staff", "system_admin"].includes(accountType)) return json({ error: "Akaunti iliyochaguliwa si sahihi." }, 400);
    if (userId === callerId) return json({ error: "Huwezi kusimamisha au kufuta akaunti unayotumia sasa." }, 400);
    if (!isSuperAdmin && accountType === "system_admin") return json({ error: "School Admin hawezi kusimamia akaunti za Super Admin." }, 403);
    let targetSchoolIds: string[] = [], exists = false;
    if (accountType === "school_admin") {
      const [{ data: profile, error: pe }, { data: memberships, error: me }] = await Promise.all([
        admin.from("school_admin_profiles").select("school_id").eq("user_id", userId).maybeSingle(),
        admin.from("school_members").select("school_id").eq("user_id", userId).eq("role", "school_admin"),
      ]);
      if (pe || me) return json({ error: pe?.message || me?.message }, 500);
      targetSchoolIds = [...new Set([profile?.school_id, ...(memberships || []).map((m: any) => m.school_id)].filter(Boolean))] as string[];
      exists = targetSchoolIds.length > 0;
    } else if (accountType === "school_staff") {
      const { data, error } = await admin.from("school_staff_accounts").select("school_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500);
      targetSchoolIds = data?.school_id ? [data.school_id] : []; exists = targetSchoolIds.length > 0;
    } else {
      const { data, error } = await admin.from("system_admins").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500); exists = !!data;
    }
    if (!exists) return json({ error: "Akaunti haikupatikana au haipo tena." }, 404);
    if (!isSuperAdmin && !targetSchoolIds.some(id => allowedSchoolIds.has(id))) return json({ error: "Huna ruhusa ya kusimamia akaunti ya shule nyingine." }, 403);
    if (action === "set_active") {
      const active = body.is_active === true;
      if (accountType === "school_admin") {
        const { error } = await admin.from("school_members").update({ is_active: active }).eq("user_id", userId).eq("role", "school_admin");
        if (error) return json({ error: error.message }, 500);
      } else if (accountType === "school_staff") {
        const { error } = await admin.from("school_staff_accounts").update({ is_active: active }).eq("user_id", userId);
        if (error) return json({ error: error.message }, 500);
      } else {
        const { error } = await admin.from("system_admins").update({ is_active: active }).eq("user_id", userId);
        if (error) return json({ error: error.message }, 500);
      }
      const { error: authError } = await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
      if (authError) return json({ error: authError.message }, 400);
      return json({ success: true, is_active: active, message: active ? "Akaunti imewashwa tena." : "Akaunti imesimamishwa." });
    }
    if (accountType === "school_admin") {
      const { error: profileError } = await admin.from("school_admin_profiles").delete().eq("user_id", userId);
      if (profileError) return json({ error: profileError.message }, 500);
      const { error: memberError } = await admin.from("school_members").delete().eq("user_id", userId);
      if (memberError) return json({ error: memberError.message }, 500);
    } else if (accountType === "school_staff") {
      const { error } = await admin.from("school_staff_accounts").delete().eq("user_id", userId);
      if (error) return json({ error: error.message }, 500);
    } else {
      const { error } = await admin.from("system_admins").delete().eq("user_id", userId);
      if (error) return json({ error: error.message }, 500);
    }
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) return json({ error: deleteError.message }, 400);
    return json({ success: true, message: "Akaunti na login yake vimefutwa kabisa." });
  }

  if (action === "reset_password") {
    const userId = String(body.user_id || "");
    const accountType = String(body.account_type || "");
    if (!userId || !["school_admin", "school_staff", "system_admin"].includes(accountType)) {
      return json({ error: "Akaunti iliyochaguliwa si sahihi." }, 400);
    }
    if (!isSuperAdmin && accountType === "system_admin") {
      return json({ error: "School Admin hawezi kusimamia akaunti za Super Admin." }, 403);
    }

    let targetSchoolIds: string[] = [];
    let exists = false;
    if (accountType === "school_admin") {
      const [{ data: profile, error: profileError }, { data: memberships, error: membershipError }] = await Promise.all([
        admin.from("school_admin_profiles").select("school_id").eq("user_id", userId).maybeSingle(),
        admin.from("school_members").select("school_id").eq("user_id", userId).eq("role", "school_admin").eq("is_active", true),
      ]);
      if (profileError || membershipError) return json({ error: profileError?.message || membershipError?.message }, 500);
      targetSchoolIds = [...new Set([profile?.school_id, ...(memberships || []).map((m: any) => m.school_id)].filter(Boolean))] as string[];
      exists = targetSchoolIds.length > 0;
    } else if (accountType === "school_staff") {
      const { data, error } = await admin.from("school_staff_accounts").select("school_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500);
      targetSchoolIds = data?.school_id ? [data.school_id] : [];
      exists = targetSchoolIds.length > 0;
    } else {
      const { data, error } = await admin.from("system_admins").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) return json({ error: error.message }, 500);
      exists = !!data;
    }
    if (!exists) return json({ error: "Akaunti haikupatikana au haipo tena." }, 404);
    if (!isSuperAdmin && !targetSchoolIds.some(id => allowedSchoolIds.has(id))) {
      return json({ error: "Huna ruhusa ya kusimamia akaunti ya shule nyingine." }, 403);
    }

    const password = temporaryPassword();
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
    if (updateError) return json({ error: updateError.message }, 400);
    return json({ success: true, temporary_password: password, message: "Password mpya ya muda imetengenezwa. Ionyeshe kwa mwenye akaunti mara moja." });
  }

  return json({ error: "Kitendo hakitambuliki." }, 400);
});
