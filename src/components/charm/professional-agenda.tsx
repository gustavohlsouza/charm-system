import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import {
  appointmentCommission, appointmentServiceNames, dateLabel, localDay, money, parseDay, statusLabels,
} from "@/features/charm/logic";
import "./professional-agenda.css";

function shiftDay(day: string, amount: number) {
  const date = parseDay(day);
  date.setDate(date.getDate() + amount);
  return localDay(date);
}

export function ProfessionalAgenda({ initialDate }: { initialDate?: string }) {
  const { data, today, openEditor } = useCharm();
  const { currentMembership } = useAuth();
  const professionalId = currentMembership?.professional_id;
  const [selectedDay, setDay] = useState<string | null>(initialDate ?? null);
  const day = selectedDay ?? today;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { if (initialDate) setDay(initialDate); }, [initialDate]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const onSaved = (event: Event) => {
      const date = (event as CustomEvent<string>).detail;
      if (typeof date === "string") setDay(date);
    };
    window.addEventListener("charm:appointment-saved", onSaved);
    return () => window.removeEventListener("charm:appointment-saved", onSaved);
  }, []);
  const monday = shiftDay(day, -((parseDay(day).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(monday, index));
  const appointments = data.appointments
    .filter((item) => professionalId && item.professionalId === professionalId && item.date === day && item.status !== "cancelado")
    .sort((a, b) => a.time.localeCompare(b.time));
  const next = appointments.find((item) =>
    ["pendente", "confirmado"].includes(item.status) && new Date(`${item.date}T${item.time}`).getTime() >= now.getTime(),
  )?.id;
  const create = () => openEditor({ kind: "appointment", date: day, professionalId: professionalId ?? undefined });
  return <section className="pro-agenda">
    <header className="pro-agenda-heading">
      <div><h1>Minha agenda</h1><p>Seus atendimentos, dia a dia.</p></div>
      <Button disabled={!professionalId} onClick={create}><Plus size={17} /> Agendar</Button>
    </header>
    <div className="pro-agenda-calendar">
      <div className="pro-agenda-calendar-head">
        <strong>{dateLabel(day, { month: "long", year: "numeric" })}</strong>
        <div>
          <Button variant="ghost" size="icon" aria-label="Semana anterior" onClick={() => setDay(shiftDay(day, -7))}><ChevronLeft size={18} /></Button>
          <Button variant="ghost" size="icon" aria-label="Próxima semana" onClick={() => setDay(shiftDay(day, 7))}><ChevronRight size={18} /></Button>
        </div>
      </div>
      <div className="pro-agenda-days" aria-label="Dias da semana">
        {days.map((date) => {
          const count = data.appointments.filter((item) =>
            item.professionalId === professionalId && item.date === date && item.status !== "cancelado",
          ).length;
          return <button key={date} type="button" aria-pressed={date === day}
            className={date === day ? "selected" : ""} onClick={() => setDay(date)}>
            <small>{dateLabel(date, { weekday: "short" }).replace(".", "")}</small>
            <strong>{parseDay(date).getDate()}</strong>
            <i className={count ? "has-appointments" : ""} />
          </button>;
        })}
      </div>
      <div className="pro-agenda-date-actions">
        <Button variant="outline" size="sm" onClick={() => setDay(today)}>Hoje</Button>
        <label><CalendarDays size={16} /> <span>Escolher data</span>
          <input type="date" aria-label="Escolher data da agenda" value={day}
            onChange={(event) => { if (event.target.value) setDay(event.target.value); }} />
        </label>
      </div>
    </div>
    <div className="pro-agenda-list-heading">
      <div><h2>{day === today ? "Hoje" : dateLabel(day, { weekday: "long", day: "numeric", month: "short" })}</h2>
        <p>{appointments.length} {appointments.length === 1 ? "atendimento" : "atendimentos"}</p></div>
    </div>
    {!professionalId && <p className="pro-agenda-empty">Peça à gerência para vincular seu cadastro profissional.</p>}
    {professionalId && !appointments.length && <div className="pro-agenda-empty">
      <CalendarDays size={24} /><strong>Nenhum atendimento neste dia</strong><span>Escolha outra data ou faça um agendamento.</span>
    </div>}
    <div className="pro-agenda-list">
      {appointments.map((item) => {
        const client = data.clients.find((entry) => entry.id === item.clientId)?.name ?? "Cliente";
        const breakdown = appointmentCommissionBreakdown(item, data);
        const commission = appointmentCommission(item, data);
        return <article key={item.id} className={`pro-agenda-card ${item.id === next ? "is-next" : ""}`}>
          <button type="button" className="pro-agenda-card-main"
            onClick={() => openEditor({ kind: "appointment", id: item.id })}>
            <span className="pro-agenda-time"><Clock size={15} /> {item.time}</span>
            <span className="pro-agenda-card-info">
              <strong>{client}</strong>
              <span>{appointmentServiceNames(item, data.services)}</span>
              <small>{item.duration} min · {statusLabels[item.status]}</small>
            </span>
            <ChevronRight size={18} />
          </button>
          {item.id === next && <span className="pro-agenda-next">Próximo atendimento</span>}
          <details className="pro-agenda-commission">
            <summary>Comissão {item.status === "concluido" ? "gerada" : "prevista"} · {money(commission)}</summary>
            {breakdown.map((line, index) => <div key={`${line.serviceId}:${index}`}>
              <span>{line.serviceName} · {line.rate}%</span><b>{money(line.commission)}</b>
            </div>)}
            {item.status === "concluido" && Math.abs(commission - breakdown.reduce((sum, line) => sum + line.commission, 0)) >= .01 &&
              <p>O total foi salvo no fechamento. As taxas exibidas são as atuais.</p>}
          </details>
        </article>;
      })}
    </div>
  </section>;
}
