import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import type { CharmData } from "@/features/charm/types";
import { appointmentNotices, visibleAppointments, type ActivityNotice } from "@/features/charm/activity-notifications";
import { workspaceNotices } from "@/features/charm/workspace-activity";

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
  const { currentMembership } = useAuth();
  const { data, syncStatus, openEditor } = useCharm();
  const [notices, setNotices] = useState(() => readFeed(scope));
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const [desktop, setDesktop] = useState(() => typeof Notification !== "undefined" && Notification.permission === "granted");
  const previous = useRef<CharmData | null>(null);
  const seen = useRef(new Set(notices.map((item) => item.id)));
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    try { localStorage.setItem(scope, JSON.stringify(notices)); } catch { /* Storage may be unavailable. */ }
  }, [scope, notices]);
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
    ].filter((item) => !seen.current.has(item.id));
    if (!fresh.length) return;
    fresh.forEach((item) => seen.current.add(item.id));
    setNotices((items) => [...fresh.reverse(), ...items].slice(0, 100));
    if (desktop && typeof Notification !== "undefined" && Notification.permission === "granted") {
      fresh.forEach((item) => {
        try { new Notification(item.title, { body: item.detail, tag: item.id }); } catch { /* Browser may require a service worker. */ }
      });
    }
  }, [data, syncStatus, currentMembership, desktop, tick]);
  const unread = notices.filter((item) => !item.read).length;
  const enableDesktop = async () => {
    if (typeof Notification === "undefined") return;
    const permission = await Notification.requestPermission();
    setDesktop(permission === "granted");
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
          <Button variant="outline" size="sm" onClick={() => void enableDesktop()} disabled={desktop || typeof Notification === "undefined"}>
            {desktop ? "Avisos do navegador ativos" : "Ativar avisos do navegador"}
          </Button>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => setNotices((items) => items.map((item) => ({ ...item, read: true })))}>
            <CheckCheck size={16} /> Marcar lidas
          </Button>
        </div>
        {!notices.length && <p className="text-sm text-muted-foreground">Nenhum aviso por enquanto.</p>}
        {notices.map((item) => <button key={item.id} className={`rounded-lg border p-3 text-left ${item.read ? "" : "bg-muted"}`} onClick={() => {
          setNotices((items) => items.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
          if (item.appointmentId && data.appointments.some((entry) => entry.id === item.appointmentId)) {
            setOpen(false);
            openEditor({ kind: "appointment", id: item.appointmentId });
          }
        }}>
          <strong className="block text-sm">{item.title}</strong>
          <span className="block text-sm text-muted-foreground">{item.detail}</span>
          <small>{new Date(item.createdAt).toLocaleString("pt-BR")}</small>
        </button>)}
      </DialogContent>
    </Dialog>
  </>;
}
