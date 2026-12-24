import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { appointmentReminderHref, appointmentServiceNames, normalized } from "@/features/charm/logic";
import "./operation-studio.css";

export function FrontDesk() {
  const { data, today, openEditor, update } = useCharm();
  const [query, setQuery] = useState("");
  const [stage,setStage] = useState("all");
  const visits = data.appointments.filter((a) => a.date === today && !["cancelado","faltou"].includes(a.status))
    .filter((a) => normalized(data.clients.find((c) => c.id === a.clientId)?.name ?? "").includes(normalized(query)))
    .sort((a,b) => a.time.localeCompare(b.time));
  const stageOf = (a: typeof visits[number]) => a.status === "concluido" ? "concluido" : a.visitStage ?? "previsto";
  const stages = [["previsto","Previsto"],["aguardando","Aguardando"],["atendimento","Em atendimento"],["pagamento","Cobrança"],["concluido","Finalizado"]];
  const move = (id: string, next: "aguardando"|"atendimento"|"pagamento") => update((d) => ({
    ...d, appointments:d.appointments.map((a) => {
      if (a.id !== id || a.status === "concluido") return a;
      const stamp = new Date().toISOString();
      return { ...a, visitStage:next, visitStageAt:stamp,
        ...(next === "atendimento" && !a.startedAt ? { startedAt:stamp } : {}),
        ...(next === "pagamento" && a.startedAt && !a.endedAt ? { endedAt:stamp } : {}) };
    }),
  }),"Etapa atualizada.");
  return <section className="charm-studio front-desk">
    <header><h2>Balcão de atendimento</h2><p>Encontre a cliente, abra a comanda e prepare a confirmação.</p></header>
    <div className="studio-form">
      <label>Buscar cliente de hoje<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome da cliente" /></label>
      <Button onClick={() => openEditor({ kind: "appointment", date: today })}>Novo agendamento</Button>
    </div>
    <div className="studio-tabs"><button type="button" aria-pressed={stage === "all"} onClick={() => setStage("all")}>Todos</button>
      {stages.map(([id,label]) => <button key={id} type="button" aria-pressed={stage === id} onClick={() => setStage(id!)}>
        {label} · {visits.filter((a) => stageOf(a) === id).length}</button>)}</div>
    <div className="studio-list">{visits.filter((a) => stage === "all" || stageOf(a) === stage).map((a) => {
      const client = data.clients.find((c) => c.id === a.clientId);
      const href = client && appointmentReminderHref(client.phone, client.name, data.salon.name, a.date, a.time);
      return <div key={a.id}><span>{a.time} · {client?.name ?? "Cliente"}<small>{appointmentServiceNames(a,data.services)} · {data.professionals.find((p) => p.id === a.professionalId)?.name}</small>
        <small>{stages.find(([id]) => id === stageOf(a))?.[1]}</small></span>
        {href && a.status === "pendente" && <a href={href} target="_blank" rel="noreferrer">WhatsApp</a>}
        {stageOf(a) === "previsto" && <Button size="sm" onClick={() => move(a.id,"aguardando")}>Chegada</Button>}
        {stageOf(a) === "aguardando" && <Button size="sm" onClick={() => move(a.id,"atendimento")}>Iniciar</Button>}
        {stageOf(a) === "atendimento" && <Button size="sm" onClick={() => move(a.id,"pagamento")}>Enviar ao caixa</Button>}
        <Button size="sm" variant="outline" onClick={() => openEditor({ kind: "appointment", id: a.id })}>Comanda</Button></div>;
    })}{!visits.length && <p>Nenhum atendimento encontrado para hoje.</p>}</div>
    <Link to="/agenda">Abrir calendário completo</Link>
  </section>;
}
