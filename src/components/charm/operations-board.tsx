import { Link } from "@tanstack/react-router";
import { useCharm } from "@/features/charm/store";
import { clientFollowupHref, money, weekRange, professionalAvailableMinutes } from "@/features/charm/logic";
import { managementMetrics, outstanding, shiftDate } from "@/features/charm/management";
import "./operations-board.css";

export function OperationsBoard() {
  const { data, today } = useCharm();
  const week = weekRange(today);
  const previous = weekRange(shiftDate(today, -7));
  const income = (start: string, end: string) => data.transactions
    .filter((t) => t.type === "entrada" && t.date >= start && t.date <= end).reduce((s, t) => s + t.amount, 0);
  const currentIncome = income(week.start, today);
  const previousEnd = shiftDate(today, -7);
  const previousIncome = income(previous.start, previousEnd);
  const completed = data.appointments.filter((a) => a.status === "concluido" && a.date >= week.start && a.date <= today);
  const uniqueClients = new Set(completed.map((a) => a.clientId)).size;
  const metrics = managementMetrics(data, today);
  const due = (data.management?.plans ?? []).filter((p) => p.status === "aberto" && p.dueDate <= shiftDate(today, 7));
  const pending = data.appointments.reduce((s, a) => s + outstanding(a, data), 0);
  const forecast = data.appointments.filter((a) => ["pendente","confirmado"].includes(a.status) && a.date >= today && a.date <= shiftDate(today, 7));
  const lowStock = data.products.filter((p) => p.quantity <= p.minimum);
  const cost = completed.reduce((sum, a) => sum + (a.serviceUsage ?? []).reduce((s, line) =>
    s + line.quantity * (data.products.find((p) => p.id === line.productId)?.cost ?? 0), 0), 0);
  return <div className="operations-board">
    <div className="operations-grid">
      {[["Recebido na semana", money(currentIncome), previousIncome ? `${((currentIncome - previousIncome) / previousIncome * 100).toFixed(1)}% vs. mesmos dias anteriores` : "Sem base na semana anterior"],
        ["Ticket por cliente", money(uniqueClients ? completed.reduce((s,a) => s + a.price, 0) / uniqueClients : 0), `${uniqueClients} clientes atendidos`],
        ["A receber", money(pending), "Saldo das comandas concluídas"],
        ["Custo estimado de materiais", money(cost), "Consumo registrado na semana, ao custo atual"]].map(([label, value, note]) =>
          <article key={label}><small>{label}</small><strong>{value}</strong><span>{note}</span></article>)}
    </div>
    <div className="operations-grid operations-panels">
      <article><h3>Equipe nesta semana</h3>{data.professionals.filter((p) => p.active).map((p) => {
        const visits = completed.filter((a) => a.professionalId === p.id);
        const days = Array.from({length: 7}, (_, i) => shiftDate(week.start, i)).filter((d) => d <= today);
        const capacity = days.reduce((s,d) => s + professionalAvailableMinutes(p,d), 0);
        const booked = data.appointments.filter((a) => a.professionalId === p.id && days.includes(a.date) && !["cancelado","faltou"].includes(a.status)).reduce((s,a) => s+a.duration,0);
        return <div className="operations-row" key={p.id}><span>{p.name}<small>{visits.length} atendimentos · {new Set(visits.map((a) => a.clientId)).size} clientes · {capacity && p.availability ? `${Math.round(booked/capacity*100)}% da capacidade` : "capacidade não definida"}</small></span><b>{money(visits.reduce((s,a) => s+a.price,0))}</b></div>;
      })}<Link to="/comissoes">Conferir comissões semanais →</Link></article>
      <article><h3>Fidelização</h3>{metrics.overdueClients.slice(0, 6).map(({ client, last }) => {
        const days = Math.round((new Date(today+"T12:00:00").getTime()-new Date(last+"T12:00:00").getTime())/86400000);
        const href = clientFollowupHref(client.phone, client.name, data.salon.name, days);
        return <div className="operations-row" key={client.id}><span>{client.name}<small>Última visita há {days} dias</small></span>{href && <a href={href} target="_blank" rel="noreferrer">Contato</a>}</div>;
      })}{!metrics.overdueClients.length && <p>Nenhum cliente recorrente sem retorno há 45 dias.</p>}<Link to="/clientes">Ver clientes →</Link></article>
      <article><h3>Estoque em atenção</h3>{lowStock.slice(0, 6).map((p) => <div className="operations-row" key={p.id}><span>{p.name}</span><b>{p.quantity} / mínimo {p.minimum}</b></div>)}
        {!lowStock.length && <p>Todos os produtos acima do mínimo.</p>}<Link to="/estoque">Abrir estoque →</Link></article>
      <article><h3>Contas próximas</h3>{due.map((p) => <div className="operations-row" key={p.id}><span>{p.description}<small>{p.dueDate < today ? "Vencida" : "A vencer"} · {p.type === "pagar" ? "Pagar" : "Receber"}</small></span><b>{money(p.amount)}</b></div>)}
        {!due.length && <p>Sem contas vencidas ou previstas nos próximos 7 dias.</p>}<Link to="/financeiro">Abrir financeiro →</Link></article>
      <article><h3>Materiais por serviço</h3>{data.services.filter((s) => s.active && s.productUsage?.length).map((s) => {
        const cost = (s.productUsage ?? []).reduce((total, line) => total + line.quantity * (data.products.find((p) => p.id === line.productId)?.cost ?? 0), 0);
        return <div className="operations-row" key={s.id}><span>{s.name}</span><b>{money(cost)}</b></div>;
      })}{!data.services.some((s) => s.active && s.productUsage?.length) && <p>Configure o consumo de produtos nos serviços para acompanhar os custos.</p>}<Link to="/servicos">Consultar serviços →</Link></article>
      <article><h3>Previsão da agenda</h3><div className="operations-row"><span>Próximos 7 dias<small>{forecast.length} agendamentos pendentes ou confirmados</small></span><b>{money(forecast.reduce((s,a) => s+a.price,0))}</b></div>
        <p>Estimativa baseada nos valores das comandas agendadas.</p><Link to="/agenda">Consultar agenda →</Link></article>
    </div>
  </div>;
}
