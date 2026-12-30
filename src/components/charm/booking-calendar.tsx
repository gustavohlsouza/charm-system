import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { appointmentCommission, appointmentServiceNames, dateLabel, localDay, minutes, money, parseDay, statusLabels } from "@/features/charm/logic";
import type { Appointment, Professional } from "@/features/charm/types";
import "./booking-calendar.css";

type View = "day" | "week" | "month";
type Props = {
  day: string;
  onDayChange: (day: string) => void;
  appointments: Appointment[];
  professionalId?: string | null;
  professionals?: Professional[];
  showCommission?: boolean;
};
const SLOT_HEIGHT = 42;
function shift(day: string, amount: number) {
  const date = parseDay(day);
  date.setDate(date.getDate() + amount);
  return localDay(date);
}
function weekStart(day: string) {
  return shift(day, -((parseDay(day).getDay() + 6) % 7));
}
function monthDates(day: string) {
  const date = parseDay(day);
  const first = localDay(new Date(date.getFullYear(), date.getMonth(), 1, 12));
  const start = weekStart(first);
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const offset = (parseDay(first).getDay() + 6) % 7;
  return Array.from({ length: Math.ceil((days + offset) / 7) * 7 }, (_, i) => shift(start, i));
}
function lanesFor(items: Appointment[]) {
  const result = new Map<string, { lane: number; count: number }>();
  let group: Appointment[] = [], end = -1;
  const flush = () => {
    const ends: number[] = [];
    const assigned = group.map((item) => {
      const start = minutes(item.time);
      let lane = ends.findIndex((value) => value <= start);
      if (lane < 0) lane = ends.length;
      ends[lane] = start + item.duration;
      return { item, lane };
    });
    assigned.forEach(({ item, lane }) => result.set(item.id, { lane, count: ends.length }));
    group = []; end = -1;
  };
  [...items].sort((a, b) => minutes(a.time) - minutes(b.time)).forEach((item) => {
    const start = minutes(item.time);
    if (group.length && start >= end) flush();
    group.push(item); end = Math.max(end, start + item.duration);
  });
  if (group.length) flush();
  return result;
}

export function BookingCalendar({ day, onDayChange, appointments, professionalId, professionals, showCommission = false }: Props) {
  const { data, today, openEditor, saveAppointment, confirm } = useCharm();
  const [dragId, setDragId] = useState<string | null>(null);
  const [destination, setDestination] = useState("");
  const [view, setView] = useState<View>("day");
  const [allHours, setAllHours] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const dayItems = appointments.filter((item) => item.date === day).sort((a, b) => a.time.localeCompare(b.time));
  const allProfessionals = professionals ?? [];
  const multiProfessional = allProfessionals.length > 0;
  const firstHour = allHours ? 0 : Math.max(0, Math.min(8, ...dayItems.map((item) => Math.floor(minutes(item.time) / 60))));
  const lastHour = allHours ? 24 : Math.min(24, Math.max(20, ...dayItems.map((item) => Math.ceil((minutes(item.time) + item.duration) / 60))));
  const firstTime = dayItems[0]?.time;
  const positions = new Map<string, { lane: number; count: number }>();
  if (multiProfessional) {
    for (const person of allProfessionals) {
      for (const [id, lane] of lanesFor(dayItems.filter((item) => item.professionalId === person.id))) positions.set(id, lane);
    }
  } else {
    for (const [id, lane] of lanesFor(dayItems)) positions.set(id, lane);
  }
  const week = Array.from({ length: 7 }, (_, i) => shift(weekStart(day), i));
  const month = monthDates(day);
  useEffect(() => {
    if (!scroll.current || view !== "day") return;
    const hour = firstTime ? Math.max(firstHour, Math.floor(minutes(firstTime) / 60) - 1) : 8;
    scroll.current.scrollTop = Math.max(0, (hour - firstHour) * 2 * SLOT_HEIGHT);
  }, [day, view, firstHour, firstTime, allHours]);
  const move = (direction: number) => {
    if (view === "month") {
      const date = parseDay(day);
      date.setDate(1); date.setMonth(date.getMonth() + direction);
      onDayChange(localDay(date));
    } else onDayChange(shift(day, direction * (view === "week" ? 7 : 1)));
  };
  const create = (date: string, time?: string, targetProfessionalId = professionalId) => {
    if (targetProfessionalId) openEditor({ kind: "appointment", date, ...(time ? { time } : {}), professionalId: targetProfessionalId });
  };
  const clientName = (item: Appointment) => data.clients.find((client) => client.id === item.clientId)?.name ?? "Cliente";
  const details = (item: Appointment) => appointmentServiceNames(item, data.services);
  const open = (item: Appointment) => openEditor({ kind: "appointment", id: item.id });
  const drop = async (time: string, id: string, targetProfessionalId?: string) => {
    setDragId(null);
    const item = appointments.find((a) => a.id === id);
    if (!item || !["pendente","confirmado"].includes(item.status)) return;
    const next = { ...item, date: day, time, professionalId: targetProfessionalId || destination || item.professionalId };
    const result = await saveAppointment(next);
    if (result?.kind === "error") toast.error(result.message);
    if (result?.kind === "conflict") confirm({
      title: "Horário ocupado", description: `Já existe um atendimento de ${result.clientName} nesse horário.`,
      action: "Forçar encaixe", onConfirm: () => { void saveAppointment(next, true); },
    });
  };
  return <section className="booking-calendar" aria-label="Calendário de agendamentos">
    <div className="booking-calendar-toolbar">
      <div className="booking-calendar-nav">
        <Button variant="outline" size="sm" onClick={() => onDayChange(today)}>Hoje</Button>
        <Button variant="ghost" size="icon" aria-label="Período anterior" onClick={() => move(-1)}><ChevronLeft /></Button>
        <Button variant="ghost" size="icon" aria-label="Próximo período" onClick={() => move(1)}><ChevronRight /></Button>
        <h2>{view === "month" ? dateLabel(day, { month: "long", year: "numeric" })
          : view === "week" ? `${dateLabel(week[0]!, { day: "numeric", month: "short" })} – ${dateLabel(week[6]!, { day: "numeric", month: "short" })}`
          : dateLabel(day, { weekday: "long", day: "numeric", month: "long" })}</h2>
      </div>
      <div className="booking-calendar-views">
        {(["day", "week", "month"] as View[]).map((mode) => <button key={mode} type="button"
          aria-pressed={view === mode} className={view === mode ? "active" : ""} onClick={() => setView(mode)}>
          {mode === "day" ? "Dia" : mode === "week" ? "Semana" : "Mês"}
        </button>)}
      </div>
      <label className="booking-date-picker"><CalendarDays size={17} /> <span>Ir para data</span>
        <input type="date" aria-label="Ir para data" value={day} onChange={(e) => { if (e.target.value) onDayChange(e.target.value); }} />
      </label>
    </div>
    {view === "day" && <>
      <div className="booking-week-strip">
        {week.map((date) => <button key={date} type="button" className={date === day ? "active" : ""}
          aria-pressed={date === day} onClick={() => onDayChange(date)}>
          <small>{dateLabel(date, { weekday: "short" }).replace(".", "")}</small>
          <strong>{parseDay(date).getDate()}</strong>
          <i className={appointments.some((item) => item.date === date) ? "marked" : ""} />
        </button>)}
      </div>
      <div className="booking-day-caption">
        <span><Clock size={15} /> Horários do dia</span>
        <button type="button" onClick={() => setAllHours(!allHours)}>{allHours ? "Horário compacto" : "Ver 24 horas"}</button>
      </div>
      {!multiProfessional && <label className="booking-date-picker">Ao arrastar, mover para
        <select value={destination} onChange={(e) => setDestination(e.target.value)}>
          <option value="">Mesmo profissional</option>
          {data.professionals.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>}
      <div className="booking-day-scroll" ref={scroll}>
        {multiProfessional && <div className="booking-staff-header" style={{ gridTemplateColumns: `62px repeat(${allProfessionals.length}, 190px)` }}>
          <span>Horário</span>
          {allProfessionals.map((person) => <button key={person.id} type="button" onClick={() => create(day, undefined, person.id)}>
            <strong>{person.name}</strong><small>Novo agendamento</small>
          </button>)}
        </div>}
        <div className={`booking-day-grid ${multiProfessional ? "is-multi-professional" : ""}`}
          style={{ height: (lastHour - firstHour) * 2 * SLOT_HEIGHT,
            ...(multiProfessional ? { minWidth: 62 + allProfessionals.length * 190 } : {}) }}>
          {Array.from({ length: (lastHour - firstHour) * 2 }, (_, index) => {
            const total = firstHour * 60 + index * 30;
            const time = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
            return <div className={`booking-slot-row ${multiProfessional ? "is-multi-professional" : ""}`} key={time}
              style={{ height: SLOT_HEIGHT, ...(multiProfessional ? { gridTemplateColumns: `62px repeat(${allProfessionals.length}, 190px)` } : {}) }}
              onDragOver={(e) => { if (dragId && !multiProfessional) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (dragId && !multiProfessional) void drop(time, dragId); }}>
              <span>{time}</span>
              {multiProfessional ? allProfessionals.map((person) => <button key={person.id} type="button"
                aria-label={`Agendar às ${time} com ${person.name}`}
                onClick={() => create(day, time, person.id)}
                onDragOver={(e) => { if (dragId) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (dragId) void drop(time, dragId, person.id); }}>
                <Plus size={14} /><span>Agendar</span></button>) :
                <button type="button" disabled={!professionalId} aria-label={`Agendar às ${time}`}
                  onClick={() => create(day, time)}><Plus size={14} /> <span>Agendar</span></button>}
            </div>;
          })}
          <div className="booking-events-layer">
            {dayItems.map((item) => {
              const lane = positions.get(item.id) ?? { lane: 0, count: 1 };
              const staffIndex = multiProfessional ? Math.max(0, allProfessionals.findIndex((person) => person.id === item.professionalId)) : 0;
              const laneWidth = 100 / (multiProfessional ? allProfessionals.length : 1);
              const top = (minutes(item.time) - firstHour * 60) / 30 * SLOT_HEIGHT;
              const height = Math.min(item.duration / 30 * SLOT_HEIGHT, (lastHour - firstHour) * 2 * SLOT_HEIGHT - top);
              return <button key={item.id} type="button" className={`booking-event event-${item.status} ${item.visitStage && !["concluido", "cancelado", "faltou"].includes(item.status) ? "event-arrived" : ""}`}
                draggable={["pendente","confirmado"].includes(item.status)}
                onDragStart={(e) => { setDragId(item.id); e.dataTransfer.setData("text/plain",item.id); }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => { if (dragId) e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (dragId) void drop(item.time,dragId,multiProfessional ? item.professionalId : undefined); }}
                style={{ top, height: Math.max(30, height - 2),
                  left: `${staffIndex * laneWidth + lane.lane / lane.count * laneWidth}%`,
                  width: `${laneWidth / lane.count}%` }}
                onClick={() => open(item)} title={`${item.time} · ${clientName(item)} · ${details(item)}`}>
                <strong>{item.time} · {clientName(item)}</strong>
                {item.duration >= 30 && <span>{multiProfessional ? `${data.professionals.find((person) => person.id === item.professionalId)?.name ?? "Equipe"} · ` : ""}{details(item)} · {item.visitStage && !["concluido", "cancelado", "faltou"].includes(item.status) ? "Cliente presente" : statusLabels[item.status]}</span>}
                {showCommission && item.duration >= 60 && <small>{item.status === "concluido" ? "Comissão" : "Prevista"} · {money(appointmentCommission(item, data))}</small>}
              </button>;
            })}
          </div>
        </div>
      </div>
      <p className="booking-hint">Toque em um horário livre para agendar ou em um atendimento para abrir.</p>
    </>}
    {view === "week" && <div className="booking-week-grid">
      {week.map((date) => {
        const items = appointments.filter((item) => item.date === date).sort((a, b) => a.time.localeCompare(b.time));
        return <section key={date} className="booking-week-column">
          <button className="booking-week-title" type="button" onClick={() => { onDayChange(date); setView("day"); }}>
            {dateLabel(date, { weekday: "short", day: "numeric" })}
          </button>
          {!items.length && <span className="booking-week-empty">Livre</span>}
          {items.map((item) => <button type="button" key={item.id} className={`booking-week-event event-${item.status} ${item.visitStage && !["concluido", "cancelado", "faltou"].includes(item.status) ? "event-arrived" : ""}`} onClick={() => open(item)}>
            <strong>{item.time} · {clientName(item)}</strong><span>{multiProfessional ? `${data.professionals.find((person) => person.id === item.professionalId)?.name ?? "Equipe"} · ` : ""}{details(item)}</span>
          </button>)}
        </section>;
      })}
    </div>}
    {view === "month" && <div className="booking-month-grid">
      {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((label) => <span className="booking-month-label" key={label}>{label}</span>)}
      {month.map((date) => {
        const items = appointments.filter((item) => item.date === date).sort((a, b) => a.time.localeCompare(b.time));
        return <button type="button" key={date}
          className={`booking-month-day ${date.slice(0, 7) !== day.slice(0, 7) ? "outside" : ""} ${date === today ? "today" : ""}`}
          aria-label={`${dateLabel(date)}, ${items.length} agendamentos`}
          onClick={() => { onDayChange(date); setView("day"); }}>
          <strong>{parseDay(date).getDate()}</strong>
          <span>{items.length ? `${items.length} ${items.length === 1 ? "horário" : "horários"}` : ""}</span>
          <div className="booking-month-preview">
            {items.slice(0, 2).map((item) => <small key={item.id}>{item.time} · {clientName(item)}{multiProfessional ? ` · ${data.professionals.find((person) => person.id === item.professionalId)?.name ?? "Equipe"}` : ""}</small>)}
            {items.length > 2 && <small>+ {items.length - 2}</small>}
          </div>
        </button>;
      })}
    </div>}
  </section>;
}
