import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { commissionLedger, dateLabel, money, weekRange } from "@/features/charm/logic";
import { emptyManagement, shiftDate, nextMonth } from "@/features/charm/management";
import { actualMinutes } from "@/features/charm/daily-operations";
import type { PurchaseOrder } from "@/features/charm/types";
import "./executive-desk.css";

export function OperationsDesk({ onOpenAccounts }: { onOpenAccounts: () => void }) {
  const { data, today, update, confirm } = useCharm();
  const { session } = useAuth();
  const [tab,setTab] = useState<"recursos"|"comissoes"|"compras"|"indicadores"|"despesas">("recursos");
  const [name,setName] = useState("");
  const [week,setWeek] = useState(weekRange(today).start);
  const [supplier,setSupplier] = useState("");
  const [product,setProduct] = useState("");
  const [quantity,setQuantity] = useState("1");
  const [cost,setCost] = useState("");
  const [expected,setExpected] = useState(today);
  const [message,setMessage] = useState("");
  const [period,setPeriod] = useState(today.slice(0,7));
  const [compare,setCompare] = useState(shiftDate(today.slice(0,7)+"-01",-1).slice(0,7));
  const [person,setPerson] = useState("");
  const management = data.management ?? emptyManagement();
  const end = week ? weekRange(week).end : "";
  const addResource = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const saved = update((d) => ({ ...d, salon: { ...d.salon, resources: [...(d.salon.resources ?? []),
      { id:crypto.randomUUID(), name:name.trim(), active:true }] } }),"Recurso cadastrado.");
    if (saved) setName("");
  };
  const closeWeek = () => {
    if (!week || weekRange(week).start !== week || end > today) {
      setMessage("Selecione a segunda-feira de uma semana já encerrada."); return;
    }
    if (management.commissionClosings?.some((c) => c.start === week)) { setMessage("Semana já conferida."); return; }
    confirm({ title:"Registrar fechamento semanal?", description:"Os saldos serão registrados como referência. Repasses continuam sendo registrados em Comissões.",
      action:"Registrar fechamento", onConfirm:() => {
        const saved = update((d) => {
          const m = d.management ?? emptyManagement();
          if (m.commissionClosings?.some((c) => c.start === week)) return d;
          const balances = Object.fromEntries(d.professionals.map((p) => [p.id,commissionLedger(d,p.id,week,end).balance]));
          return { ...d, management:{ ...m, commissionClosings:[...(m.commissionClosings ?? []),
            { id:crypto.randomUUID(), start:week, end, closedAt:new Date().toISOString(), actor:session?.user.email ?? "Gerência", balances }] } };
        },"Fechamento registrado.");
        if (saved) setMessage("Fechamento registrado.");
      } });
  };
  const addOrder = (e: FormEvent) => {
    e.preventDefault();
    const q = Number(quantity.replace(",",".")), c = Number(cost.replace(",","."));
    if (!supplier || !product || !expected || !cost.trim() || !Number.isFinite(q) || q <= 0 || !Number.isFinite(c) || c < 0) {
      setMessage("Confira fornecedor, produto, quantidade, custo e entrega."); return;
    }
    const order: PurchaseOrder = { id:crypto.randomUUID(), supplierId:supplier, productId:product,
      quantity:q, unitCost:c, date:today, expectedDate:expected, status:"aberto" };
    const saved = update((d) => { const m = d.management ?? emptyManagement(); return { ...d,
      management:{ ...m, purchaseOrders:[...(m.purchaseOrders ?? []),order] } }; },"Pedido registrado.");
    if (saved) { setCost(""); setQuantity("1"); setMessage("Pedido registrado."); }
  };
  const changeOrder = (id: string, receive: boolean) => confirm({
    title:receive ? "Receber pedido?" : "Cancelar pedido?",
    description:receive ? "O estoque será atualizado e uma conta a pagar será criada." : "O pedido será marcado como cancelado.",
    action:receive ? "Receber" : "Cancelar pedido", onConfirm:() => {
      update((d) => {
        const m = d.management ?? emptyManagement();
        const order = m.purchaseOrders?.find((o) => o.id === id && o.status === "aberto");
        if (!order) return d;
        const p = d.products.find((x) => x.id === order.productId);
        if (receive && !p) return d;
        const total = Math.round(order.quantity*order.unitCost*100)/100;
        return { ...d, management:{ ...m, purchaseOrders:(m.purchaseOrders ?? []).map((o) => o.id === id
          ? { ...o, status:receive ? "recebido" : "cancelado", ...(receive ? { receivedAt:today } : {}) } : o),
          plans:receive && total > 0 ? [...m.plans,{ id:"pedido-"+id, type:"pagar", description:"Compra · "+p?.name,
            amount:total, dueDate:today, status:"aberto", category:"variavel" }] : m.plans },
          products:receive ? d.products.map((x) => x.id === order.productId ? { ...x, quantity:x.quantity+order.quantity, cost:order.unitCost } : x) : d.products,
          stockMovements:receive ? [...d.stockMovements,{ id:"pedido-"+id, productId:order.productId,
            type:"entrada", quantity:order.quantity, date:today, reason:"Recebimento de pedido" }] : d.stockMovements };
      },receive ? "Pedido recebido." : "Pedido cancelado.");
    } });
  const totals = (month: string) => {
    const tx = data.transactions.filter((t) => t.date.startsWith(month) && (!person || t.professionalId === person));
    const income = tx.filter((t) => t.type === "entrada").reduce((s,t) => s+t.amount,0);
    const expenses = tx.filter((t) => t.type === "despesa").reduce((s,t) => s+t.amount,0);
    const a = data.appointments.filter((x) => x.date.startsWith(month) && x.status === "concluido" && (!person || x.professionalId === person));
    return { income, expenses, count:a.length };
  };
  const current = totals(period), previous = totals(compare);
  const visits = data.appointments.filter((a) => a.date.startsWith(period) && (!person || a.professionalId === person));
  const timed = visits.flatMap((a) => { const actual = actualMinutes(a); return actual === null ? [] : [{ a, actual }]; });
  const missed = visits.filter((a) => a.status === "faltou").length;
  const cancelled = visits.filter((a) => a.status === "cancelado").length;
  return <section className="executive-desk">
    <header><h2>Rotinas do salão</h2><p>Conferências e acompanhamento operacional.</p></header>
    <div className="studio-tabs">{([["recursos","Recursos"],["comissoes","Fechamento semanal"],["compras","Compras"],["despesas","Despesas recorrentes"],["indicadores","Comparativos"]] as const)
      .map(([id,label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setMessage(""); }}>{label}</button>)}</div>
    {tab === "recursos" && <><form className="executive-period" onSubmit={addResource}>
      <label>Nome da sala ou equipamento<input required value={name} onChange={(e) => setName(e.target.value)} /></label>
      <Button type="submit">Cadastrar recurso</Button></form>
      <div className="executive-list">{(data.salon.resources ?? []).map((r) => <div key={r.id}><span>{r.name}</span>
        <Button size="sm" variant="outline" onClick={() => update((d) => ({ ...d, salon:{ ...d.salon,
          resources:(d.salon.resources ?? []).map((x) => x.id === r.id ? { ...x, active:!x.active } : x) } }),"Recurso atualizado.")}>{r.active ? "Desativar" : "Ativar"}</Button></div>)}</div></>}
    {tab === "comissoes" && <><div className="executive-period">
      <label>Segunda-feira da semana<input type="date" value={week} onChange={(e) => setWeek(e.target.value)} /></label>
      <Button onClick={closeWeek}>Registrar fechamento</Button></div>
      <p>O fechamento guarda os saldos da conferência. Os pagamentos são registrados na aba Comissões.</p>
      <div className="executive-list">{(management.commissionClosings ?? []).map((c) => <div key={c.id}>
        <span>{c.start} a {c.end}<small>{c.actor}</small>{Object.entries(c.balances).map(([id,v]) => <small key={id}>
          {data.professionals.find((p) => p.id === id)?.name ?? id}: {money(v)}</small>)}</span>
        {Object.entries(c.balances).some(([id,v]) => Math.abs(commissionLedger(data,id,c.start,c.end).balance-v) > .005) && <b>Saldo alterado</b>}
      </div>)}</div></>}
    {tab === "compras" && <><form className="executive-period" onSubmit={addOrder}>
      <label>Fornecedor<select required value={supplier} onChange={(e) => setSupplier(e.target.value)}><option value="">Selecione</option>
        {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Produto<select required value={product} onChange={(e) => setProduct(e.target.value)}><option value="">Selecione</option>
        {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Quantidade<input type="number" min=".01" step=".01" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></label>
      <label>Custo unitário<input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
      <label>Entrega prevista<input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></label>
      <Button type="submit">Criar pedido</Button></form>
      <div className="executive-list">{(management.purchaseOrders ?? []).map((o) => <div key={o.id}>
        <span>{data.products.find((p) => p.id === o.productId)?.name ?? "Produto"} · {money(o.quantity*o.unitCost)}
          <small>{data.suppliers.find((s) => s.id === o.supplierId)?.name} · {o.expectedDate} · {o.status}</small></span>
        {o.status === "aberto" && <div className="executive-actions"><Button size="sm" onClick={() => changeOrder(o.id,true)}>Receber</Button>
          <Button size="sm" variant="outline" onClick={() => changeOrder(o.id,false)}>Cancelar</Button></div>}</div>)}</div></>}
    {tab === "despesas" && <><p>Contas mensais abertas. A próxima parcela é criada quando a atual é quitada.</p>
      <div className="executive-list">{management.plans.filter((p) => p.type === "pagar" && p.repeatMonthly && p.status === "aberto")
        .map((p) => <div key={p.id}><span>{p.description}<small>Vence {dateLabel(p.dueDate)} · próxima previsão {dateLabel(nextMonth(p.dueDate))}</small></span>
          <b>{money(p.amount)}</b></div>)}</div>
      <Button variant="outline" onClick={onOpenAccounts}>Abrir contas</Button></>}
    {tab === "indicadores" && <><div className="executive-period">
      <label>Mês<input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></label>
      <label>Comparar com<input type="month" value={compare} onChange={(e) => setCompare(e.target.value)} /></label>
      <label>Profissional<select value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Todos</option>
        {data.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
      <div className="executive-list">{([["Recebido",current.income,previous.income],["Despesas",current.expenses,previous.expenses]] as const)
        .map(([label,a,b]) => <div key={label}><span>{label}<small>{compare} · {money(b)}</small></span><b>{money(a)} · {money(a-b)}</b></div>)}
        <div><span>Comandas concluídas</span><b>{current.count} / {previous.count}</b></div>
        <div><span>Faltas e cancelamentos no mês</span><b>{missed} / {cancelled}</b></div>
        <div><span>Duração média prevista / realizada<small>{timed.length} atendimento(s) com horários registrados</small></span>
          <b>{timed.length ? Math.round(timed.reduce((s,x) => s+x.a.duration,0)/timed.length) : "—"} / {timed.length ? Math.round(timed.reduce((s,x) => s+x.actual,0)/timed.length) : "—"} min</b></div>
      </div><p>O tempo realizado é registrado ao mover o atendimento para Em atendimento e Pagamento.</p></>}
    {message && <p role="status">{message}</p>}
  </section>;
}
