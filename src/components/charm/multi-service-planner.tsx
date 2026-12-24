import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { availableAppointmentSlots, minutes, money, professionalScheduleForDate } from "@/features/charm/logic";
import type { Appointment } from "@/features/charm/types";
import { servicePrice } from "@/features/charm/workflows";
import "./operation-studio.css";

export function MultiServicePlanner({ day }: { day: string }) {
  const { data, today, update } = useCharm();
  const [clientId, setClient] = useState("");
  const [services, setServices] = useState(["", ""]);
  const [simultaneous, setSimultaneous] = useState(false);
  const [error, setError] = useState("");
  const [proposal, setProposal] = useState<Appointment[]>([]);
  const slotsFor = (duration: number, appointments: Appointment[]) =>
    availableAppointmentSlots(day, duration, data.professionals, appointments).filter(({ professional, time }) => {
      const schedule = professionalScheduleForDate(professional, day, true);
      if (!schedule) return false;
      const start = minutes(time), end = start + duration;
      return start >= minutes(schedule.start) && end <= minutes(schedule.end) &&
        !(schedule.breakStart && schedule.breakEnd && start < minutes(schedule.breakEnd) && end > minutes(schedule.breakStart));
    });
  const propose = () => {
    if (!clientId || services.some((s) => !data.services.some((item) => item.id === s && item.active))) {
      setError("Selecione cliente e todos os serviços."); setProposal([]); return;
    }
    const planned: Appointment[] = [];
    let earliest = day === today ? new Date().getHours()*60 + new Date().getMinutes() + 1 : 0;
    for (const id of services) {
      const service = data.services.find((s) => s.id === id)!;
      const slots = slotsFor(service.duration, [...data.appointments, ...planned])
        .filter((slot) => minutes(slot.time) >= earliest && (!simultaneous || !planned.length || slot.time === planned[0]!.time))
        .sort((a,b) => a.time.localeCompare(b.time) || a.professional.name.localeCompare(b.professional.name));
      const slot = slots[0];
      if (!slot) { setError("Não há combinação disponível para todos os serviços neste dia."); setProposal([]); return; }
      planned.push({ id: crypto.randomUUID(), clientId, serviceId: id, professionalId: slot.professional.id,
        date: day, time: slot.time, duration: service.duration, price: servicePrice(data,slot.professional.id,id), status: "pendente", notes: "" });
      if (!simultaneous) earliest = minutes(slot.time) + service.duration;
    }
    setError(""); setProposal(planned);
  };
  const book = () => {
    // Recalcula contra a agenda atual antes de registrar a proposta.
    if (!proposal.length) return;
    const valid = proposal.every((a, index) => a.date === day && slotsFor(a.duration,
      [...data.appointments, ...proposal.slice(0,index)]).some((s) => s.professional.id === a.professionalId && s.time === a.time));
    if (!valid) { setError("A agenda mudou. Gere uma nova sugestão."); setProposal([]); return; }
    if (update((current) => ({ ...current, appointments: [...current.appointments, ...proposal] }), "Serviços agendados para a cliente.")) {
      setProposal([]); setServices(["",""]); setError("");
    }
  };
  return <details className="charm-studio planner-studio">
    <summary>Planejar vários serviços para uma cliente</summary>
    <div className="studio-form">
      <label>Cliente<select value={clientId} onChange={(e) => { setClient(e.target.value); setProposal([]); }}><option value="">Selecione</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      {services.map((id,index) => <label key={index}>Serviço {index+1}<select value={id} onChange={(e) => { setServices((s) => s.map((v,i) => i === index ? e.target.value : v)); setProposal([]); }}>
        <option value="">Selecione</option>{data.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>)}
      <label><span><input type="checkbox" checked={simultaneous} onChange={(e) => { setSimultaneous(e.target.checked); setProposal([]); }} /> Mesmo horário</span></label>
      {services.length < 5 && <Button variant="outline" onClick={() => { setServices([...services,""]); setProposal([]); }}>Adicionar serviço</Button>}
      {services.length > 2 && <Button variant="outline" onClick={() => { setServices(services.slice(0,-1)); setProposal([]); }}>Remover último</Button>}
      <Button onClick={propose}>Sugerir horários</Button>
    </div>
    {error && <p role="alert" className="studio-error">{error}</p>}
    {proposal.length > 0 && <><div className="studio-list">{proposal.map((a) => <div key={a.id}><span>{data.services.find((s) => s.id === a.serviceId)?.name}<small>{data.professionals.find((p) => p.id === a.professionalId)?.name} · {a.time}</small></span><b>{money(a.price)}</b></div>)}</div><Button onClick={book}>Confirmar todos os agendamentos</Button></>}
  </details>;
}
