import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { appointmentServiceNames, minutes, professionalScheduleForDate } from "@/features/charm/logic";
import { confirmationRequest } from "@/features/charm/business-insights";
import type { Appointment } from "@/features/charm/types";
import "./live-attendance.css";

type Stage = NonNullable<Appointment["visitStage"]>;
const stages: [Stage, string][] = [["aguardando","Aguardando"],["atendimento","Em atendimento"],["pagamento","Pagamento"]];
export function LiveAttendance() {
  const { data, today, update, openEditor, can, changeStatus } = useCharm();
  const { currentMembership } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [tablet, setTablet] = useState(false);
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    if (!tablet) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setTablet(false); };
    window.addEventListener("keydown",onKey);
    return () => window.removeEventListener("keydown",onKey);
  }, [tablet]);
  const professional = currentMembership?.role === "professional";
  const appointments = data.appointments.filter((a) => a.date === today &&
    !["concluido","cancelado","faltou"].includes(a.status) &&
    (!professional || a.professionalId === currentMembership?.professional_id))
    .sort((a,b) => a.time.localeCompare(b.time));
  const groups = appointments.map((a) => ({
    client: data.clients.find((c) => c.id === a.clientId),
    items: [a],
  })).filter((g) => g.client);
  const move = (items: Appointment[], stage: Stage | "previsto") => {
    const ids = new Set(items.map((a) => a.id));
    update((current) => ({ ...current, appointments: current.appointments.map((a) => {
      if (!ids.has(a.id) || a.status === "concluido") return a;
      if (stage === "previsto") {
        const { visitStage: _stage, visitStageAt: _at, ...rest } = a;
        return rest;
      }
      const stamp = new Date().toISOString();
      return { ...a, visitStage: stage, visitStageAt: stamp,
        ...(stage === "atendimento" && !a.startedAt ? { startedAt: stamp } : {}),
        ...(stage === "pagamento" && a.startedAt && !a.endedAt ? { endedAt: stamp } : {}) };
    }) }), "Etapa do atendimento atualizada.");
  };
  const stageOf = (items: Appointment[]) => items.find((a) => a.visitStage)?.visitStage ?? "previsto";
  const nowMinutes = now.getHours()*60 + now.getMinutes();
  const late = (items: Appointment[]) => {
    const first = items[0];
    return first && stageOf(items) === "previsto" && nowMinutes - minutes(first.time) >= 15;
  };
  const busy = new Set(appointments.filter((a) => a.visitStage === "atendimento").map((a) => a.professionalId));
  const available = data.professionals.filter((p) => {
    const schedule = professionalScheduleForDate(p,today,true);
    return p.active && schedule && nowMinutes >= minutes(schedule.start) && nowMinutes < minutes(schedule.end) &&
      !(schedule.breakStart && schedule.breakEnd && nowMinutes >= minutes(schedule.breakStart) && nowMinutes < minutes(schedule.breakEnd)) &&
      (!professional || p.id === currentMembership?.professional_id) && !busy.has(p.id) &&
      !appointments.some((a) => a.professionalId === p.id && !a.visitStage &&
        minutes(a.time) <= nowMinutes && minutes(a.time)+a.duration > nowMinutes);
  });
  const delays = appointments.flatMap((a) => {
    if (a.visitStage !== "atendimento" || !a.visitStageAt) return [];
    const start = new Date(a.visitStageAt);
    const finish = start.getHours()*60 + start.getMinutes() + a.duration;
    const next = appointments.find((b) => b.id !== a.id && b.professionalId === a.professionalId &&
      minutes(b.time) > minutes(a.time) && minutes(b.time) < finish && !b.visitStage);
    return next ? [{ current: a, next, delay: finish-minutes(next.time) }] : [];
  });
  const columns: [string,string][] = [["previsto","Próximas chegadas"], ...stages];
  const content = <section className={`live-attendance ${tablet ? "live-tablet" : ""}`}>
    <header><div><h2>{professional ? "Meus atendimentos de hoje" : "Atendimento ao vivo"}</h2>
      <p>Organize a chegada, o atendimento e a cobrança do dia.</p></div>
      <div className="live-header-actions"><span className="live-clock"><i /> {now.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</span>
        <Button variant="outline" size="sm" onClick={() => setTablet(!tablet)}>{tablet ? "Sair do modo tablet" : "Modo tablet"}</Button></div></header>
    <div className="live-columns">{columns.map(([id,label]) => {
      const rows = groups.filter((g) => stageOf(g.items) === id);
      return <article key={id}><h3>{label}<b>{rows.length}</b></h3>
        {rows.map(({ client, items }) => client && <div className="live-visit" key={items[0]!.id}>
          <strong>{client.name}</strong><small>{items.map((a) => a.time).join(", ")}</small>
          {items.map((a) => <p key={a.id}>{appointmentServiceNames(a,data.services)} · {data.professionals.find((p) => p.id === a.professionalId)?.name}</p>)}
          {late(items) && <small className="live-late">Horário passou há mais de 15 min</small>}
          {items[0]?.visitStageAt && id === "atendimento" && <small>Iniciado às {new Date(items[0].visitStageAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small>}
          <div className="live-actions">
            {can("agenda") && id === "previsto" && items[0]?.status === "pendente" &&
              <Button size="sm" variant="outline" onClick={() => changeStatus(items[0]!.id,"confirmado")}>Marcar confirmado</Button>}
            {can("agenda") && id === "previsto" && <Button size="sm" onClick={() => move(items,"aguardando")}>Registrar chegada</Button>}
            {can("agenda") && id === "aguardando" && <Button size="sm" onClick={() => move(items,"atendimento")}>Iniciar</Button>}
            {can("agenda") && id === "atendimento" && <Button size="sm" onClick={() => move(items,"pagamento")}>Enviar ao caixa</Button>}
            {can("agenda") && id !== "previsto" && <Button size="sm" variant="outline" onClick={() => move(items,
              id === "pagamento" ? "atendimento" : id === "atendimento" ? "aguardando" : "previsto")}>Voltar etapa</Button>}
            <Button size="sm" variant="outline" onClick={() => openEditor({ kind: "appointment", id: items[0]!.id })}>Comanda</Button>
            {id === "previsto" && (() => { const a = items[0]!; const href = confirmationRequest(client,data.salon,a);
              return href && <a href={href} target="_blank" rel="noreferrer">Enviar pedido de confirmação</a>; })()}
          </div>
        </div>)}
        {!rows.length && <p className="live-empty">Nenhum atendimento nesta etapa.</p>}
      </article>;
    })}</div>
    {!professional && <p className="live-empty">Os links enviados pelo WhatsApp abrem uma resposta para o salão. Após receber a confirmação, marque o horário como confirmado.</p>}
    {delays.length > 0 && <div className="live-delay-list"><strong>Possível impacto na agenda</strong>
      {delays.map(({ next, delay }) => <p key={next.id}>{next.time} · {data.clients.find((c) => c.id === next.clientId)?.name ?? "Cliente"} · previsão de {delay} min de atraso
        <button type="button" onClick={() => openEditor({ kind: "appointment", id: next.id })}>Revisar horário</button></p>)}</div>}
    {!professional && <footer><span>Disponíveis agora</span><strong>{available.map((p) => p.name).join(", ") || "Nenhum profissional"}</strong>
      <Link to="/agenda">Abrir agenda</Link></footer>}
  </section>;
  return tablet && typeof document !== "undefined" ? createPortal(content,document.body) : content;
}
