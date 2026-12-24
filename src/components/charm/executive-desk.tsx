import { useMemo, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { dateLabel, money, monthRange } from "@/features/charm/logic";
import { dailyBrief, defaultLoyalty, executiveMetrics, financialForecast, issueLoyalty, loyaltyBalancePoints, paidEligible, serviceTotals } from "@/features/charm/executive";
import { emptyManagement, shiftDate } from "@/features/charm/management";
import "./executive-desk.css";

export function ExecutiveDesk() {
  const { data, today } = useCharm();
  const [start, setStart] = useState(monthRange(today).start);
  const [end, setEnd] = useState(today);
  const valid = Boolean(start && end && start <= end && (new Date(end).getTime()-new Date(start).getTime())/86400000 < 366);
  const metrics = useMemo(() => valid ? executiveMetrics(data,start,end) : null,[data,start,end,valid]);
  const forecast = financialForecast(data,today,shiftDate(today,29));
  const brief = dailyBrief(data,today);
  return <section className="executive-desk">
    <header><div><h2>Visão executiva</h2><p>Resultados do salão e prioridades para a gerência.</p></div></header>
    <div className="executive-period">
      <label>De<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label>Até<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      <Button variant="outline" onClick={() => { setStart(monthRange(today).start); setEnd(today); }}>Este mês</Button>
    </div>
    {!metrics ? <p>Escolha um período válido de até 366 dias.</p> : <>
      <div className="executive-metrics">
        {[["Recebido",money(metrics.income)],["Saldo de caixa",money(metrics.balance)],["Ticket por comanda",money(metrics.ticket)],
          ["Clientes atendidos",String(metrics.clients)]].map(([label,value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      <section className="executive-section"><h3>Resumo do dia</h3>
        <p>{dateLabel(today)} · {brief.upcoming} atendimento(s) pendente(s) ou confirmado(s).</p>
        <p>Recebido neste mês {money(brief.current)} · mesmo intervalo anterior {money(brief.previous)}
          {brief.variation !== null ? ` · ${brief.variation > 0 ? "+" : ""}${brief.variation.toFixed(1)}%` : " · sem base para comparação"}</p>
        <div className="executive-actions">
          <Link to="/agenda">Consultar agenda</Link>
          {brief.low > 0 && <Link to="/estoque">{brief.low} produto(s) no mínimo</Link>}
          {brief.unconfirmed > 0 && <Link to="/agenda">Confirmar {brief.unconfirmed} horário(s) de hoje</Link>}
          {brief.overdue > 0 && <Link to="/agenda">Revisar {brief.overdue} horário(s) anteriores</Link>}
        </div>
        <p>Nos próximos 30 dias, o saldo projetado é <strong>{money(forecast.net)}</strong>.</p>
      </section>
      <section className="executive-section"><h3>Previsão financeira · próximos 30 dias</h3>
        <div className="executive-list">
          {[["Agenda ainda a receber",forecast.booked],["Contas a receber",forecast.receivable],["Contas a pagar",forecast.payable],
            ["Comandas concluídas com saldo em aberto, de todas as datas",forecast.debt]].map(([label,value]) =>
            <div key={label}><span>{label}</span><b>{money(Number(value))}</b></div>)}
        </div><p>Estimativa com agenda e contas abertas. Cancelamentos e despesas não lançadas podem alterar o saldo.</p>
      </section>
      <section className="executive-section"><h3>Rentabilidade dos serviços</h3>
        <p>Margem de contribuição estimada após comissão e materiais cadastrados, usando o custo atual. Custos fixos e impostos ficam fora deste cálculo.</p>
        <div className="executive-list">{serviceTotals(metrics.lines).map((r) => <div key={r.name}>
          <span><strong>{r.name}</strong><small>{r.count} item(ns) · receita {money(r.revenue)} · materiais {money(r.material)} · comissão {money(r.commission)}{r.missingCost ? " · custo incompleto" : ""}</small></span>
          <b>{money(r.contribution)}</b></div>)}
          {!metrics.lines.length && <p>Nenhum serviço concluído no período.</p>}</div>
      </section>
      <section className="executive-section"><h3>Produtividade da equipe</h3>
        <p>Ocupação realizada dentro da disponibilidade cadastrada. Sem cadastro, considera segunda a sexta, das 9h às 18h.</p>
        <div className="executive-list">{metrics.professionals.map((p) => <div key={p.person.id}>
          <span><strong>{p.person.name}</strong><small>{p.count} comanda(s) · ticket {money(p.ticket)} · comissão {money(p.commission)}</small>
            {p.occupancy !== null && <progress max="100" value={p.occupancy} aria-label="Ocupação" />}</span>
          <b>{p.occupancy === null ? "Sem capacidade" : Math.round(p.occupancy)+"%"}</b>
        </div>)}</div>
      </section>
    </>}
  </section>;
}

export function LoyaltyDesk() {
  const { data, today, update } = useCharm();
  const program = data.management?.loyalty ?? defaultLoyalty();
  const [points, setPoints] = useState(String(program.pointsPerTenReais));
  const [cashback, setCashback] = useState(String(program.cashbackPercent));
  const [threshold, setThreshold] = useState(String(program.pointsForVoucher));
  const [value, setValue] = useState(String(program.voucherValue));
  const [client, setClient] = useState("");
  const [appointment, setAppointment] = useState("");
  const [message, setMessage] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const p = Number(points), c = Number(cashback), t = Number(threshold), v = Number(value.replace(",","."));
    if (![p,c,t,v].every(Number.isFinite) || p < 0 || c < 0 || c > 100 || !Number.isInteger(t) || t <= 0 || v <= 0) {
      setMessage("Confira as regras informadas."); return;
    }
    if (update((current) => { const m = current.management ?? emptyManagement(); return { ...current,
      management: { ...m, loyalty: { ...(m.loyalty ?? defaultLoyalty()), pointsPerTenReais: p, cashbackPercent: c,
        pointsForVoucher: t, voucherValue: v } } }; }, "Regras de fidelidade salvas.")) setMessage("Regras salvas. Os pontos são recalculados sobre o histórico elegível.");
  };
  const issue = (kind: "cashback" | "pontos") => {
    const a = data.appointments.find((x) => x.id === appointment);
    const clientId = kind === "cashback" ? a?.clientId : client;
    if (!clientId) { setMessage("Selecione a cliente ou a comanda."); return; }
    let issued = false;
    update((current) => {
      const next = issueLoyalty(current,clientId,kind,today,crypto.randomUUID(),kind === "cashback" ? appointment : undefined);
      issued = next !== current; return next;
    }, "Benefício de fidelidade registrado.");
    setMessage(issued ? "Vale emitido. Use em Pacotes e vales." : "Benefício indisponível ou já emitido.");
  };
  return <section className="executive-desk">
    <header><div><h2>Pontos e cashback</h2><p>Emita vales para uso em atendimentos futuros.</p></div></header>
    <form className="executive-period" onSubmit={save}>
      <label>Pontos por R$ 10<input type="number" min="0" step="1" value={points} onChange={(e) => setPoints(e.target.value)} /></label>
      <label>Cashback (%)<input type="number" min="0" max="100" step=".1" value={cashback} onChange={(e) => setCashback(e.target.value)} /></label>
      <label>Pontos por vale<input type="number" min="1" value={threshold} onChange={(e) => setThreshold(e.target.value)} /></label>
      <label>Valor do vale (R$)<input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <Button type="submit">Salvar regras</Button>
    </form>
    <p>Os pontos consideram pagamentos de comandas concluídas, descontando estornos e créditos pré-pagos. Alterar as regras recalcula os pontos históricos. Cashback é emitido uma vez por comanda.</p>
    <div className="executive-period">
      <label>Cliente<select value={client} onChange={(e) => setClient(e.target.value)}><option value="">Selecione</option>
        {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name} · {loyaltyBalancePoints(data,c.id,program)} pontos</option>)}</select></label>
      <Button disabled={!client} onClick={() => issue("pontos")}>Trocar pontos por vale</Button>
    </div>
    <div className="executive-period">
      <label>Comanda concluída<select value={appointment} onChange={(e) => setAppointment(e.target.value)}><option value="">Selecione</option>
        {data.appointments.filter((a) => paidEligible(a,data) > 0 && !(program.awards.some((w) => w.kind === "cashback" && w.appointmentId === a.id)))
          .sort((a,b) => b.date.localeCompare(a.date)).map((a) => <option key={a.id} value={a.id}>
            {a.date} · {data.clients.find((c) => c.id === a.clientId)?.name ?? "Cliente"} · {money(paidEligible(a,data))}</option>)}</select></label>
      <Button disabled={!appointment} onClick={() => issue("cashback")}>Emitir cashback</Button>
    </div>
    {message && <p role="status">{message}</p>}
    <div className="executive-list">{[...program.awards].reverse().map((w) => <div key={w.id}>
      <span>{data.clients.find((c) => c.id === w.clientId)?.name ?? "Cliente"}<small>{w.date} · {w.kind}</small></span><b>{money(w.amount)}</b>
    </div>)}</div>
  </section>;
}
