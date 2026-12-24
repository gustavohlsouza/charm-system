import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { appointmentReminderHref, appointmentServiceNames, normalized } from "@/features/charm/logic";
import "./operation-studio.css";

export function FrontDesk() {
  const { data, today, openEditor } = useCharm();
  const [query, setQuery] = useState("");
  const visits = data.appointments.filter((a) => a.date === today && !["cancelado","faltou"].includes(a.status))
    .filter((a) => normalized(data.clients.find((c) => c.id === a.clientId)?.name ?? "").includes(normalized(query)))
    .sort((a,b) => a.time.localeCompare(b.time));
  return <section className="charm-studio front-desk">
    <header><h2>Balcão de atendimento</h2><p>Encontre a cliente, abra a comanda e prepare a confirmação.</p></header>
    <div className="studio-form">
      <label>Buscar cliente de hoje<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome da cliente" /></label>
      <Button onClick={() => openEditor({ kind: "appointment", date: today })}>Novo agendamento</Button>
    </div>
    <div className="studio-list">{visits.map((a) => {
      const client = data.clients.find((c) => c.id === a.clientId);
      const href = client && appointmentReminderHref(client.phone, client.name, data.salon.name, a.date, a.time);
      return <div key={a.id}><span>{a.time} · {client?.name ?? "Cliente"}<small>{appointmentServiceNames(a,data.services)} · {data.professionals.find((p) => p.id === a.professionalId)?.name}</small></span>
        {href && a.status === "pendente" && <a href={href} target="_blank" rel="noreferrer">WhatsApp</a>}
        <Button size="sm" variant="outline" onClick={() => openEditor({ kind: "appointment", id: a.id })}>Comanda</Button></div>;
    })}{!visits.length && <p>Nenhum atendimento encontrado para hoje.</p>}</div>
    <Link to="/agenda">Abrir calendário completo</Link>
  </section>;
}
