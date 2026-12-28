import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bell, CheckCheck, Smartphone, Volume2, CalendarPlus2, CircleCheck, PencilLine, CalendarX2, Clock3, Sparkles } from "lucide-react";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Capacitor } from "@capacitor/core";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { workspaceNotices } from "@/features/charm/workspace-activity";
import { bonusNotices, operationalNotices } from "@/features/charm/operational-notices";
import type { Appointment, CharmData } from "@/features/charm/types";
import { enableAndroidPush, listenAndroidPush } from "./push";
import { registerPushDevice, removePushDevice } from "./notification-lifecycle";
import { playCharmSound, setSoundPreferences } from "./charm-sound";
import { appointmentNotices, visibleAppointments, type ActivityNotice } from "./activity-notifications";

interface Preferences {
  sound: boolean;
  volume: number;
  vibration: boolean;
  deviceAlerts: boolean;
}
const defaults: Preferences = { sound: true, volume: 85, vibration: false, deviceAlerts: false };

function readLocal<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch { return fallback; }
}
function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be unavailable. */ }
}

async function ensureChannel() {
  if (Capacitor.getPlatform() !== "android") return;
  await LocalNotifications.createChannel({
    id: "charm-activity-v2", name: "Agenda e comandas",
    description: "Novos atendimentos, alterações e comandas finalizadas", importance: 4,
    sound: "charm_notice", vibration: true, lights: true, lightColor: "#635bdb",
  });
}

function notificationId(value: string) {
  let hash = 0;
  for (const character of value) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return (hash & 0x7fffffff) || 1;
}

export function AndroidNotificationCenter() {
  const { session, currentMembership } = useAuth();
  if (!Capacitor.isNativePlatform() || !session || !currentMembership) return null;
  const scope = `charm-activity-v1:${currentMembership.salon_id}:${session.user.id}:${currentMembership.role}:${currentMembership.professional_id ?? "all"}`;
  return <NotificationCenter key={scope} scope={scope} />;
}

function NotificationCenter({ scope }: { scope: string }) {
  const { session, currentMembership } = useAuth();
  const { data, today, syncStatus, can, openEditor } = useCharm();
  const [notices, setNotices] = useState(() => readLocal<ActivityNotice[]>(scope, []));
  const [preferences, setPreferences] = useState(() => {
    const saved = readLocal<Partial<Preferences>>(`${scope}:preferences`, {});
    return { ...defaults, ...saved, volume: saved.volume === 65 ? 85 : (saved.volume ?? defaults.volume) };
  });
  const [open, setOpen] = useState(false);
  const [permissionMessage, setPermissionMessage] = useState("");
  const [pushStatus, setPushStatus] = useState<"pending" | "registered" | "error">("pending");
  const [tick, setTick] = useState(0);
  const baseline = useRef<Map<string, Appointment> | null>(null);
  const baselineData = useRef<CharmData | null>(null);
  const seen = useRef(new Set(notices.map((notice) => notice.id)));
  const noticeRef = useRef(notices);
  const preferenceRef = useRef(preferences);
  const openEditorRef = useRef(openEditor);
  const scheduledIds = useRef<number[]>(readLocal(`${scope}:scheduled`, []));
  const scheduleQueue = useRef<Promise<void>>(Promise.resolve());
  noticeRef.current = notices;
  preferenceRef.current = preferences;
  openEditorRef.current = openEditor;

  useEffect(() => { writeLocal(scope, notices); }, [scope, notices]);
  useEffect(() => {
    writeLocal(`${scope}:preferences`, preferences);
    setSoundPreferences(preferences);
    return () => setSoundPreferences(defaults);
  }, [scope, preferences]);
  useEffect(() => {
    if (preferences.deviceAlerts && syncStatus !== "synced") return;
    let stopped = false;
    const reconcile = async () => {
      const old = scheduledIds.current;
      if (old.length) await LocalNotifications.cancel({ notifications: old.map((id) => ({ id })) });
      scheduledIds.current = [];
      writeLocal(`${scope}:scheduled`, []);
      if (stopped || !preferences.deviceAlerts || syncStatus !== "synced" || !currentMembership) return;
      const permission = await LocalNotifications.checkPermissions();
      if (stopped || permission.display !== "granted") return;
      const appointments = visibleAppointments(data, currentMembership.role, currentMembership.professional_id);
      const reminders = appointments.flatMap((item) => {
        const start = new Date(`${item.date}T${item.time}`).getTime();
        const at = start - 15 * 60_000;
        if (!["pendente", "confirmado"].includes(item.status) || !Number.isFinite(at) || at <= Date.now()) return [];
        const id = 1_000_000_000 + notificationId(`${scope}:reminder:${item.id}:${item.date}:${item.time}`) % 1_000_000_000;
        return [{
          id, channelId: "charm-activity-v2", title: "Atendimento em breve", body: "Seu próximo atendimento começa em 15 minutos.",
          schedule: { at: new Date(at), allowWhileIdle: true }, isExactNotification: false,
          smallIcon: "ic_stat_charm", extra: { appointmentId: item.id },
        }];
      });
      if (!reminders.length || stopped) return;
      await ensureChannel();
      await LocalNotifications.schedule({ notifications: reminders });
      scheduledIds.current = reminders.map((item) => item.id);
      writeLocal(`${scope}:scheduled`, scheduledIds.current);
    };
    scheduleQueue.current = scheduleQueue.current.then(reconcile).catch(() => undefined);
    return () => { stopped = true; };
  }, [scope, data, syncStatus, currentMembership, preferences.deviceAlerts]);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let disposed = false;
    let remove = () => {};
    void listenAndroidPush({
      registered: (token) => {
        if (!session) return;
        void registerPushDevice(session.access_token, token).then(() => {
          if (!disposed) setPushStatus("registered");
        }).catch(() => { if (!disposed) setPushStatus("error"); });
      },
      failed: () => { if (!disposed) setPushStatus("error"); },
      received: (notification) => {
        if (disposed) return;
        const id = `push:${notification.id}`;
        if (seen.current.has(id)) return;
        seen.current.add(id);
        const appointmentId = typeof notification.data?.appointmentId === "string" ? notification.data.appointmentId : "";
        setNotices((items) => [{
          id, appointmentId, kind: "workspace" as const, title: notification.title ?? "Aviso do Charm",
          detail: notification.body ?? "", createdAt: new Date().toISOString(), read: false,
        }, ...items].slice(0, 100));
        toast(notification.title ?? "Novo aviso do Charm", { description: notification.body ?? "", icon: <Sparkles size={18} />, duration: 5200 });
        if (preferenceRef.current.sound) void playCharmSound(true, preferenceRef.current.volume);
      },
      opened: (action) => {
        if (disposed) return;
        const id = action.notification.data?.appointmentId;
        if (typeof id === "string") {
          openEditorRef.current({ kind: "appointment", id });
        } else setOpen(true);
      },
    }).then((cleanup) => {
      if (disposed) { cleanup(); return; }
      remove = cleanup;
      if (preferences.deviceAlerts) return enableAndroidPush(false);
      return undefined;
    }).catch(() => { if (!disposed) setPushStatus("error"); });
    return () => { disposed = true; remove(); };
  }, [session?.access_token, preferences.deviceAlerts]);
  useEffect(() => {
    const listener = LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
      const id = action.notification.extra?.appointmentId;
      if (typeof id === "string" && noticeRef.current.some((notice) => notice.appointmentId === id)) {
        openEditorRef.current({ kind: "appointment", id });
      } else setOpen(true);
    });
    return () => { void listener.then((handle) => handle.remove()); };
  }, []);
  useEffect(() => {
    if (syncStatus !== "synced" || !currentMembership) return;
    const appointments = can("agenda") ? visibleAppointments(data, currentMembership.role, currentMembership.professional_id) : [];
    const previous = baseline.current ?? new Map(appointments.map((item) => [item.id, item]));
    const previousData = baselineData.current;
    const changes = previousData
      ? workspaceNotices(previousData, data, currentMembership.role, currentMembership.permissions)
      : [];
    baselineData.current = data;
    const fresh = [...appointmentNotices(previous, appointments, data), ...changes,
      ...operationalNotices(data, today, currentMembership.role, currentMembership.permissions),
      ...(previousData ? bonusNotices(previousData, data) : [])]
      .filter((notice) => !seen.current.has(notice.id));
    baseline.current = new Map(appointments.map((item) => [item.id, item]));
    if (!fresh.length) return;
    for (const notice of fresh) seen.current.add(notice.id);
    setNotices((current) => [...fresh.reverse(), ...current].slice(0, 100));
    fresh.slice(0, 3).forEach((notice) => {
      const Glyph = notice.kind === "created" ? CalendarPlus2 : notice.kind === "completed" ? CircleCheck : notice.kind === "changed" ? PencilLine : notice.kind === "cancelled" ? CalendarX2 : notice.kind === "reminder" ? Clock3 : Sparkles;
      toast(notice.title, { description: notice.detail, icon: <Glyph size={18} />, duration: 5200 });
    });
    if (preferenceRef.current.sound) void playCharmSound(true, preferenceRef.current.volume);
    if (preferenceRef.current.vibration) navigator.vibrate?.(35);
    if (preferenceRef.current.deviceAlerts && pushStatus !== "registered") {
      void LocalNotifications.checkPermissions().then(async (permission) => {
        if (permission.display !== "granted") return;
        await ensureChannel();
        return LocalNotifications.schedule({
          notifications: fresh.filter((notice) => notice.kind !== "reminder").map((notice) => ({
            id: notificationId(notice.id) % 999_999_999 + 1,
            channelId: "charm-activity-v2",
            title: notice.title,
            body: notice.detail,
            smallIcon: "ic_stat_charm", extra: { appointmentId: notice.appointmentId },
          })),
        });
      }).catch(() => undefined);
    }
  }, [data, syncStatus, currentMembership, tick, pushStatus]);

  const testSound = async () => {
    const played = await playCharmSound(true, preferences.volume);
    setPermissionMessage(played ? "Som de teste reproduzido. Confira o volume de mídia do celular." : "Não foi possível reproduzir. Aumente o volume e tente novamente.");
  };
  const testNotification = async () => {
    try {
      const permission = await LocalNotifications.requestPermissions();
      if (permission.display !== "granted") {
        setPermissionMessage("Permita notificações nas configurações do Android.");
        return;
      }
      await ensureChannel();
      await LocalNotifications.schedule({ notifications: [{
        id: 999999998, channelId: "charm-activity-v2", title: "Teste do Charm",
        body: "As notificações locais estão funcionando.",
        schedule: { at: new Date(Date.now() + 1500) }, smallIcon: "ic_stat_charm",
      }] });
      setPermissionMessage("Teste agendado. Confira a barra de notificações do Android.");
    } catch { setPermissionMessage("Não foi possível enviar o teste de notificação."); }
  };
  const enablePush = async () => {
    try {
      const result = await enableAndroidPush(true);
      if (result === "denied") setPermissionMessage("Permita notificações nas configurações do Android.");
      else if (result === "registering") {
        setPreferences((current) => ({ ...current, deviceAlerts: true }));
        setPermissionMessage("Registrando o dispositivo para receber avisos.");
      }
    } catch { setPushStatus("error"); }
  };
  const toggleDeviceAlerts = async () => {
    if (preferences.deviceAlerts) {
      setPreferences((current) => ({ ...current, deviceAlerts: false }));
      if (session) void removePushDevice(session.access_token).catch(() => undefined);
      setPermissionMessage("");
      return;
    }
    try {
      const permission = await LocalNotifications.requestPermissions();
      if (permission.display !== "granted") {
        setPermissionMessage("Permita notificações nas configurações do Android para ativar os alertas.");
        return;
      }
      await ensureChannel();
      setPreferences((current) => ({ ...current, deviceAlerts: true }));
      setPermissionMessage("Lembretes locais ativados. O recebimento remoto será registrado neste dispositivo.");
    } catch { setPermissionMessage("Não foi possível ativar os alertas neste dispositivo."); }
  };
  const unread = notices.filter((notice) => !notice.read).length;
  return (
    <>
      <Button variant="ghost" size="icon" className="charm-bell" aria-label={`Notificações, ${unread} não lidas`} onClick={() => setOpen(true)}>
        <Bell className="size-5" />
        {unread > 0 && <span className="charm-bell-count">{unread > 99 ? "99+" : unread}</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="charm-notifications">
          <DialogHeader>
            <DialogTitle>Notificações</DialogTitle>
            <DialogDescription>Acompanhe os avisos da sua agenda.</DialogDescription>
          </DialogHeader>
          <div className="charm-notification-settings">
            <label><span><Volume2 size={17} /> Sons</span><input type="checkbox" checked={preferences.sound} onChange={(event) => setPreferences({ ...preferences, sound: event.target.checked })} /></label>
            <label className="charm-volume">Volume <input type="range" min="0" max="100" value={preferences.volume} onChange={(event) => setPreferences({ ...preferences, volume: Number(event.target.value) })} /><span>{preferences.volume}%</span></label>
            <label><span><Smartphone size={17} /> Vibração</span><input type="checkbox" checked={preferences.vibration} onChange={(event) => setPreferences({ ...preferences, vibration: event.target.checked })} /></label>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void testSound()}>Testar som</Button>
              <Button variant="outline" onClick={() => void testNotification()}>Testar notificação</Button>
            </div>
            <Button variant="outline" onClick={() => void enablePush()}>Registrar notificações push</Button>
            {pushStatus === "registered" && preferences.deviceAlerts && <p className="text-xs text-muted-foreground">Dispositivo registrado para avisos remotos.</p>}
            {pushStatus === "error" && <p role="status" className="text-xs text-muted-foreground">Não foi possível registrar o dispositivo no Firebase.</p>}
            <Button variant="outline" onClick={() => void toggleDeviceAlerts()}>{preferences.deviceAlerts ? "Desativar alertas no celular" : "Ativar alertas no celular"}</Button>
            {permissionMessage && <p role="status" className="text-xs text-muted-foreground">{permissionMessage}</p>}
      <p className="text-xs text-muted-foreground">Lembretes sincronizados são programados para 15 minutos antes. Avisos remotos exigem conexão e o serviço de envio configurado.</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <strong>Atividade recente</strong>
            <Button variant="ghost" size="sm" disabled={!unread} onClick={() => setNotices((items) => items.map((item) => ({ ...item, read: true })))}>
              <CheckCheck size={16} /> Marcar lidas
            </Button>
          </div>
          <div className="charm-notification-list">
            {!notices.length && <p className="text-sm text-muted-foreground">Nenhum aviso por enquanto. Novos agendamentos aparecerão aqui.</p>}
            {notices.map((notice) => (
              <button key={notice.id} className={notice.read ? "" : "unread"} onClick={() => {
                setNotices((items) => items.map((item) => item.id === notice.id ? { ...item, read: true } : item));
                setOpen(false);
                if (data.appointments.some((item) => item.id === notice.appointmentId)) openEditor({ kind: "appointment", id: notice.appointmentId });
              }}>
                <span className={`charm-notice-icon kind-${notice.kind}`} aria-hidden="true">{notice.kind === "created" ? <CalendarPlus2 /> : notice.kind === "completed" ? <CircleCheck /> : notice.kind === "changed" ? <PencilLine /> : notice.kind === "cancelled" ? <CalendarX2 /> : notice.kind === "reminder" ? <Clock3 /> : <Sparkles />}</span>
                <span className="charm-notice-copy"><strong>{notice.title}</strong><span>{notice.detail}</span>
                <small>{new Date(notice.createdAt).toLocaleString("pt-BR")}</small>
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
