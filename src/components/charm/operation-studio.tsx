import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { appointmentCommissionBreakdown, appointmentServiceIds, money, professionalAvailableMinutes } from "@/features/charm/logic";
import { emptyManagement, outstanding, shiftDate } from "@/features/charm/management";
import { cents, clientVisits, creditQuote, emptyCommerce, loyaltyBalance, saleBalance } from "@/features/charm/commerce";
import type { CharmData, CommerceData, PrepaidSale } from "@/features/charm/types";
import "./operation-studio.css";
import { LoyaltyDesk } from "./executive-desk";

type Change = (current: CharmData, commerce: CommerceData) => CharmData;
export function OperationStudio() {
  const { data, today, update, openEditor } = useCharm();
  const { session: operator } = useAuth();
  const commerce = data.management?.commerce ?? emptyCommerce();
  const [tab, setTab] = useState<"pendencias" | "creditos" | "fidelidade" | "margem" | "equipe">("pendencias");
  const [clientId, setClient] = useState("");
  const [kind, setKind] = useState<"pacote" | "vale">("pacote");
  const [serviceId, setService] = useState("");
  const [label, setLabel] = useState("");
  const [units, setUnits] = useState("1");
  const [expires, setExpires] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Pix");
  const [saleId, setSale] = useState("");
  const [appointmentId, setAppointment] = useState("");
  const [rewardClient, setRewardClient] = useState("");
  const [rewardVisits, setRewardVisits] = useState("5");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const save = (change: Change, message: string) => update((current) => {
    const management = current.management ?? emptyManagement();
    const next = change(current, management.commerce ?? emptyCommerce());
    return { ...next, management: { ...management, ...(next.management ?? {}), commerce: next.management?.commerce ?? management.commerce ?? emptyCommerce() } };
  }, message);
  const sell = (event: FormEvent) => {
    event.preventDefault();
    const value = cents(Number(amount.replace(",", "."))), count = kind === "vale" ? value : Number(units);
    if (!data.clients.some((c) => c.id === clientId) || !Number.isFinite(value) || value <= 0 ||
      !Number.isInteger(count) && kind === "pacote" || count <= 0 ||
      (kind === "pacote" && !data.services.some((s) => s.id === serviceId)) || !label.trim()) {
      setError("Informe cliente, descrição, valor e, para pacotes, serviço e número de sessões."); return;
    }
    const sale: PrepaidSale = { id: crypto.randomUUID(), clientId, kind, label: label.trim(),
      ...(kind === "pacote" ? { serviceId } : {}), ...(expires ? { expiresAt: expires } : {}), units: count, amount: value, date: today };
    const saved = save((current, c) => ({ ...current,
      management: { ...(current.management ?? emptyManagement()), commerce: { ...c, sales: [...c.sales, sale] } },
      cashSessions: method === "Dinheiro" ? current.cashSessions.map((session, index, all) =>
          session.status === "aberto" && index === all.map((s) => s.status === "aberto" && s.operatorId === (operator?.user.id ?? "local")).lastIndexOf(true)
          ? { ...session, movements: [...session.movements, { id: "credito-" + sale.id, type: "entrada" as const,
            amount: value, note: "Venda · " + sale.label, time: new Date().toISOString() }] } : session) : current.cashSessions,
      transactions: [...current.transactions, { id: "credito-" + sale.id, type: "entrada",
        description: sale.label + " · " + (current.clients.find((cl) => cl.id === clientId)?.name ?? "Cliente"),
        category: kind === "pacote" ? "Venda de pacote" : "Vale-presente", amount: value, date: today, payment: method }],
    }), "Venda registrada.");
    if (saved) { setLabel(""); setAmount(""); setUnits("1"); setExpires(""); setError(""); }
  };
  const selectedSale = commerce.sales.find((s) => s.id === saleId);
  const selectedAppointment = data.appointments.find((a) => a.id === appointmentId);
  const quote = selectedSale && selectedAppointment ? creditQuote(selectedSale, commerce, selectedAppointment, data) : null;
  const redeem = () => {
    if (!selectedSale || !selectedAppointment || !quote) { setError("Selecione um crédito e uma comanda compatíveis."); return; }
    const useId = crypto.randomUUID();
    const saved = save((current, c) => {
      const sale = c.sales.find((s) => s.id === saleId);
      const appointment = current.appointments.find((a) => a.id === appointmentId);
      const actual = sale && appointment && creditQuote(sale, c, appointment, current);
      if (!actual) return current;
      return { ...current, management: { ...(current.management ?? emptyManagement()),
        commerce: { ...c, uses: [...c.uses, { id: useId, saleId, appointmentId, ...actual, date: today }] } },
        appointments: current.appointments.map((a) => a.id === appointmentId ? { ...a,
          payments: [...(a.payments ?? []), { method: "Crédito pré-pago · " + useId, amount: actual.amount }] } : a) };
    }, "Crédito aplicado à comanda.");
    if (saved) { setAppointment(""); setError(""); }
  };
  const undoUse = (id: string) => {
    const use = commerce.uses.find((u) => u.id === id);
    const appointment = data.appointments.find((a) => a.id === use?.appointmentId);
    if (!use || !appointment || appointment.status === "concluido") return;
    if (!window.confirm("Estornar a aplicação deste crédito?")) return;
    save((current, c) => ({ ...current, management: { ...(current.management ?? emptyManagement()),
      commerce: { ...c, uses: c.uses.filter((u) => u.id !== id) } },
      appointments: current.appointments.map((a) => a.id === use.appointmentId ? { ...a,
        payments: (a.payments ?? []).filter((p) => p.method !== "Crédito pré-pago · " + id) } : a),
    }), "Crédito estornado.");
  };
  const reward = () => {
    const count = Number(rewardVisits);
    if (!rewardClient || !Number.isInteger(count) || count <= 0 || !reason.trim() ||
      loyaltyBalance(data, rewardClient) < count) { setError("Confira o saldo de visitas e informe o benefício."); return; }
    const saved = save((current, c) => ({ ...current, management: { ...(current.management ?? emptyManagement()),
      commerce: { ...c, rewards: [...c.rewards, { id: crypto.randomUUID(), clientId: rewardClient, visits: count, reason: reason.trim(), date: today }] } } }), "Benefício registrado.");
    if (saved) { setReason(""); setError(""); }
  };
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "Cliente";
  const pending = [
    { label: "Agendamentos sem confirmação", count: data.appointments.filter((a) => a.date >= today && a.status === "pendente").length, to: "/agenda" as const },
    { label: "Comandas com saldo a receber", count: data.appointments.filter((a) => outstanding(a, data) > 0).length, to: "/financeiro" as const },
    { label: "Contas vencidas", count: (data.management?.plans ?? []).filter((p) => p.status === "aberto" && p.dueDate < today).length, to: "/gestao" as const },
    { label: "Produtos no mínimo", count: data.products.filter((p) => p.quantity <= p.minimum).length, to: "/estoque" as const },
    { label: "Comandas anteriores em aberto", count: data.appointments.filter((a) => a.date < today && ["pendente", "confirmado"].includes(a.status)).length, to: "/agenda" as const },
  ];
  const completed = data.appointments.filter((a) => a.status === "concluido" && a.date >= shiftDate(today, -29) && a.date <= today);
  return <section className="charm-studio">
    <header><div><h2>Operação do salão</h2><p>Organize pendências, créditos e resultados do atendimento.</p></div></header>
    <div className="studio-tabs">{([["pendencias","Pendências"],["creditos","Pacotes e vales"],["fidelidade","Fidelidade"],["margem","Rentabilidade"],["equipe","Produtividade"]] as const).map(([id, name]) =>
      <button type="button" key={id} aria-pressed={tab === id} onClick={() => { setTab(id); setError(""); }}>{name}</button>)}</div>
    {error && <p role="alert" className="studio-error">{error}</p>}
    {tab === "pendencias" && <div className="studio-list">{pending.map((p) => <div key={p.label}><span>{p.label}</span><b>{p.count}</b><Link to={p.to}>Abrir</Link></div>)}</div>}
    {tab === "creditos" && <>
      <form className="studio-form" onSubmit={sell}><h3>Registrar venda</h3>
        <label>Cliente<select value={clientId} onChange={(e) => setClient(e.target.value)} required><option value="">Selecione</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Tipo<select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="pacote">Pacote de sessões</option><option value="vale">Vale-presente</option></select></label>
        <label>Descrição<input value={label} onChange={(e) => setLabel(e.target.value)} required placeholder="Nome do pacote ou vale" /></label>
        {kind === "pacote" && <><label>Serviço<select value={serviceId} onChange={(e) => setService(e.target.value)} required><option value="">Selecione</option>{data.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Sessões<input type="number" min="1" step="1" value={units} onChange={(e) => setUnits(e.target.value)} required /></label></>}
        <label>Valor recebido (R$)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <label>Validade opcional<input type="date" min={today} value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
        <label>Pagamento<select value={method} onChange={(e) => setMethod(e.target.value)}>{["Pix","Dinheiro","Débito","Crédito","Transferência"].map((m) => <option key={m}>{m}</option>)}</select></label>
        <Button type="submit">Registrar venda</Button>
      </form>
      <div className="studio-list"><h3>Créditos vendidos</h3>{commerce.sales.map((s) => <div key={s.id}><span>{s.label}<small>{clientName(s.clientId)} · {s.kind}{s.expiresAt ? ` · validade ${s.expiresAt}${s.expiresAt < today ? " · vencido" : ""}` : ""}</small></span><b>{s.kind === "vale" ? money(saleBalance(s, commerce)) : saleBalance(s, commerce) + " sessões"}</b></div>)}
        {!commerce.sales.length && <p>Nenhuma venda registrada.</p>}</div>
      <div className="studio-form"><h3>Aplicar crédito à comanda</h3>
        <label>Crédito<select value={saleId} onChange={(e) => { setSale(e.target.value); setAppointment(""); }}><option value="">Selecione</option>{commerce.sales.filter((s) => saleBalance(s, commerce) > 0).map((s) => <option key={s.id} value={s.id}>{clientName(s.clientId)} · {s.label}</option>)}</select></label>
        <label>Comanda<select value={appointmentId} onChange={(e) => setAppointment(e.target.value)}><option value="">Selecione</option>{data.appointments.filter((a) => selectedSale && creditQuote(selectedSale, commerce, a, data)).sort((a,b) => b.date.localeCompare(a.date)).map((a) =>
          <option key={a.id} value={a.id}>{a.date} {a.time} · {appointmentServiceIds(a).map((id) => data.services.find((s) => s.id === id)?.name ?? "Serviço").join(" + ")}</option>)}</select></label>
        {quote && <p>Será aplicado {money(quote.amount)}.</p>}<Button type="button" disabled={!quote} onClick={redeem}>Aplicar crédito</Button>
      </div>
      <div className="studio-list"><h3>Uso de créditos</h3>{commerce.uses.map((u) => <div key={u.id}><span>{commerce.sales.find((s) => s.id === u.saleId)?.label ?? "Crédito"}<small>{u.date}</small></span><b>{money(u.amount)}</b>
        {data.appointments.find((a) => a.id === u.appointmentId)?.status !== "concluido" && <button type="button" onClick={() => undoUse(u.id)}>Estornar</button>}</div>)}</div>
    </>}
    {tab === "fidelidade" && <>
      <LoyaltyDesk />
      <p>Uma visita conta por dia com atendimento concluído. Registre benefícios usando o saldo acumulado.</p>
      <div className="studio-form"><h3>Registrar benefício</h3>
        <label>Cliente<select value={rewardClient} onChange={(e) => setRewardClient(e.target.value)}><option value="">Selecione</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name} · {loyaltyBalance(data,c.id)} visitas</option>)}</select></label>
        <label>Visitas utilizadas<input type="number" min="1" value={rewardVisits} onChange={(e) => setRewardVisits(e.target.value)} /></label>
        <label>Benefício<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: esmaltação gratuita" /></label>
        <Button type="button" onClick={reward}>Registrar benefício</Button>
      </div>
      <div className="studio-list">{data.clients.filter((c) => clientVisits(data,c.id) > 0).sort((a,b) => loyaltyBalance(data,b.id)-loyaltyBalance(data,a.id)).map((c) =>
        <div key={c.id}><span>{c.name}<small>{clientVisits(data,c.id)} dias atendidos</small></span><b>{loyaltyBalance(data,c.id)} visitas disponíveis</b></div>)}</div>
      <div className="studio-list"><h3>Benefícios utilizados</h3>{commerce.rewards.map((r) => <div key={r.id}><span>{clientName(r.clientId)}<small>{r.date} · {r.reason}</small></span><b>{r.visits} visitas</b></div>)}</div>
    </>}
    {tab === "margem" && <>
      <p>Últimos 30 dias. Margem estimada por serviço após materiais e comissão, usando o custo atual do estoque.</p>
      <div className="studio-list">{data.services.map((s) => {
        const lines = completed.flatMap((a) => {
          const index = appointmentServiceIds(a).indexOf(s.id);
          if (index < 0) return [];
          const revenue = a.servicePrices?.[index] ?? s.price;
          const commission = appointmentCommissionBreakdown(a,data).find((l) => l.serviceId === s.id)?.commission ?? 0;
          const cost = (s.productUsage ?? []).reduce((sum, p) => sum + p.quantity * (data.products.find((x) => x.id === p.productId)?.cost ?? 0), 0);
          return [{ revenue, commission, cost }];
        });
        if (!lines.length) return null;
        const totals = lines.reduce((v,l) => ({ revenue: v.revenue+l.revenue, commission: v.commission+l.commission, cost: v.cost+l.cost }), { revenue: 0, commission: 0, cost: 0 });
        return <div key={s.id}><span>{s.name}<small>{lines.length} atendimento(s) · receita {money(totals.revenue)} · materiais {money(totals.cost)} · comissão {money(totals.commission)}</small></span><b>{money(totals.revenue-totals.cost-totals.commission)}</b></div>;
      })}</div>
      <Button variant="outline" onClick={() => openEditor({ kind: "service" })}>Cadastrar serviço</Button>
    </>}
    {tab === "equipe" && <>
      <p>Últimos 30 dias. Faltas são contadas por agendamento e retornos por dias distintos da cliente.</p>
      <div className="studio-list">{data.professionals.map((p) => {
        const visits = completed.filter((a) => a.professionalId === p.id);
        const missed = data.appointments.filter((a) => a.professionalId === p.id && a.status === "faltou" && a.date >= shiftDate(today,-29) && a.date <= today).length;
        const days = Array.from({ length: 30 }, (_,i) => shiftDate(today,-i));
        const capacity = days.reduce((s,d) => s+professionalAvailableMinutes(p,d),0);
        const used = visits.reduce((s,a) => s+a.duration,0);
        const returning = new Set(visits.filter((a) => data.appointments.some((b) => b.clientId === a.clientId &&
          b.status === "concluido" && b.date < a.date)).map((a) => a.clientId)).size;
        const revenue = visits.reduce((s,a) => s+a.price,0);
        return <div key={p.id}><span>{p.name}<small>{visits.length} atendimentos · {missed} faltas · {returning} clientes que retornaram</small>
          <small>{p.availability && capacity ? Math.round(used/capacity*100)+"% da capacidade estimada" : "Capacidade sem horário definido"} · ticket {money(visits.length ? revenue/visits.length : 0)}</small></span><b>{money(revenue)}</b></div>;
      })}</div>
      <h3>Faltas recentes</h3>
      <div className="studio-list">{data.appointments.filter((a) => a.status === "faltou" && a.date >= shiftDate(today,-29) && a.date <= today)
        .sort((a,b) => b.date.localeCompare(a.date)).map((a) => <div key={a.id}><span>{clientName(a.clientId)}<small>{a.date} · {data.professionals.find((p) => p.id === a.professionalId)?.name}</small></span></div>)}</div>
    </>}
  </section>;
}
