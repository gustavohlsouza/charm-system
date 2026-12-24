import { useCharm } from "@/features/charm/store";
import { appointmentReminderHref, appointmentServiceNames, dateLabel, money } from "@/features/charm/logic";
import { outstanding } from "@/features/charm/management";
import { clientVisits } from "@/features/charm/commerce";
import type { Appointment, Client } from "@/features/charm/types";
import "./operation-studio.css";

export function ClientCommandSummary({ client, appointments }: { client: Client; appointments: Appointment[] }) {
  const { data } = useCharm();
  const current = appointments[0];
  const past = data.appointments.filter((a) => a.clientId === client.id && a.status === "concluido" &&
    (!current || a.date < current.date)).sort((a,b) => (b.date+b.time).localeCompare(a.date+a.time));
  const debt = data.appointments.filter((a) => a.clientId === client.id).reduce((s,a) => s+outstanding(a,data),0);
  const reminder = current && appointmentReminderHref(client.phone, client.name, data.salon.name, current.date, current.time);
  const digits = client.phone.replace(/\D/g, "");
  const reschedule = digits.length >= 10 && current
    ? `https://wa.me/55${digits.replace(/^55/, "")}?text=${encodeURIComponent(`Olá, ${client.name}! Precisamos ajustar seu horário de ${dateLabel(current.date)} às ${current.time} no ${data.salon.name}. Qual horário funciona melhor para você?`)}` : "";
  return <details className="client-command-summary">
    <summary>Ficha e histórico da cliente <span>{clientVisits(data,client.id)} visitas</span></summary>
    <div>
      <p><strong>Saldo pendente</strong> {money(debt)}</p>
      {client.preferences && <p><strong>Preferências</strong> {client.preferences}</p>}
      {client.allergies && <p><strong>Sensibilidades relatadas</strong> {client.allergies}</p>}
      {client.notes && <p><strong>Observações</strong> {client.notes}</p>}
      {client.colorFormula && <p><strong>Histórico técnico</strong> {client.colorFormula}</p>}
      {client.photoConsent && client.photoUrl && <a href={client.photoUrl} target="_blank" rel="noreferrer">Abrir foto autorizada</a>}
      {reminder && <a href={reminder} target="_blank" rel="noreferrer">Preparar confirmação no WhatsApp</a>}
      {reschedule && <a href={reschedule} target="_blank" rel="noreferrer">Preparar reagendamento no WhatsApp</a>}
      {past.slice(0,5).map((a) => <p key={a.id}><strong>{dateLabel(a.date)}</strong> {appointmentServiceNames(a,data.services)} · {money(a.price)}</p>)}
      {!past.length && <p>Nenhum atendimento anterior disponível.</p>}
    </div>
  </details>;
}
