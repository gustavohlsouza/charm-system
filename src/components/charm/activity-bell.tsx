import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Volume2, CalendarPlus2, CircleCheck, PencilLine, CalendarX2, Clock3, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import type { CharmData } from "@/features/charm/types";
import { appointmentNotices, visibleAppointments, type ActivityNotice } from "@/features/charm/activity-notifications";
import { workspaceNotices } from "@/features/charm/workspace-activity";
import { bonusNotices, operationalNotices } from "@/features/charm/operational-notices";
import { playCharmSound, setSoundPreferences } from "@/native/charm-sound";
import { disableWebPush, enableWebPush, webPushSetupStatus, webPushStatusMessage, type WebPushStatus } from "@/native/web-push";

type SoundPreferences = { sound: boolean; volume: number; vibration: boolean };
const defaultSoundPreferences: SoundPreferences = { sound: true, volume: 85, vibration: false };

function readFeed(key: string): ActivityNotice[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]") as ActivityNotice[]; }
  catch { return []; }
}

export function WebActivityBell() {
  const { session, currentMembership } = useAuth();
  if (!session || !currentMembership) return null;
  const scope = `charm-web-feed:${currentMembership.salon_id}:${session.user.id}:${currentMembership.role}`;
  return <ActivityBell key={scope} scope={scope} />;
}

function ActivityBell({ scope }: { scope: string }) {
  const { currentMembership, session } = useAuth();
  const { data, today, syncStatus, openEditor } = useCharm();
  const [notices, setNotices] = useState(() => readFeed(scope));
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const [desktop, setDesktop] = useState(() => typeof Notification !== "undefined" && Notification.permission === "granted");
  const [pushStatus, setPushStatus] = useState<WebPushStatus>(() => webPushSetupStatus() ?? "permission-required");
  const [pushMessage, setPushMessage] = useState("");
  const [sound, setSound] = useState<SoundPreferences>(() => {
    try { return { ...defaultSoundPreferences, ...JSON.parse(localStorage.getItem(`${scope}:sound`) ?? "{}") as Partial<SoundPreferences> }; }
    catch { return defaultSoundPreferences; }
  });
  const previous = useRef<CharmData | null>(null);
  const seen = useRef(new Set(notices.map((item) => item.id)));
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!session) return;
    let mounted = true;
    void enableWebPush(session.access_token, false).then((status) => {
      if (mounted) {
        setPushStatus(status);
        if (status !== "permission-required") setPushMessage(webPushStatusMessage(status));
      }
    });
    return () => { mounted = false; };
  }, [session?.access_token]);
  useEffect(() => {
    try { localStorage.setItem(scope, JSON.stringify(notices)); } catch { /* Storage may be unavailable. */ }
  }, [scope, notices]);
  useEffect(() => {
    setSoundPreferences(sound);
    try { localStorage.setItem(`${scope}:sound`, JSON.stringify(sound)); } catch { /* Storage may be unavailable. */ }
  }, [scope, sound]);
  useEffect(() => {
    if (syncStatus !== "synced" || !currentMembership) return;
    const before = previous.current;
    previous.current = data;
    if (!before) return;
    const appointments = currentMembership.permissions["agenda"]
      ? visibleAppointments(data, currentMembership.role, currentMembership.professional_id) : [];
    const oldAppointments = visibleAppointments(before, currentMembership.role, currentMembership.professional_id);
    const fresh = [
      ...appointmentNotices(new Map(oldAppointments.map((item) => [item.id, item])), appointments, data),
      ...workspaceNotices(before, data, currentMembership.role, currentMembership.permissions),
      ...operationalNotices(data, today, currentMembership.role, currentMembership.permissions),
      ...bonusNotices(before, data),
    ].filter((item) => !seen.current.has(item.id));
    if (!fresh.length) return;
    fresh.forEach((item) => seen.current.add(item.id));
    setNotices((items) => [...fresh.reverse(), ...items].slice(0, 100));
    if (sound.sound) void playCharmSound(true, sound.volume);
    fresh.slice(0, 3).forEach((item) => {
      const Glyph = item.kind === "created" ? CalendarPlus2 : item.kind === "completed" ? CircleCheck : item.kind === "changed" ? PencilLine : item.kind === "cancelled" ? CalendarX2 : item.kind === "reminder" ? Clock3 : Sparkles;
      toast(item.title, { description: item.detail, icon: <Glyph size={18} />, duration: 5200 });
    });
    if (desktop && typeof Notification !== "undefined" && Notification.permission === "granted") {
      fresh.forEach((item) => {
        try { new Notification(item.title, { body: item.detail, tag: item.id }); } catch { /* Browser may require a service worker. */ }
      });
    }
  }, [data, today, syncStatus, currentMembership, desktop, sound, tick]);
  const unread = notices.filter((item) => !item.read).length;
  const enableDesktop = async () => {
    if (typeof Notification === "undefined") return;
    const permission = await Notification.requestPermission();
    setDesktop(permission === "granted");
  };
  const toggleWebPush = async () => {
    if (!session) return;
    if (pushStatus === "registered") {
      try {
        await disableWebPush(session.access_token);
        setPushStatus("permission-required");
        setPushMessage("Notificações push desativadas neste dispositivo.");
      } catch {
        setPushStatus("error");
        setPushMessage(webPushStatusMessage("error"));
      }
      return;
    }
    const next = await enableWebPush(session.access_token, true);
    setPushStatus(next);
    setPushMessage(webPushStatusMessage(next));
  };
  return <>
    <Button variant="ghost" size="icon" className="relative" aria-label={`Notificações, ${unread} não lidas`} onClick={() => setOpen(true)}>
      <Bell className="size-5" />
      {unread > 0 && <span className="absolute right-0 top-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Notificações</DialogTitle><DialogDescription>Atividade recente do salão conforme seu acesso.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          {pushStatus !== "unsupported" && <Button variant={pushStatus === "registered" ? "secondary" : "outline"} size="sm"
            disabled={pushStatus === "not-configured" || pushStatus === "install-required"}
            onClick={() => void toggleWebPush()}>
            {pushStatus === "registered" ? "Desativar push neste dispositivo" : "Ativar push com app fechado"}
          </Button>}
          <Button variant="outline" size="sm" onClick={() => void enableDesktop()} disabled={desktop || typeof Notification === "undefined"}>
            {desktop ? "Avisos do navegador ativos" : "Ativar avisos do navegador"}
          </Button>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => setNotices((items) => items.map((item) => ({ ...item, read: true })))}>
            <CheckCheck size={16} /> Marcar lidas
          </Button>
        </div>
        {pushMessage && <p role="status" className="text-xs text-muted-foreground">{pushMessage}</p>}
        <div className="web-notification-sound">
          <label><span><Volume2 size={16} /> Som dos avisos</span><input type="checkbox" checked={sound.sound} onChange={(event) => setSound((value) => ({ ...value, sound: event.target.checked }))} /></label>
          <label className="web-notification-volume">Volume <input type="range" min="0" max="100" value={sound.volume} onChange={(event) => setSound((value) => ({ ...value, volume: Number(event.target.value) }))} /><span>{sound.volume}%</span></label>
          <Button variant="outline" size="sm" onClick={() => void playCharmSound(true, sound.volume)}>Testar som</Button>
        </div>
        {!notices.length && <p className="text-sm text-muted-foreground">Nenhum aviso por enquanto.</p>}
        {notices.map((item) => { const Glyph = item.kind === "created" ? CalendarPlus2 : item.kind === "completed" ? CircleCheck : item.kind === "changed" ? PencilLine : item.kind === "cancelled" ? CalendarX2 : item.kind === "reminder" ? Clock3 : Sparkles; return <button key={item.id} className={`web-notice-row ${item.read ? "" : "unread"}`} onClick={() => {
          setNotices((items) => items.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
          if (item.appointmentId && data.appointments.some((entry) => entry.id === item.appointmentId)) {
            setOpen(false);
            openEditor({ kind: "appointment", id: item.appointmentId });
          }
        }}>
          <span className={`web-notice-icon kind-${item.kind}`}><Glyph size={18} /></span>
          <span className="web-notice-copy"><strong>{item.title}</strong><span>{item.detail}</span><small>{new Date(item.createdAt).toLocaleString("pt-BR")}</small></span>
        </button>; })}
      </DialogContent>
    </Dialog>
  </>;
}
