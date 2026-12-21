import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { PageHeading } from "./shared";
import { appointmentCommission, appointmentCommissionBreakdown, money } from "@/features/charm/logic";
import "./professional-agenda.css";
import { BookingCalendar } from "./booking-calendar";

export function ProfessionalAgenda({ initialDate }: { initialDate?: string | undefined }) {
  const { data, today, openEditor } = useCharm();
  const { currentMembership } = useAuth();
  const professionalId = currentMembership?.professional_id;
  const [selectedDay, setDay] = useState<string | null>(initialDate ?? null);
  const day = selectedDay ?? today;
  useEffect(() => { if (initialDate) setDay(initialDate); }, [initialDate]);
  useEffect(() => {
    const onSaved = (event: Event) => {
      const date = (event as CustomEvent<string>).detail;
      if (typeof date === "string") setDay(date);
    };
    window.addEventListener("charm:appointment-saved", onSaved);
    return () => window.removeEventListener("charm:appointment-saved", onSaved);
  }, []);
  const appointments = data.appointments.filter((item) =>
    Boolean(professionalId && item.professionalId === professionalId && item.status !== "cancelado")
  );
  return <>
    <PageHeading title="Minha agenda" subtitle="Acompanhe seus atendimentos e horários."
      action={<Button disabled={!professionalId} onClick={() =>
        professionalId && openEditor({ kind: "appointment", date: day, professionalId })}>
        <Plus /> Novo agendamento
      </Button>} />
    {!professionalId && <p className="booking-hint">Peça à gerência para vincular seu cadastro profissional.</p>}
    <BookingCalendar day={day} onDayChange={setDay} appointments={appointments}
      professionalId={professionalId ?? null} showCommission />
    <section className="pro-agenda-list" aria-label="Comissões do dia">
      {appointments.filter((item) => item.date === day).sort((a, b) => a.time.localeCompare(b.time)).map((item) =>
        <details className="pro-agenda-commission" key={item.id}>
          <summary>{item.time} · {data.clients.find((client) => client.id === item.clientId)?.name ?? "Cliente"} · {money(appointmentCommission(item, data))}</summary>
          {appointmentCommissionBreakdown(item, data).map((line, index) =>
            <div key={`${line.serviceId}:${index}`}>
              <span>{line.serviceName} · {line.rate}%</span><b>{money(line.commission)}</b>
            </div>)}
        </details>)}
    </section>
  </>;
}
