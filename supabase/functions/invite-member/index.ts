import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!url || !anonKey || !serviceRoleKey || !authorization)
    return Response.json(
      { error: "Supabase function is not configured" },
      { status: 500, headers: corsHeaders },
    );

  try {
    const actorClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: actor, error: actorError } = await actorClient.auth.getUser();
    if (actorError || !actor.user)
      return Response.json(
        { error: "Authentication required" },
        { status: 401, headers: corsHeaders },
      );

    const body = await request.json();
    const {
      salonId,
      email,
      displayName = "",
      role,
      permissions = {},
      professionalId = null,
    } = body;
    if (typeof salonId !== "string" || typeof email !== "string" || !email.includes("@"))
      return Response.json(
        { error: "Salon and valid email are required" },
        { status: 400, headers: corsHeaders },
      );

    const { data: invitation, error: inviteRecordError } = await actorClient.rpc(
      "prepare_salon_invitation",
      {
        p_salon_id: salonId,
        p_email: email,
        p_display_name: displayName,
        p_role: role,
        p_permissions: permissions,
        p_professional_id: professionalId,
      },
    );
    if (inviteRecordError)
      return Response.json(
        { error: inviteRecordError.message },
        { status: 403, headers: corsHeaders },
      );
    if (!invitation.needs_invite)
      return Response.json({ invited: false, addedExistingUser: true }, { headers: corsHeaders });

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Let Supabase Auth use the configured Site URL. Do not derive this from Origin,
    // which may be a Lovable preview or another untrusted host.
    const { error: emailError } = await adminClient.auth.admin.inviteUserByEmail(email, {
      data: { salon_invite_id: invitation.invite_id, display_name: displayName },
    });
    if (emailError) {
      await actorClient.rpc("cancel_salon_invitation", { p_invite_id: invitation.invite_id });
      // Supabase Auth throttles how many e-mails it dispatches per minute. The invite
      // row was already rolled back, so the manager can simply try again shortly.
      const limited =
        /rate limit/i.test(emailError.message) ||
        (emailError as { code?: string }).code === "over_email_send_rate_limit";
      return Response.json(
        limited
          ? {
              error:
                "Muitos e-mails foram enviados em sequência. Aguarde cerca de 1 minuto e tente de novo.",
              code: "email_rate_limited",
              retry_after_seconds: 60,
            }
          : { error: emailError.message },
        { status: limited ? 429 : 400, headers: corsHeaders },
      );
    }
    return Response.json({ invited: true }, { headers: corsHeaders });
  } catch {
    return Response.json(
      { error: "Não foi possível processar o convite." },
      { status: 400, headers: corsHeaders },
    );
  }
});
