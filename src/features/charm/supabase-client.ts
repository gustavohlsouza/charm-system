const supabaseUrl = import.meta.env["VITE_SUPABASE_URL"]?.replace(/\/$/, "");
const supabaseKey =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_ANON_KEY"];

export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export interface SupabaseUser {
  id: string;
  email: string;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  token_type: string;
  user: SupabaseUser;
}

export interface SalonMembership {
  salon_id: string;
  salon_name: string;
  role: "manager" | "supervisor" | "receptionist" | "professional";
  permissions: Record<string, boolean>;
  professional_id: string | null;
}

const authStorageKey = "charm-supabase-session-v1";

function configured() {
  if (!supabaseUrl || !supabaseKey) throw new Error("Supabase ainda não foi configurado.");
  return { url: supabaseUrl, key: supabaseKey };
}

function responseMessage(value: unknown) {
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return String(
      record["msg"] ??
        record["message"] ??
        record["error_description"] ??
        record["error"] ??
        "Erro na comunicação com o Supabase.",
    );
  }
  return "Erro na comunicação com o Supabase.";
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const { url, key } = configured();
  const response = await fetch(`${url}${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(responseMessage(body));
  return body as T;
}

export const charmSession = {
  read(): SupabaseSession | null {
    try {
      const raw = localStorage.getItem(authStorageKey);
      return raw ? (JSON.parse(raw) as SupabaseSession) : null;
    } catch {
      return null;
    }
  },
  write(session: SupabaseSession | null) {
    if (session) localStorage.setItem(authStorageKey, JSON.stringify(session));
    else localStorage.removeItem(authStorageKey);
  },
};

function normalizeSession(value: Record<string, unknown>): SupabaseSession {
  const user = value["user"] as SupabaseUser | undefined;
  if (!value["access_token"] || !value["refresh_token"] || !user?.id)
    throw new Error("A sessão retornada pelo Supabase está incompleta.");
  return {
    access_token: String(value["access_token"]),
    refresh_token: String(value["refresh_token"]),
    expires_at: Number(
      value["expires_at"] ?? Math.floor(Date.now() / 1000) + Number(value["expires_in"] ?? 3600),
    ),
    token_type: String(value["token_type"] ?? "bearer"),
    user: { ...user, email: user.email ?? "" },
  };
}

export const charmAuth = {
  async signIn(email: string, password: string) {
    const result = await request<Record<string, unknown>>("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password }),
    });
    return normalizeSession(result);
  },
  async refresh(refreshToken: string) {
    const result = await request<Record<string, unknown>>(
      "/auth/v1/token?grant_type=refresh_token",
      {
        method: "POST",
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
    );
    return normalizeSession(result);
  },
  async getUser(token: string) {
    return request<SupabaseUser>("/auth/v1/user", { method: "GET" }, token);
  },
  async signOut(token: string) {
    await request("/auth/v1/logout", { method: "POST", body: JSON.stringify({}) }, token);
  },
  async resetPassword(email: string) {
    const redirectTo = `${window.location.origin}/login`;
    await request(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    });
  },
  async updatePassword(token: string, password: string) {
    return request<SupabaseUser>(
      "/auth/v1/user",
      {
        method: "PUT",
        body: JSON.stringify({ password }),
      },
      token,
    );
  },
  async rpc<T>(name: string, args: Record<string, unknown>, token: string): Promise<T> {
    return request<T>(
      `/rest/v1/rpc/${name}`,
      { method: "POST", body: JSON.stringify(args) },
      token,
    );
  },
  async inviteMember(token: string, values: Record<string, unknown>) {
    return request<{ invited: boolean; addedExistingUser?: boolean }>(
      "/functions/v1/invite-member",
      {
        method: "POST",
        body: JSON.stringify(values),
      },
      token,
    );
  },
};

export function sessionFromAuthLink(): {
  session: SupabaseSession;
  flow: "invite" | "recovery";
} | null {
  if (typeof window === "undefined" || !window.location.hash) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const type = params.get("type");
  if (!accessToken || !refreshToken || (type !== "invite" && type !== "recovery")) return null;
  const raw = {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: params.get("expires_in") ?? "3600",
  };
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  return {
    session: {
      ...raw,
      expires_at: Math.floor(Date.now() / 1000) + Number(raw.expires_in),
      token_type: "bearer",
      user: { id: "pending", email: "" },
    },
    flow: type,
  };
}
