import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { appointmentServiceNames, dateLabel } from "@/features/charm/logic";
import { recurringAppointments, resourceConflict, waitSuggestions } from "@/features/charm/daily-operations";
import "./executive-desk.css";

export function AgendaRoutines({ day }: { day: string }) {
  const { data, today, update, openEditor } = useCharm();
  const [template, setTemplate] = useState("");
  const [first, setFirst] = useState(day);
  const [interval, setInterval] = useState("1");
  const [count, setCount] = useState("4");
  const [selected, setSelected] = useState("");
  const [resources, setResources] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const describe = (id: string) => {
    const a = data.appointments.find((x) => x.id === id);
    return a ? `${a.date} ${a.time} · ${data.clients.find((c) => c.id === a.clientId)?.name ?? "Cliente"} · ${appointmentServiceNames(a,data.services)}` : "";
  };
  const editable = data.appointments.filter((a) => ["pendente","confirmado"].includes(a.status))
    .sort((a,b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const repeat = (e: FormEvent) => {
    e.preventDefault();
    let error = "";
    const saved = update((current) => {
      const source = current.appointments.find((a) => a.id === template);
      if (!source) { error = "Selecione um agendamento de referência."; return current; }
      const result = recurringAppointments(source,first,Number(interval),Number(count),current,crypto.randomUUID(),() => crypto.randomUUID());
      error = result.error;
      return error ? current : { ...current, appointments: [...current.appointments,...result.appointments] };
    }, "Série de agendamentos criada.");
    setMessage(error || (saved ? "Série criada." : "Não foi possível salvar."));
  };
  const assign = () => {
    let error = "";
    const saved = update((current) => {
      const a = current.appointments.find((x) => x.id === selected);
      if (!a || !["pendente","confirmado"].includes(a.status)) { error = "Selecione um horário aberto."; return current; }
      const next = { ...a, resourceIds: resources };
      if (resourceConflict(next,current.appointments)) { error = "Sala ou equipamento já reservado nesse horário."; return current; }
      return { ...current, appointments: current.appointments.map((x) => x.id === selected ? next : x) };
    }, "Recursos atualizados.");
    setMessage(error || (saved ? "Recursos salvos." : "Não foi possível salvar."));
  };
  const suggestions = waitSuggestions(data,day);
  return <section className="executive-desk">
    <header><h2>Ferramentas da agenda</h2><p>Séries, salas e oportunidades para preencher horários.</p></header>
    <form className="executive-section" onSubmit={repeat}><h3>Agendamentos recorrentes</h3>
      <div className="executive-period">
        <label>Agendamento de referência<select required value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="">Selecione</option>{data.appointments.filter((a) => !["cancelado","faltou"].includes(a.status))
            .sort((a,b) => b.date.localeCompare(a.date)).map((a) => <option key={a.id} value={a.id}>{describe(a.id)}</option>)}</select></label>
        <label>Primeira data<input type="date" required min={today} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <label>Intervalo em semanas<input type="number" min="1" max="12" value={interval} onChange={(e) => setInterval(e.target.value)} /></label>
        <label>Quantidade<input type="number" min="1" max="52" value={count} onChange={(e) => setCount(e.target.value)} /></label>
        <Button type="submit">Criar série</Button>
      </div><p>A série copia cliente, serviços, profissional e horário. Conflitos impedem a criação da série.</p>
    </form>
    <section className="executive-section"><h3>Salas e equipamentos</h3>
      <div className="executive-period"><label>Agendamento<select value={selected} onChange={(e) => {
        setSelected(e.target.value); setResources(data.appointments.find((a) => a.id === e.target.value)?.resourceIds ?? []);
      }}><option value="">Selecione</option>{editable.map((a) => <option key={a.id} value={a.id}>{describe(a.id)}</option>)}</select></label></div>
      {selected && <>{(data.salon.resources ?? []).filter((r) => r.active || resources.includes(r.id)).map((r) =>
        <label key={r.id}><input type="checkbox" checked={resources.includes(r.id)} onChange={(e) =>
          setResources((old) => e.target.checked ? [...old,r.id] : old.filter((id) => id !== r.id))} /> {r.name}</label>)}
        <Button onClick={assign}>Salvar recursos</Button></>}
      {!(data.salon.resources ?? []).length && <p>A gerência pode cadastrar recursos em Configurações.</p>}
    </section>
    <section className="executive-section"><h3>Lista de espera · {dateLabel(day)}</h3>
      <p>Horários sugeridos dentro da disponibilidade cadastrada. Abra o agendamento para confirmar.</p>
      <div className="executive-list">{suggestions.map(({entry,service,slots}) => <div key={entry.id}>
        <span><strong>{data.clients.find((c) => c.id === entry.clientId)?.name ?? "Cliente"}</strong><small>{service.name}</small></span>
        <div className="executive-actions">{slots.map((s) => <Button key={s.professionalId+s.time} size="sm" variant="outline"
          onClick={() => openEditor({ kind:"appointment", date:day, time:s.time, professionalId:s.professionalId,
            clientId:entry.clientId, serviceId:entry.serviceId })}>
          {s.time} · {data.professionals.find((p) => p.id === s.professionalId)?.name}</Button>)}
          {!slots.length && <small>Sem horário disponível</small>}</div>
      </div>)}</div>
    </section>
    {message && <p role="status">{message}</p>}
  </section>;
}
