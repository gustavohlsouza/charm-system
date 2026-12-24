import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { availableAppointmentSlots, appointmentReminderHref, dateLabel, minutes, professionalScheduleForDate } from "@/features/charm/logic";
import "./operations-board.css";

export function AgendaSuggestions({ day }: { day: string }) {
  const { data, today, openEditor, changeStatus } = useCharm();
  const appointments = data.appointments.filter((a) => a.date === day && !["cancelado", "faltou"].includes(a.status));
  const pending = appointments.filter((a) => a.status === "pendente").sort((a,b) => a.time.localeCompare(b.time));
  const suggestions = useMemo(() => (data.waitingList ?? []).filter((w) => w.preferredDate === day && day >= today)
    .flatMap((w) => {
      const service = data.services.find((s) => s.id === w.serviceId && s.active);
      const client = data.clients.find((c) => c.id === w.clientId);
      if (!service || !client) return [];
      const slots = availableAppointmentSlots(day, service.duration, data.professionals, data.appointments)
        .filter(({ professional, time }) => {
          const schedule = professionalScheduleForDate(professional, day, true);
          if (!schedule) return false;
          const start = minutes(time), end = start + service.duration;
          const now = new Date();
          return start >= minutes(schedule.start) && end <= minutes(schedule.end) &&
            !(schedule.breakStart && schedule.breakEnd && start < minutes(schedule.breakEnd) && end > minutes(schedule.breakStart)) &&
            (day !== today || start > now.getHours()*60 + now.getMinutes());
        });
      return slots.slice(0, 2).map((slot) => ({ waiting: w, service, client, ...slot }));
    }).slice(0, 8), [data, day, today]);
  return <div className="operations-grid operations-panels agenda-suggestions">
    <article><h3>Confirmações de {dateLabel(day)}</h3>
      {pending.map((a) => { const client = data.clients.find((c) => c.id === a.clientId);
        const href = client && appointmentReminderHref(client.phone, client.name, data.salon.name, a.date, a.time);
        return <div className="operations-row" key={a.id}><span>{client?.name ?? "Cliente"}<small>{a.time} · Aguardando confirmação</small></span>
        {href && <a href={href} target="_blank" rel="noreferrer">WhatsApp</a>}
        <Button size="sm" variant="outline" onClick={() => changeStatus(a.id, "confirmado")}>Confirmar</Button></div>; })}
      {!pending.length && <p>Nenhum agendamento aguardando confirmação neste dia.</p>}
    </article>
    <article><h3>Encaixes da lista de espera</h3>
      {suggestions.map(({ waiting, service, client, professional, time }) => <div className="operations-row" key={`${waiting.id}:${professional.id}:${time}`}>
        <span>{client.name}<small>{service.name} · {professional.name} · {time}</small></span>
        <Button size="sm" variant="outline" onClick={() => openEditor({ kind: "appointment", clientId: client.id,
          serviceId: service.id, professionalId: professional.id, date: day, time })}>Agendar</Button>
      </div>)}
      {!suggestions.length && <p>Nenhum encaixe disponível para a lista de espera neste dia.</p>}
    </article>
  </div>;
}
