import { createClient } from "@supabase/supabase-js";

// The channel is a change signal. Workspace data is still loaded through the existing RPC.
export function watchWorkspace(salonId: string, token: string, onChange: () => void) {
  const url = import.meta.env["VITE_SUPABASE_URL"];
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_ANON_KEY"];
  if (!url || !key || typeof WebSocket === "undefined") return () => {};
  const client = createClient(url, key, { accessToken: async () => token });
  const channel = client.channel(`workspace-${salonId}`)
    .on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "salon_workspace", filter: `salon_id=eq.${salonId}`,
    }, onChange)
    .subscribe();
  return () => { void client.removeChannel(channel); };
}
