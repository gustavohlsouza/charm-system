import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { clearLocalReminders, removePushDevice } from "@/native/notification-lifecycle";
import {
  charmAuth,
  charmSession,
  sessionFromAuthLink,
  supabaseConfigured,
  type SalonMembership,
  type SupabaseSession,
} from "./supabase-client";

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: SupabaseSession | null;
  memberships: SalonMembership[];
  currentMembership: SalonMembership | null;
  flow: "invite" | "recovery" | null;
  error: string;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  reloadMemberships: () => Promise<SalonMembership[]>;
  selectSalon: (salonId: string) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const selectedSalonKey = "charm-active-salon-v1";
const membershipCacheKey = (userId: string) => `charm-memberships-v1:${userId}`;
function cacheMemberships(userId: string, list: SalonMembership[]) {
  try { localStorage.setItem(membershipCacheKey(userId), JSON.stringify(list)); } catch { /* Storage unavailable. */ }
}
function cachedMemberships(userId: string): SalonMembership[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(membershipCacheKey(userId)) ?? "[]");
    return Array.isArray(value) ? value as SalonMembership[] : [];
  } catch { return []; }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [memberships, setMemberships] = useState<SalonMembership[]>([]);
  const [selectedSalonId, setSelectedSalonId] = useState("");
  const [flow, setFlow] = useState<"invite" | "recovery" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const offlineRestored = useRef(false);

  const commitSession = useCallback((next: SupabaseSession | null) => {
    setSession(next);
    charmSession.write(next);
    if (!next) {
      setMemberships([]);
      setSelectedSalonId("");
      sessionStorage.removeItem(selectedSalonKey);
    }
  }, []);

  const reloadMemberships = useCallback(async () => {
    if (!session) return [];
    const result = await charmAuth.rpc<SalonMembership[]>(
      "my_salon_memberships",
      {},
      session.access_token,
    );
    const list = Array.isArray(result) ? result : [];
    cacheMemberships(session.user.id, list);
    setMemberships(list);
    const remembered = selectedSalonId || sessionStorage.getItem(selectedSalonKey) || "";
    const nextId = list.some((item) => item.salon_id === remembered)
      ? remembered
      : (list[0]?.salon_id ?? "");
    setSelectedSalonId(nextId);
    if (nextId) sessionStorage.setItem(selectedSalonKey, nextId);
    return list;
  }, [session, selectedSalonId]);

  useEffect(() => {
    let mounted = true;
    const initialize = async () => {
      if (!supabaseConfigured) {
        setLoading(false);
        return;
      }
      try {
        const authLink = sessionFromAuthLink();
        let next = authLink?.session ?? charmSession.read();
        if (authLink) {
          const user = await charmAuth.getUser(next!.access_token);
          next = { ...next!, user };
          setFlow(authLink.flow);
        }
        if (next && next.expires_at <= Math.floor(Date.now() / 1000) + 60)
          next = await charmAuth.refresh(next.refresh_token);
        if (next) {
          const user = await charmAuth.getUser(next.access_token);
          next = { ...next, user };
          if (!mounted) return;
          commitSession(next);
          const list = await charmAuth.rpc<SalonMembership[]>(
            "my_salon_memberships",
            {},
            next.access_token,
          );
          if (!mounted) return;
          const result = Array.isArray(list) ? list : [];
          setMemberships(result);
          cacheMemberships(next.user.id, result);
          const remembered = sessionStorage.getItem(selectedSalonKey) ?? "";
          const selected = result.some((item) => item.salon_id === remembered)
            ? remembered
            : (result[0]?.salon_id ?? "");
          setSelectedSalonId(selected);
          if (selected) sessionStorage.setItem(selectedSalonKey, selected);
        }
      } catch (error) {
        const saved = charmSession.read();
        if (mounted && saved && (error instanceof TypeError || !navigator.onLine)) {
          offlineRestored.current = true;
          const list = cachedMemberships(saved.user.id);
          setSession(saved);
          setMemberships(list);
          const selected = list[0]?.salon_id ?? "";
          setSelectedSalonId(selected);
          if (selected) sessionStorage.setItem(selectedSalonKey, selected);
        } else if (mounted) commitSession(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void initialize();
    return () => {
      mounted = false;
    };
  }, [commitSession]);

  useEffect(() => {
    if (!session) return;
    const delay = Math.max(10_000, session.expires_at * 1000 - Date.now() - 60_000);
    const timer = window.setTimeout(() => {
      void charmAuth
        .refresh(session.refresh_token)
        .then(commitSession)
        .catch((error: unknown) => {
          if (!(error instanceof TypeError) && navigator.onLine) commitSession(null);
        });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [session, commitSession]);

  useEffect(() => {
    if (!session) return;
    let refreshing = false;
    const reconnect = async () => {
      if (!navigator.onLine || refreshing ||
        (!offlineRestored.current && session.expires_at * 1000 > Date.now() + 60_000)) return;
      refreshing = true;
      try {
        const next = session.expires_at * 1000 <= Date.now() + 60_000
          ? await charmAuth.refresh(session.refresh_token) : session;
        const list = await charmAuth.rpc<SalonMembership[]>("my_salon_memberships", {}, next.access_token);
        cacheMemberships(next.user.id, list);
        offlineRestored.current = false;
        commitSession(next);
        setMemberships(list);
        const remembered = sessionStorage.getItem(selectedSalonKey);
        setSelectedSalonId(list.some((item) => item.salon_id === remembered) ? remembered! : (list[0]?.salon_id ?? ""));
      } catch { /* Retry when the app reconnects or resumes. */ }
      finally { refreshing = false; }
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("focus", reconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("focus", reconnect);
    };
  }, [session, commitSession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setError("");
      const next = await charmAuth.signIn(email, password);
      commitSession(next);
      const list = await charmAuth.rpc<SalonMembership[]>(
        "my_salon_memberships",
        {},
        next.access_token,
      );
      setMemberships(Array.isArray(list) ? list : []);
    cacheMemberships(next.user.id, Array.isArray(list) ? list : []);
      setFlow(null);
    },
    [commitSession],
  );
  const signOut = useCallback(async () => {
    const active = session;
    commitSession(null);
    setFlow(null);
    if (active) {
      await Promise.allSettled([
        clearLocalReminders(active.user.id),
        removePushDevice(active.access_token),
      ]);
      await charmAuth.signOut(active.access_token).catch(() => undefined);
    }
  }, [commitSession, session]);
  const resetPassword = useCallback(async (email: string) => {
    setError("");
    await charmAuth.resetPassword(email);
  }, []);
  const updatePassword = useCallback(
    async (password: string) => {
      if (!session) throw new Error("Abra o link recebido no e-mail para continuar.");
      const user = await charmAuth.updatePassword(session.access_token, password);
      commitSession({ ...session, user });
      setFlow(null);
    },
    [commitSession, session],
  );
  const selectSalon = useCallback(
    (salonId: string) => {
      if (!memberships.some((item) => item.salon_id === salonId)) return;
      setSelectedSalonId(salonId);
      sessionStorage.setItem(selectedSalonKey, salonId);
    },
    [memberships],
  );
  const clearError = useCallback(() => setError(""), []);
  const currentMembership =
    memberships.find((item) => item.salon_id === selectedSalonId) ?? memberships[0] ?? null;
  const value = useMemo<AuthContextValue>(
    () => ({
      configured: supabaseConfigured,
      loading,
      session,
      memberships,
      currentMembership,
      flow,
      error,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      reloadMemberships,
      selectSalon,
      clearError,
    }),
    [
      loading,
      session,
      memberships,
      currentMembership,
      flow,
      error,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      reloadMemberships,
      selectSalon,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
