import { createClient } from "npm:@supabase/supabase-js@2";
import { GoogleAuth } from "npm:google-auth-library@9";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const defaults: Record<string, Record<string, boolean>> = {
  manager: { agenda: true, clients: true, team: true, services: true, inventory: true, finance: true, commissions: true },
  supervisor: { agenda: true, clients: true, team: true, services: true, inventory: true, finance: true, commissions: true },
  receptionist: { agenda: true, clients: true, charge: true },
  professional: { agenda: true, services: true },
};
const titles = new Set([
  "Novo agendamento", "Comanda atualizada", "Comanda finalizada", "Pagamento concluído", "Agendamento cancelado",
  "Agendamento alterado", "Agendamento removido", "Cliente adicionado", "Cliente removido", "Cliente atualizado",
  "Profissional adicionado", "Profissional removido", "Profissional atualizado",
  "Serviço adicionado", "Serviço removido", "Serviço atualizado",
  "Fornecedor adicionado", "Fornecedor removido", "Fornecedor atualizado",
  "Compra adicionada", "Compra removida", "Compra atualizada",
  "Caixa adicionado", "Caixa removido", "Caixa atualizado",
  "Produto adicionado", "Produto removido", "Produto atualizado",
  "Movimentação de estoque adicionada", "Movimentação de estoque removida", "Movimentação de estoque atualizada",
  "Lançamento financeiro adicionado", "Lançamento financeiro removido", "Lançamento financeiro atualizado",
  "Repasse de comissão adicionado", "Repasse de comissão removido", "Repasse de comissão atualizado",
  "Bônus profissional adicionado", "Bônus profissional removido", "Bônus profissional atualizado",
  "Lista de espera adicionada", "Lista de espera removida", "Lista de espera atualizada",
]);
type Event = { id: string; title: string; body?: string; permission: string; professionalId?: string; appointmentId?: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Método inválido." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !publicKey || !adminKey || !authorization) return reply({ error: "Sessão necessária." }, 401);
  try {
    const actor = createClient(url, publicKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: user } = await actor.auth.getUser();
    if (!user.user) return reply({ error: "Sessão necessária." }, 401);
    const { salonId, events } = await req.json();
    if (typeof salonId !== "string" || !Array.isArray(events)) return reply({ error: "Dados inválidos." }, 400);
    const { data: memberships } = await actor.rpc("my_salon_memberships");
    if (!memberships?.some((m: { salon_id: string }) => m.salon_id === salonId))
      return reply({ error: "Salão indisponível." }, 403);
    const valid = events.filter((e: Event) => e && typeof e.id === "string" &&
      typeof e.title === "string" && titles.has(e.title) &&
      (e.body === undefined || typeof e.body === "string") &&
      ["agenda", "clients", "team", "services", "inventory", "finance", "commissions"].includes(e.permission))
      .slice(0, 40).map((e: Event) => ({ ...e, body: e.body?.slice(0, 240) })) as Event[];
    if (!valid.length) return reply({ sent: 0 });
    const serviceAccount = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    // Push is optional: without Firebase credentials the save still succeeds and no notice is sent.
    if (!serviceAccount) return reply({ sent: 0, failed: 0, configured: false });
    const credentials = JSON.parse(serviceAccount);
    const google = new GoogleAuth({ credentials, scopes: ["https://www.googleapis.com/auth/firebase.messaging"] });
    const accessToken = await google.getAccessToken();
    if (!accessToken || !credentials.project_id) return reply({ error: "Envio Firebase indisponível." }, 503);
    const admin = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: members, error } = await admin.from("salon_members")
      .select("user_id,role,permissions,professional_id").eq("salon_id", salonId).eq("status", "active");
    if (error) throw error;
    let sent = 0, failed = 0;
    for (const member of members ?? []) {
      const permissions = { ...defaults[member.role], ...member.permissions };
      const relevant = valid.filter((event) => {
        if (member.role === "professional")
          return Boolean(member.professional_id && event.professionalId === member.professional_id &&
            ((event.permission === "agenda" && permissions.agenda) || event.permission === "commissions"));
        return Boolean(permissions[event.permission] ?? (event.permission === "commissions" && permissions.finance));
      });
      if (!relevant.length) continue;
      const { data: recipient } = await admin.auth.admin.getUserById(member.user_id);
      const tokens = Object.entries(recipient.user?.user_metadata ?? {})
        .filter(([key, value]) => key.startsWith("charm_push_") && typeof value === "string" && value.length > 0)
        .map(([, value]) => value as string);
      for (const token of new Set(tokens)) {
        for (const event of relevant) {
          try {
            const response = await fetch(`https://fcm.googleapis.com/v1/projects/${credentials.project_id}/messages:send`, {
              method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
              body: JSON.stringify({ message: {
                token, notification: { title: event.title, body: event.body || "Abra o Charm para consultar os detalhes." },
                data: { eventId: event.id, appointmentId: typeof event.appointmentId === "string" ? event.appointmentId : "" },
                android: { notification: { channel_id: "charm-activity-v2", sound: "charm_notice" } },
              } }),
            });
            if (response.ok) sent++; else failed++;
          } catch { failed++; }
        }
      }
    }
    return reply({ sent, failed });
  } catch {
    return reply({ error: "Não foi possível enviar os avisos." }, 500);
  }
});
