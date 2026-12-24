import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { campaignLink, clientSegments, dailyReceipts, returnSuggestions, stockForecast } from "@/features/charm/business-insights";
import { emptyManagement, managementMetrics } from "@/features/charm/management";
import { dateLabel, money } from "@/features/charm/logic";
import "./operation-studio.css";
import { ClientRelations } from "./client-relations";

type Tab = "resultados" | "retornos" | "campanhas" | "conciliacao" | "compras" | "clientes";
export function BusinessInsights() {
  const { data, today, update, openEditor } = useCharm();
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>("resultados");
  const [segment, setSegment] = useState<"birthday" | "recurring" | "inactive">("birthday");
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState("Pix");
  const [actual, setActual] = useState("");
  const [reference, setReference] = useState("");
  const [productId, setProduct] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("Consumo interno");
  const [countedProduct, setCountedProduct] = useState("");
  const [countedQuantity, setCountedQuantity] = useState("");
  const [error, setError] = useState("");
  const metrics = managementMetrics(data,today);
  const expected = dailyReceipts(data,date,method);
  const number = Number(actual.replace(",","."));
  const product = data.products.find((p) => p.id === productId);
  const count = Number(quantity.replace(",","."));
  const returns = returnSuggestions(data,today);
  const segments = clientSegments(data,today).filter((s) => s[segment]);
  const forecast = stockForecast(data,today);
  const saveReconciliation = (e: FormEvent) => {
    e.preventDefault();
    if (!date || !actual.trim() || !Number.isFinite(number) || number < 0 || !reference.trim()) {
      setError("Informe data, valor conferido e referência do comprovante."); return;
    }
    const saved = update((current) => {
      const management = current.management ?? emptyManagement();
      return { ...current, management: { ...management, reconciliations: [...(management.reconciliations ?? []), {
        id: crypto.randomUUID(), date, method, expected: dailyReceipts(current,date,method), actual: Math.round(number*100)/100,
        reference: reference.trim(), actor: session?.user.email ?? "Gerência", createdAt: new Date().toISOString(),
      }] } };
    }, "Conferência registrada.");
    if (saved) { setActual(""); setReference(""); setError(""); }
  };
  const consume = (e: FormEvent) => {
    e.preventDefault();
    if (!product || !Number.isFinite(count) || count <= 0 || count > product.quantity) {
      setError("Selecione um produto e informe uma quantidade disponível."); return;
    }
    const saved = update((current) => {
      const currentProduct = current.products.find((p) => p.id === productId);
      if (!currentProduct || currentProduct.quantity < count) return current;
      return { ...current, products: current.products.map((p) => p.id === productId ? { ...p, quantity: p.quantity-count } : p),
        stockMovements: [...current.stockMovements, { id: crypto.randomUUID(), productId, type: "saida",
          quantity: count, date: today, reason }] };
    }, "Saída de estoque registrada.");
    if (saved) { setQuantity(""); setError(""); }
  };
  const inventoryCount = (e: FormEvent) => {
    e.preventDefault();
    const quantity = Number(countedQuantity.replace(",","."));
    if (!countedProduct || !countedQuantity.trim() || !Number.isFinite(quantity) || quantity < 0) {
      setError("Selecione o produto e informe a quantidade contada."); return;
    }
    const saved = update((current) => {
      const item = current.products.find((p) => p.id === countedProduct);
      if (!item || item.quantity === quantity) return current;
      const difference = quantity-item.quantity;
      return { ...current, products: current.products.map((p) => p.id === item.id ? { ...p, quantity } : p),
        stockMovements: [...current.stockMovements, { id: crypto.randomUUID(), productId: item.id,
          type: difference > 0 ? "entrada" : "saida", quantity: Math.abs(difference), date: today,
          reason: `Inventário físico · saldo anterior ${item.quantity} · contado ${quantity}` }] };
    }, "Inventário conferido.");
    if (saved) { setCountedQuantity(""); setError(""); }
  };
  const campaign = (name: string) => segment === "birthday" ? `Olá, ${name}! O salão ${data.salon.name} deseja um mês de aniversário especial. Será um prazer receber você!`
    : segment === "recurring" ? `Olá, ${name}! Obrigado por fazer parte da história do ${data.salon.name}. Quer reservar seu próximo atendimento?`
      : `Olá, ${name}! Sentimos sua falta no ${data.salon.name}. Gostaria de marcar um horário?`;
  return <section className="charm-studio insights-studio">
    <header><h2>Indicadores e planejamento</h2><p>Conferências e sugestões para a gerência.</p></header>
    <div className="studio-tabs">{([["resultados","Resultados"],["clientes","Relacionamento"],["retornos","Retornos"],["campanhas","Campanhas"],["conciliacao","Conciliação"],["compras","Estoque e compras"]] as const)
      .map(([id,label]) => <button type="button" aria-pressed={tab === id} key={id} onClick={() => { setTab(id); setError(""); }}>{label}</button>)}</div>
    {error && <p role="alert" className="studio-error">{error}</p>}
    {tab === "clientes" && <ClientRelations />}
    {tab === "resultados" && <>
      <div className="insight-metrics">{[["Recebido no mês",money(metrics.income)],["Despesas",money(metrics.expenses)],
        ["Saldo de caixa",money(metrics.income-metrics.expenses)],["Mês anterior até hoje",money(metrics.previousIncome)],
        ["Comissões em aberto",money(metrics.professionals.reduce((s,p) => s+p.balance,0))],["Clientes recorrentes",String(metrics.returning)]]
        .map(([label,value]) => <article key={label}><small>{label}</small><strong>{value}</strong></article>)}</div>
      <p>Saldo de caixa considera entradas e despesas registradas no mês. A margem por serviço está em Operação → Rentabilidade.</p>
      <div className="studio-list">{metrics.chart.map((d) => <div key={d.date}><span>{dateLabel(d.date)}</span><b>{money(d.income)}</b></div>)}</div>
    </>}
    {tab === "retornos" && <>
      <p>Serviços com retorno previsto até os próximos 7 dias. Ajuste o intervalo no cadastro do serviço.</p>
      <div className="studio-list">{returns.map(({ client, service, last, due }) => {
        const href = client.marketingConsent ? campaignLink(client.phone,`Olá, ${client.name}! Já está próximo do retorno de ${service.name} no ${data.salon.name}. Quer marcar um horário?`) : "";
        return <div key={client.id+service.id}><span>{client.name}<small>{service.name} · última visita {dateLabel(last)} · retorno {dateLabel(due)}</small></span>
          <Button size="sm" variant="outline" onClick={() => openEditor({ kind: "appointment", clientId: client.id, serviceId: service.id })}>Agendar</Button>
          {href && <a href={href} target="_blank" rel="noreferrer">WhatsApp</a>}</div>;
      })}{!returns.length && <p>Nenhum retorno previsto neste período.</p>}</div>
    </>}
    {tab === "campanhas" && <>
      <label>Segmento<select value={segment} onChange={(e) => setSegment(e.target.value as typeof segment)}>
        <option value="birthday">Aniversariantes do mês</option><option value="recurring">Clientes recorrentes</option><option value="inactive">Sem visita há 45 dias</option></select></label>
      <p>Recorrentes têm pelo menos 3 dias de atendimento. Mensagens são preparadas individualmente para clientes com autorização registrada.</p>
      <div className="studio-list">{segments.map(({client,last,visits}) => {
        const href = client.marketingConsent ? campaignLink(client.phone,campaign(client.name)) : "";
        return <div key={client.id}><span>{client.name}<small>{visits} visitas{last ? " · última "+dateLabel(last) : ""}</small></span>
          {href ? <a href={href} target="_blank" rel="noreferrer">Preparar mensagem</a> : <small>Sem autorização ou telefone</small>}</div>;
      })}{!segments.length && <p>Nenhuma cliente neste segmento.</p>}</div>
    </>}
    {tab === "conciliacao" && <>
      <form className="studio-form" onSubmit={saveReconciliation}><h3>Conferir recebimentos</h3>
        <label>Data<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Forma<select value={method} onChange={(e) => setMethod(e.target.value)}>{["Pix","Dinheiro","Débito","Crédito","Transferência","Outro"].map((m) => <option key={m}>{m}</option>)}</select></label>
        <p>Registrado no Charm: <strong>{money(expected)}</strong></p>
        <label>Valor no extrato ou caixa<input inputMode="decimal" value={actual} onChange={(e) => setActual(e.target.value)} required /></label>
        <label>Referência do comprovante<input value={reference} onChange={(e) => setReference(e.target.value)} required /></label>
        {actual && Number.isFinite(number) && <p>Diferença: <strong>{money(number-expected)}</strong></p>}
        <Button type="submit">Registrar conferência</Button>
      </form>
      <div className="studio-list"><h3>Conferências registradas</h3>{[...(data.management?.reconciliations ?? [])].reverse().map((r) =>
        <div key={r.id}><span>{dateLabel(r.date)} · {r.method}<small>Charm {money(r.expected)} · extrato {money(r.actual)} · {r.reference} · {r.actor}</small></span>
          <b>{Math.abs(r.actual-r.expected) < .005 ? "Conferido" : money(r.actual-r.expected)}</b></div>)}</div>
    </>}
    {tab === "compras" && <>
      <h3>Reposição sugerida</h3><p>Estimativa para 7 dias com base nas saídas dos últimos 30 dias e no estoque mínimo.</p>
      <div className="studio-list">{forecast.map(({product,used,daysLeft,reorder}) => <div key={product.id}>
        <span>{product.name}<small>Saldo {product.quantity} · saídas {used}{daysLeft === null ? "" : " · cerca de "+Math.floor(daysLeft)+" dias"}</small></span><b>Comprar {reorder}</b></div>)}
        {!forecast.length && <p>Nenhuma reposição sugerida.</p>}</div>
      <Link to="/estoque">Abrir compras e estoque</Link>
      <form className="studio-form" onSubmit={inventoryCount}><h3>Conferir inventário físico</h3>
        <label>Produto<select value={countedProduct} onChange={(e) => setCountedProduct(e.target.value)} required><option value="">Selecione</option>
          {data.products.map((p) => <option key={p.id} value={p.id}>{p.name} · saldo {p.quantity}</option>)}</select></label>
        <label>Quantidade contada<input inputMode="decimal" value={countedQuantity} onChange={(e) => setCountedQuantity(e.target.value)} required /></label>
        <Button type="submit">Registrar contagem</Button>
      </form>
      <form className="studio-form" onSubmit={consume}><h3>Registrar saída de material</h3>
        <label>Produto<select value={productId} onChange={(e) => setProduct(e.target.value)} required><option value="">Selecione</option>{data.products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.quantity}</option>)}</select></label>
        <label>Quantidade<input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required /></label>
        <label>Motivo<select value={reason} onChange={(e) => setReason(e.target.value)}>{["Consumo interno","Desperdício","Ajuste de inventário"].map((r) => <option key={r}>{r}</option>)}</select></label>
        <Button type="submit">Registrar saída</Button>
      </form>
    </>}
  </section>;
}
