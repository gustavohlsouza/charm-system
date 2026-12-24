import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { campaignLink, clientSegments, returnSuggestions } from "@/features/charm/business-insights";
import { dateLabel, money, normalized } from "@/features/charm/logic";
import "./executive-desk.css";

export function ClientRelations() {
  const { data, today, openEditor } = useCharm();
  const [segment,setSegment] = useState<"all"|"birthday"|"recurring"|"inactive"|"return">("inactive");
  const [query,setQuery] = useState("");
  const [message,setMessage] = useState("Olá! Gostaria de agendar seu próximo atendimento no salão?");
  const returns = returnSuggestions(data,today);
  const rows = clientSegments(data,today).filter((r) =>
    (segment === "all" || (segment === "return" ? returns.some((x) => x.client.id === r.client.id) : r[segment])) &&
    normalized(r.client.name).includes(normalized(query)));
  return <section className="executive-desk">
    <header><div><h2>Relacionamento com clientes</h2><p>Encontre oportunidades de retorno e prepare contatos individuais.</p></div></header>
    <div className="executive-period">
      <label>Grupo<select value={segment} onChange={(e) => setSegment(e.target.value as typeof segment)}>
        <option value="all">Todas</option><option value="inactive">Sem visita há 45 dias</option>
        <option value="recurring">Recorrentes</option><option value="birthday">Aniversariantes do mês</option>
        <option value="return">Retorno de serviço próximo</option></select></label>
      <label>Buscar cliente<input value={query} onChange={(e) => setQuery(e.target.value)} /></label>
    </div>
    <label>Mensagem para preparar<textarea className="executive-message" value={message} onChange={(e) => setMessage(e.target.value)} /></label>
    <p>O WhatsApp abre com a mensagem pronta. Confira o texto e envie manualmente. O link aparece para clientes com autorização de campanhas.</p>
    <div className="executive-list">{rows.map(({client,last,visits}) => {
      const spent = data.appointments.filter((a) => a.clientId === client.id && a.status === "concluido" && a.date <= today)
        .reduce((s,a) => s+a.price,0);
      const href = client.marketingConsent ? campaignLink(client.phone,message.replaceAll("{nome}",client.name)) : "";
      return <div key={client.id}><span><strong>{client.name}</strong><small>{visits} dia(s) de visita · {last ? dateLabel(last) : "Sem visita"} · {money(spent)}</small>
        {returns.filter((r) => r.client.id === client.id).slice(0,2).map((r) => <small key={r.service.id}>{r.service.name} · retorno {dateLabel(r.due)}</small>)}</span>
        <div className="executive-actions"><Button size="sm" variant="outline" onClick={() => openEditor({ kind:"appointment",clientId:client.id })}>Agendar</Button>
          {href ? <a href={href} target="_blank" rel="noreferrer">WhatsApp</a> : <small>Sem autorização ou telefone</small>}</div>
      </div>;
    })}{!rows.length && <p>Nenhuma cliente neste grupo.</p>}</div>
  </section>;
}
