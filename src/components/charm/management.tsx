import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Activity, AlertTriangle, BarChart3, CalendarDays, CheckCircle2, ClipboardCheck, DollarSign, Plus, Target, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { money, dateLabel, availableAppointmentSlots, clientFollowupHref, minutes } from "@/features/charm/logic";
import { closingSnapshot, emptyManagement, managementMetrics, outstanding, shiftDate, nextMonth } from "@/features/charm/management";
import type { ManagementData, ManagementPlan } from "@/features/charm/types";
import { PageHeading } from "./shared";
import "./management.css";
import { OperationsBoard } from "./operations-board";
import { OperationStudio } from "./operation-studio";
import { BusinessInsights } from "./business-insights";
import { ApprovalCenter } from "./command-workflows";
import { Operations31 } from "./operations-31";
import { ExecutiveDesk } from "./executive-desk";
import { OperationsDesk } from "./operations-desk";

type Tab = "painel" | "fechamento" | "metas" | "contas" | "operacao" | "indicadores" | "rotinas" | "executivo" | "dia";
const tabs: [Tab,string][] = [["painel","Painel"],["executivo","Executivo"],["operacao","Operação"],["indicadores","Planejamento"],["rotinas","Rotinas"],["dia","Conferências"],["fechamento","Fechamento diário"],["metas","Metas"],["contas","Contas"]];
export function ManagementPage() {
  const { currentMembership, session } = useAuth();
  const navigate = useNavigate();
  const { data, today, update, openEditor, syncStatus } = useCharm();
  const [tab, setTab] = useState<Tab>("painel");
  const [closingDay, setClosingDay] = useState(today);
  const [counted, setCounted] = useState<Record<string,string>>({});
  const management = data.management ?? emptyManagement();
  const metrics = useMemo(() => managementMetrics(data, today), [data, today]);
  const [planType, setPlanType] = useState<ManagementPlan["type"]>("pagar");
  const [planDescription, setPlanDescription] = useState("");
  const [planAmount, setPlanAmount] = useState("");
  const [planDate, setPlanDate] = useState(today);
  const [planCategory, setPlanCategory] = useState<"fixa" | "variavel">("variavel");
  const [repeat, setRepeat] = useState(false);
  const [settlementId, setSettlementId] = useState("");
  const [method, setMethod] = useState("Pix");
  const [fee, setFee] = useState("0");
  const save = (change: (m: ManagementData) => ManagementData, message: string) =>
    update((current) => ({ ...current, management: change(current.management ?? emptyManagement()) }), message);
  const snapshot = closingSnapshot(data, closingDay, session?.user.email ?? "Gerência", "", "");
  const previous = [...management.closings].reverse().find((c) => c.date === closingDay);
  const changed = previous && ["income","expenses","commissions","pending","discounts","completed"].some(
    (key) => Math.abs(Number(previous[key as keyof typeof previous]) - Number(snapshot[key as keyof typeof snapshot])) > .005);
  const due = management.plans.filter((p) => p.status === "aberto").sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const todaySnapshot = closingSnapshot(data, today, "", "", "");
  const weekStart = shiftDate(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  const weekIncome = data.transactions.filter((t) => t.type === "entrada" && t.date >= weekStart && t.date <= today).reduce((s,t) => s+t.amount,0);
  const futurePayable = due.filter((p) => p.type === "pagar").reduce((s,p) => s+p.amount,0);
  const futureReceivable = due.filter((p) => p.type === "receber").reduce((s,p) => s+p.amount,0);
  const goalPercent = management.monthlyGoal > 0 ? metrics.income / management.monthlyGoal * 100 : 0;
  const variation = metrics.previousIncome ? (metrics.income - metrics.previousIncome) / metrics.previousIncome * 100 : null;
  const discounts = metrics.completed.filter((a) => (a.discount ?? 0) > 0);
  const cancelled = data.appointments.filter((a) => a.status === "cancelado" && a.date >= metrics.start && a.date <= today);
  const missed = data.appointments.filter((a) => a.status === "faltou" && a.date >= metrics.start && a.date <= today);
  const lowStock = data.products.filter((p) => p.quantity <= p.minimum);
  const unpaid = metrics.professionals.reduce((s,p) => s+p.balance,0);
  const debtors = data.appointments.filter((a) => outstanding(a,data) > 0);
  const changedPrices = data.auditLog.filter((e) => e.at.slice(0,10) >= metrics.start &&
    e.details?.area === "Agenda e comandas" && e.details.operation === "updated" &&
    e.details.changes.some((c) => c.field === "Valor"));
  const cancelledPaid = cancelled.filter((a) => data.transactions.some((t) => t.appointmentId === a.id && t.type === "entrada"));
  const now = new Date();
  const late = data.appointments.filter((a) => a.date === today && ["pendente","confirmado"].includes(a.status) &&
    minutes(a.time) + 15 < now.getHours()*60 + now.getMinutes());
  const birthdays = data.clients.filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.birthday) && c.birthday.slice(5,7) === today.slice(5,7));
  const alerts = [
    ...(late.length ? [{ text: `${late.length} horário(s) passado(s) sem conclusão`, link: "/agenda" as const }] : []),
    ...(changedPrices.length ? [{ text: `${changedPrices.length} alteração(ões) de valor no mês`, link: "/historico" as const }] : []),
    ...(cancelledPaid.length ? [{ text: `${cancelledPaid.length} cancelamento(s) com recebimento registrado`, link: "/financeiro" as const }] : []),
    ...(lowStock.length ? [{ text: `${lowStock.length} produto(s) no estoque mínimo`, link: "/estoque" as const }] : []),
    ...(debtors.length ? [{ text: `${debtors.length} comanda(s) com saldo pendente`, link: "/financeiro" as const }] : []),
    ...(unpaid > 0 ? [{ text: `${money(unpaid)} em comissões a repassar`, link: "/comissoes" as const }] : []),
    ...(discounts.length ? [{ text: `${discounts.length} atendimento(s) com desconto no mês`, link: "/historico" as const }] : []),
    ...(cancelled.length ? [{ text: `${cancelled.length} cancelamento(s) no mês`, link: "/agenda" as const }] : []),
    ...(metrics.overdueClients.length ? [{ text: `${metrics.overdueClients.length} cliente(s) recorrente(s) sem retorno há 45 dias`, link: "/clientes" as const }] : []),
    ...(due.some((p) => p.dueDate <= today) ? [{ text: "Há contas vencidas ou com vencimento hoje", link: "/gestao" as const }] : []),
  ];
  if (currentMembership?.role !== "manager") return <p>Central disponível para a gerência.</p>;
  const saveGoals = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const goals = Object.fromEntries(data.professionals.map((p) => [p.id, Math.max(0,Number(form.get(p.id) || 0))]));
    const weeklyGoals = Object.fromEntries(data.professionals.map((p) => [p.id, Math.max(0,Number(form.get("weekly-"+p.id) || 0))]));
    save((m) => ({ ...m, monthlyGoal: Math.max(0,Number(form.get("goal") || 0)), professionalGoals: goals,
      weeklyGoal: Math.max(0,Number(form.get("weeklyGoal") || 0)), professionalWeeklyGoals: weeklyGoals }), "Metas atualizadas.");
  };
  const addPlan = (event: FormEvent) => {
    event.preventDefault();
    if (!planDescription.trim() || !planDate || !Number.isFinite(Number(planAmount)) || Number(planAmount) <= 0) return;
    const plan: ManagementPlan = { id: crypto.randomUUID(), type: planType, description: planDescription.trim(),
      amount: Number(planAmount), dueDate: planDate, status: "aberto", category: planCategory, repeatMonthly: repeat };
    if (save((m) => ({ ...m, plans: [...m.plans,plan] }), "Conta cadastrada.")) { setPlanDescription(""); setPlanAmount(""); }
  };
  const settle = (plan: ManagementPlan) => {
    const feeValue = Number(fee);
    if (!Number.isFinite(feeValue) || feeValue < 0 || feeValue > plan.amount) return;
    const saved = update((current) => {
      const m = current.management ?? emptyManagement();
      if (m.plans.find((p) => p.id === plan.id)?.status !== "aberto") return current;
      const plans: ManagementPlan[] = m.plans.map((p) => p.id === plan.id ? { ...p, status: "quitado", settledAt: today } : p);
      if (plan.repeatMonthly) {
        const { settledAt: _settledAt, ...template } = plan;
        plans.push({ ...template, id: crypto.randomUUID(), dueDate: nextMonth(plan.dueDate), status: "aberto" });
      }
      return { ...current, management: { ...m, plans },
        transactions: [...current.transactions, { id: `plan-${plan.id}`, type: plan.type === "pagar" ? "despesa" : "entrada",
          description: plan.description, category: plan.category === "fixa" ? "Conta fixa" : "Conta variável",
          amount: plan.amount, date: today, payment: method },
          ...(feeValue > 0 ? [{ id: `fee-${plan.id}`, type: "despesa" as const, description: `Taxa · ${plan.description}`,
            category: "Taxas", amount: feeValue, date: today, payment: method }] : [])] };
    }, "Conta quitada e lançamento registrado.");
    if (saved) { setSettlementId(""); setFee("0"); }
  };
  return <section className="management-page">
    <PageHeading title="Central de gestão" subtitle="Resultados, metas e decisões do salão em um só lugar." />
    <div className="management-tabs" role="group" aria-label="Seções da gestão">
      {tabs.map(([id,label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {syncStatus !== "synced" && <p className="management-note">Aguarde a sincronização para confirmar os dados do salão.</p>}
    {tab === "operacao" && <OperationStudio />}
    {tab === "executivo" && <ExecutiveDesk />}
    {tab === "dia" && <OperationsDesk onOpenAccounts={() => setTab("contas")} />}
    {tab === "rotinas" && <><ApprovalCenter /><Operations31 /></>}
    {tab === "indicadores" && <BusinessInsights />}
    {tab === "painel" && <>
      <OperationsBoard />
      <div className="management-actions">
        <Button onClick={() => openEditor({ kind: "appointment" })}><Plus /> Agendar</Button>
        <Button variant="outline" onClick={() => openEditor({ kind: "transaction" })}>Novo lançamento</Button>
        <Button variant="outline" onClick={() => setTab("fechamento")}>Fechar dia</Button>
      </div>
      <div className="management-metrics">
        {[[ "Recebido no mês", money(metrics.income), variation === null ? "Sem base no mês anterior" : `${variation.toFixed(1)}% vs. período anterior` ],
          ["Saldo do mês", money(metrics.income-metrics.expenses), "Entradas menos despesas registradas"],
          ["Ticket por cliente", money(metrics.average), "Valor dos serviços por cliente no mês"],
          ["A receber", money(metrics.pending), "Saldo das comandas concluídas"],
        ].map(([label,value,note]) => <article key={label}><small>{label}</small><strong>{value}</strong><span>{note}</span></article>)}
      </div>
      <div className="management-grid">
        <article className="management-card"><h2><Activity /> Movimento recente</h2>
          <div className="management-row">Recebido hoje<b>{money(todaySnapshot.income)}</b></div>
          <div className="management-row">Recebido nesta semana<b>{money(weekIncome)}</b></div>
          <div className="management-row">Contas previstas a pagar<b>{money(futurePayable)}</b></div>
          <div className="management-row">Contas previstas a receber<b>{money(futureReceivable)}</b></div>
          <Button variant="outline" size="sm" onClick={() => setTab("fechamento")}>Conferir dia</Button>
        </article>
        <article className="management-card"><h2><Target /> Meta mensal</h2>
          <strong>{management.monthlyGoal ? `${goalPercent.toFixed(1)}%` : "Sem meta definida"}</strong>
          <progress max={Math.max(100,goalPercent)} value={goalPercent} />
          <p>{management.monthlyGoal ? `${money(metrics.income)} de ${money(management.monthlyGoal)} · faltam ${money(Math.max(0,management.monthlyGoal-metrics.income))}` : "Defina a meta para acompanhar o progresso."}</p>
          <Button variant="outline" size="sm" onClick={() => setTab("metas")}>Configurar metas</Button>
        </article>
        <article className="management-card"><h2><Activity /> Entradas nos últimos 14 dias</h2>
          <div className="management-bars">{metrics.chart.map((row) => <div key={row.date} title={`${dateLabel(row.date)} · ${money(row.income)}`}>
            <i style={{height: `${Math.max(2,row.income / Math.max(1,...metrics.chart.map((r) => r.income))*100)}%`}} />
            <small>{row.date.slice(-2)}</small></div>)}</div>
        </article>
        <article className="management-card"><h2><AlertTriangle /> Atenção da gerência</h2>
          {!alerts.length ? <p>Nenhum alerta no momento.</p> : alerts.map((a) => <button className="management-row" key={a.text}
            onClick={() => { if (a.link === "/gestao") setTab("contas"); else void navigate({ to: a.link }); }}>{a.text}<span>Ver →</span></button>)}
        </article>
        <article className="management-card"><h2><Users /> Clientes no mês</h2>
          <p><b>{metrics.newClients}</b> novos · <b>{metrics.returning}</b> recorrentes</p>
          <p>{metrics.completed.length} atendimentos concluídos</p>
          <p>{birthdays.length} aniversariante(s) neste mês</p>
          {metrics.overdueClients.slice(0,3).map(({client,last}) => {
            const days = Math.floor((new Date(today+"T12:00:00").getTime()-new Date(last+"T12:00:00").getTime())/86400000);
            const href = clientFollowupHref(client.phone,client.name,data.salon.name,days);
            return <div className="management-row" key={client.id}>{client.name}<span>{days} dias</span>
              {href && <a href={href} target="_blank" rel="noreferrer">Contato</a>}</div>;
          })}
          <Link to="/clientes">Consultar clientes →</Link>
        </article>
        <article className="management-card"><h2><BarChart3 /> Serviços mais procurados</h2>
          {metrics.services.slice(0,5).map((s) => <div className="management-row" key={s.name}>{s.name}<b>{s.count}</b></div>)}
          {!metrics.services.length && <p>Sem atendimentos concluídos no mês.</p>}
        </article>
        <article className="management-card"><h2><DollarSign /> Equipe no mês</h2>
          {metrics.professionals.slice(0,6).map((p) => <div className="management-row" key={p.person.id}>{p.person.name}<b>{money(p.revenue)}</b></div>)}
          <Link to="/comissoes">Detalhar comissões →</Link>
        </article>
        <article className="management-card"><h2><CalendarDays /> Movimento da agenda</h2>
          {metrics.professionals.filter((p) => p.person.active).map((p) => <div className="management-row" key={p.person.id}>
            {p.person.name}<span>{p.occupancy === null ? "Sem capacidade definida" : `${p.occupancy.toFixed(0)}% hoje`}</span></div>)}
          <p>{cancelled.length} cancelamentos · {missed.length} faltas no mês.</p>
          {metrics.hours[0] && <p>Horário mais procurado no mês · {String(metrics.hours[0].hour).padStart(2,"0")}h</p>}
          {metrics.professionals.filter((p) => p.freeTomorrow && p.freeTomorrow > 0).map((p) =>
            <p key={p.person.id}>{p.person.name} · {p.freeTomorrow} min livres previstos amanhã</p>)}
          {data.waitingList.filter((w) => w.preferredDate >= today).slice(0,3).map((w) => {
            const service = data.services.find((s) => s.id === w.serviceId);
            const slot = service && availableAppointmentSlots(w.preferredDate, service.duration, data.professionals, data.appointments)[0];
            return slot ? <button className="management-row" key={w.id} onClick={() => openEditor({
              kind: "appointment", clientId: w.clientId, serviceId: w.serviceId, professionalId: slot.professional.id,
              date: w.preferredDate, time: slot.time,
            })}>Sugestão · {data.clients.find((c) => c.id === w.clientId)?.name ?? "Cliente"}<span>{slot.time} · {slot.professional.name}</span></button> : null;
          })}
          <Link to="/agenda">Abrir agenda →</Link>
        </article>
      </div>
    </>}
    {tab === "fechamento" && <article className="management-card">
      <h2><ClipboardCheck /> Conferência do dia</h2>
      <label>Data<input type="date" value={closingDay} max={today} onChange={(e) => { if(e.target.value) { setClosingDay(e.target.value); setCounted({}); } }} /></label>
      <div className="management-metrics">{[["Entradas",money(snapshot.income)],["Despesas",money(snapshot.expenses)],
        ["Comissões",money(snapshot.commissions)],["Pendências",money(snapshot.pending)],["Descontos",money(snapshot.discounts)],
        ["Concluídos",String(snapshot.completed)]].map(([k,v]) => <article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div>
      <h3>Recebimentos por forma</h3>
      {Object.entries(snapshot.payments).map(([method,value]) => <div className="management-row" key={method}>{method}<b>{money(value)}</b></div>)}
      {!Object.keys(snapshot.payments).length && <p>Sem entradas registradas nesta data.</p>}
        <h3>Conferência por forma de pagamento</h3>
        {["Dinheiro","Pix","Débito","Crédito","Transferência", ...Object.keys(snapshot.payments)]
          .filter((m,i,all) => all.indexOf(m) === i).map((m) => <label key={m}>
            {m} · esperado {money(snapshot.payments[m] ?? 0)}
            <input type="number" min="0" step=".01" placeholder="Valor conferido" value={counted[m] ?? ""}
              onChange={(e) => setCounted((c) => ({ ...c, [m]: e.target.value }))} />
            {counted[m] !== undefined && counted[m] !== "" && <small>Diferença {money(Number(counted[m]) - (snapshot.payments[m] ?? 0))}</small>}
          </label>)}
      {previous && <p>Última conferência por {previous.actor} em {new Date(previous.savedAt).toLocaleString("pt-BR")}.{changed ? " Os valores atuais mudaram desde a conferência." : " Valores conferidos."}</p>}
        <Button onClick={() => {
          const values = Object.fromEntries(Object.entries(counted).filter(([,v]) => v !== "").map(([k,v]) => [k,Number(v)]));
          if (Object.values(values).some((v) => !Number.isFinite(v) || v < 0)) return;
          save((m) => ({ ...m, closings: [...m.closings, { ...snapshot, countedPayments: values, id: crypto.randomUUID(), savedAt: new Date().toISOString() }] }), "Conferência registrada.");
        }}>
        <CheckCircle2 /> {previous ? "Registrar nova conferência" : "Registrar conferência"}
      </Button>
      <h3>Conferências anteriores</h3>
      {[...management.closings].reverse().slice(0,12).map((c) => <div className="management-row" key={c.id}>
        {dateLabel(c.date)} · {c.actor}<b>{money(c.income)}</b></div>)}
    </article>}
    {tab === "metas" && <article className="management-card"><h2><Target /> Metas mensais</h2>
      <form className="management-form" onSubmit={saveGoals} key={JSON.stringify([management.monthlyGoal,management.professionalGoals,management.weeklyGoal,management.professionalWeeklyGoals])}>
        <label>Meta de recebimentos do salão (R$)<input name="goal" type="number" min="0" step=".01" defaultValue={management.monthlyGoal} /></label>
        <label>Meta semanal do salão (R$)<input name="weeklyGoal" type="number" min="0" step=".01" defaultValue={management.weeklyGoal ?? 0} /><small>Recebido na semana · {money(weekIncome)}</small></label>
        {data.professionals.map((p) => <label key={p.id}>{p.name} (R$)<input name={p.id} type="number" min="0" step=".01" defaultValue={management.professionalGoals[p.id] ?? 0} />
          <small>Realizado no mês · {money(metrics.professionals.find((r) => r.person.id === p.id)?.revenue ?? 0)}
            {(management.professionalGoals[p.id] ?? 0) > 0 && ` · ${Math.round((metrics.professionals.find((r) => r.person.id === p.id)?.revenue ?? 0) / management.professionalGoals[p.id]! * 100)}%`}</small></label>)}
        {data.professionals.map((p) => <label key={"weekly-"+p.id}>Meta semanal · {p.name}<input name={"weekly-"+p.id} type="number" min="0" step=".01" defaultValue={management.professionalWeeklyGoals?.[p.id] ?? 0} />
          <small>Realizado · {money(data.appointments.filter((a) => a.professionalId === p.id && a.status === "concluido" && a.date >= weekStart && a.date <= today).reduce((s,a) => s+a.price,0))}</small></label>)}
        <Button type="submit">Salvar metas</Button>
      </form>
    </article>}
    {tab === "contas" && <article className="management-card"><h2><DollarSign /> Contas a pagar e receber</h2>
      <form className="management-form" onSubmit={addPlan}>
        <label>Tipo<select value={planType} onChange={(e) => setPlanType(e.target.value as ManagementPlan["type"])}><option value="pagar">A pagar</option><option value="receber">A receber</option></select></label>
        <label>Descrição<input required value={planDescription} onChange={(e) => setPlanDescription(e.target.value)} /></label>
        <label>Valor (R$)<input required type="number" min=".01" step=".01" value={planAmount} onChange={(e) => setPlanAmount(e.target.value)} /></label>
        <label>Vencimento<input required type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} /></label>
        <label>Categoria<select value={planCategory} onChange={(e) => setPlanCategory(e.target.value as "fixa" | "variavel")}>
          <option value="variavel">Variável</option><option value="fixa">Fixa</option></select></label>
        <label><span><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Repetir mensalmente</span></label>
        <Button type="submit"><Plus /> Cadastrar conta</Button>
      </form>
      {management.plans.slice().sort((a,b) => a.dueDate.localeCompare(b.dueDate)).map((p) => <div className="management-row" key={p.id}>
        <span>{p.description} · {p.type === "pagar" ? "Pagar" : "Receber"} · {dateLabel(p.dueDate)} · {p.status}</span>
        <b>{money(p.amount)}</b>{p.status === "aberto" && <Button size="sm" variant="outline" onClick={() => { setSettlementId(p.id); setFee("0"); }}>Quitar</Button>}
        {settlementId === p.id && <form className="management-form" onSubmit={(e) => { e.preventDefault(); settle(p); }}>
          <label>Forma de pagamento<select value={method} onChange={(e) => setMethod(e.target.value)}>
            {["Pix","Dinheiro","Débito","Crédito","Transferência","Outro"].map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>Taxa em R$<input type="number" min="0" max={p.amount} step=".01" required value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <Button type="submit">Confirmar quitação</Button><Button type="button" variant="ghost" onClick={() => setSettlementId("")}>Cancelar</Button>
        </form>}
      </div>)}
      <p>Ao quitar, a conta gera um lançamento no financeiro na data de hoje.</p>
    </article>}
    <p className="management-note">Indicadores calculados com os registros disponíveis. Ocupação é estimada a partir da disponibilidade cadastrada.</p>
  </section>;
}
