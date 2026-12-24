import { useMemo, useState } from "react";
import { shiftDate } from "@/features/charm/management";
import { toast } from "sonner";
import "./commission-details.css";
import "./operations-board.css";
import { DateInput } from "./date-input";
import { PageHeading } from "./shared";
import { CommissionSimulator } from "./commission-simulator";
import "./management.css";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { commissionShare } from "@/features/charm/workflows";
import {
  appointmentCommission, appointmentCommissionBreakdown, commissionLedger, dateLabel, money, weekRange, normalized,
} from "@/features/charm/logic";

export function CommissionDetails() {
  const { data, today, can, update, confirm } = useCharm();
  const { currentMembership } = useAuth();
  const range = weekRange(today);
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [professionalId, setProfessionalId] = useState("all");
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [query, setQuery] = useState("");
  const [bonusPerson, setBonusPerson] = useState("");
  const [bonusDate, setBonusDate] = useState(today);
  const [bonusAmount, setBonusAmount] = useState("");
  const [bonusReason, setBonusReason] = useState("");
  const professional = currentMembership?.role === "professional";
  const people = data.professionals.filter((person) =>
    !professional || Boolean(currentMembership?.professional_id && person.id === currentMembership.professional_id),
  );
  const selected = people.filter((person) => professional || professionalId === "all" || person.id === professionalId);
  const ids = new Set(selected.map((person) => person.id));
  const rows = data.appointments
    .filter((item) => item.date >= start && item.date <= end &&
      (item.status === "concluido" || (includeUpcoming && ["pendente", "confirmado"].includes(item.status))))
    .flatMap((item) => selected.filter((person) => commissionShare(item, person.id) > 0).map((person) => {
      const share = commissionShare(item,person.id)/100;
      return {
      item,
      personId: person.id,
      client: data.clients.find((entry) => entry.id === item.clientId)?.name ?? "Cliente",
      person: person.name,
      breakdown: appointmentCommissionBreakdown(item, data).map((line) => ({ ...line, commission: line.commission*share })),
      total: appointmentCommission(item, data)*share,
    }; }))
    .filter((row) => normalized(`${row.client} ${row.person} ${row.breakdown.map((line) => line.serviceName).join(" ")}`).includes(normalized(query.trim())))
    .sort((a, b) => `${b.item.date} ${b.item.time}`.localeCompare(`${a.item.date} ${a.item.time}`));
  const ledger = useMemo(() => selected.reduce((sum, person) => {
    const entry = commissionLedger(data, person.id, start, end);
    return { earned: sum.earned + entry.earned, serviceCommission: sum.serviceCommission + entry.serviceCommission,
      bonuses: sum.bonuses + entry.bonuses, paid: sum.paid + entry.paid, balance: sum.balance + entry.balance };
  }, { earned: 0, serviceCommission: 0, bonuses: 0, paid: 0, balance: 0 }), [data, start, end, selected]);
  const forecast = data.appointments.filter((a) => a.date >= start && a.date <= end &&
    ["pendente","confirmado"].includes(a.status)).reduce((sum,a) => sum+appointmentCommission(a,data) *
      selected.reduce((share,p) => share+commissionShare(a,p.id)/100,0),0);
  const [payoutPerson, setPayoutPerson] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutMethod, setPayoutMethod] = useState("Pix");
  const moveWeek = (days: number) => { const next = weekRange(shiftDate(start, days)); setStart(next.start); setEnd(next.end); };
  const registerPayout = () => {
    const person = people.find((p) => p.id === payoutPerson);
    const amount = Number(payoutAmount.replace(",", "."));
    const balance = person ? commissionLedger(data, person.id, start, end).balance : 0;
    if (!person || !Number.isFinite(amount) || amount <= 0 || amount > balance || start > end) {
      toast.error("Selecione o profissional e informe um valor até o saldo em aberto."); return;
    }
    confirm({ title: "Confirmar repasse semanal?", description: `${money(amount)} para ${person.name}, de ${dateLabel(start)} a ${dateLabel(end)}.`,
      action: "Registrar repasse", onConfirm: () => {
        const id = crypto.randomUUID();
        const saved = update((current) => {
          const available = commissionLedger(current, person.id, start, end).balance;
          if (amount > available) return current;
          return { ...current, commissionPayments: [...(current.commissionPayments ?? []), {
            id, professionalId: person.id, amount, date: today, periodStart: start, periodEnd: end, note: `Repasse semanal · ${payoutMethod}`,
          }], transactions: [{ id, type: "despesa", description: `Repasse · ${person.name}`, category: "Comissões",
            amount, date: today, payment: payoutMethod, professionalId: person.id, commissionPeriodStart: start, commissionPeriodEnd: end }, ...current.transactions] };
        }, "Repasse registrado.");
        if (saved) setPayoutAmount("");
      } });
  };
  const bonuses = (data.professionalBonuses ?? []).filter((item) => ids.has(item.professionalId) && item.date >= start && item.date <= end)
    .sort((a, b) => b.date.localeCompare(a.date));
  const addBonus = () => {
    const amount = Number(bonusAmount.replace(",", "."));
    if (!bonusPerson || !bonusDate || !Number.isFinite(amount) || amount <= 0 || !bonusReason.trim()) {
      toast.error("Informe profissional, data, valor e motivo do bônus."); return;
    }
    const saved = update((current) => ({ ...current, professionalBonuses: [...(current.professionalBonuses ?? []), {
      id: crypto.randomUUID(), professionalId: bonusPerson, date: bonusDate, amount,
      reason: bonusReason.trim(), createdAt: new Date().toISOString(),
    }] }), "Bônus registrado.");
    if (saved) { setBonusAmount(""); setBonusReason(""); }
  };

  if (!professional && !can("reports") && !can("finance")) {
    return <p>Comissões indisponíveis para este perfil.</p>;
  }
  return <div className="commission-page">
      <PageHeading title="Comissões semanais" subtitle="Acompanhe comissões dos serviços e bônus por semana." />
      {currentMembership?.role === "manager" && <CommissionSimulator />}
      <div className="commission-content">
        <div className="commission-week-nav"><button type="button" onClick={() => moveWeek(-7)}>← Semana anterior</button><button type="button" onClick={() => { setStart(range.start); setEnd(range.end); }}>Semana atual</button><button type="button" onClick={() => moveWeek(7)}>Próxima semana →</button></div>
        <div className="commission-filters">
          <label>Semana · início <DateInput value={start} onChange={(event) => setStart(event.target.value)} /></label>
          <label>Semana · fim <DateInput value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          {!professional && <label>Profissional
            <select value={professionalId} onChange={(event) => setProfessionalId(event.target.value)}>
              <option value="all">Todos</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>}
        </div>
        {currentMembership?.role === "manager" && <section className="commission-bonus-panel">
          <div><h2>Conferência e repasse semanal</h2><p>Confira o saldo de cada profissional e registre pagamentos parciais ou totais.</p></div>
          {selected.map((person) => { const entry = commissionLedger(data, person.id, start, end); return <div className="commission-week-row" key={person.id}><strong>{person.name}</strong><span>Serviços {money(entry.serviceCommission)} · Bônus {money(entry.bonuses)} · Pago {money(entry.paid)}</span><b>{money(entry.balance)} em aberto</b></div>; })}
          <label>Profissional<select value={payoutPerson} onChange={(e) => setPayoutPerson(e.target.value)}><option value="">Selecione</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Valor do repasse<input inputMode="decimal" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} placeholder="0,00" /></label>
          <label>Forma de pagamento<select value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value)}>{["Pix","Dinheiro","Transferência","Outro"].map((m) => <option key={m}>{m}</option>)}</select></label>
          <button type="button" className="commission-bonus-submit" onClick={registerPayout}>Registrar repasse</button>
        </section>}
        <section className="commission-bonus-list"><h2>Histórico de repasses do período</h2>
          {(data.commissionPayments ?? []).filter((p) => ids.has(p.professionalId) && p.periodStart === start && p.periodEnd === end)
            .sort((a,b) => b.date.localeCompare(a.date)).map((p) => <article key={p.id}>
              <div><strong>{people.find((person) => person.id === p.professionalId)?.name ?? "Profissional"}</strong><span>{dateLabel(p.date)} · {p.note}</span></div><b>{money(p.amount)}</b>
            </article>)}
          {!(data.commissionPayments ?? []).some((p) => ids.has(p.professionalId) && p.periodStart === start && p.periodEnd === end) && <p className="commission-empty">Nenhum repasse registrado neste período.</p>}
        </section>
        {start > end && <p role="alert">A data inicial deve ser anterior à final.</p>}
        <div className="commission-totals">
          <div><span>Prevista em agendamentos</span><strong>{money(forecast)}</strong></div>
          <div><span>Comissões dos serviços</span><strong>{money(ledger.serviceCommission)}</strong></div>
          <div><span>Bônus</span><strong>{money(ledger.bonuses)}</strong></div>
          <div><span>Repassada</span><strong>{money(ledger.paid)}</strong></div>
          <div><span>Em aberto</span><strong>{money(ledger.balance)}</strong></div>
        </div>
        {currentMembership?.role === "manager" && <section className="commission-bonus-panel">
          <div><h2>Adicionar bônus</h2><p>O bônus entra no total em aberto da semana selecionada.</p></div>
          <label>Profissional<select value={bonusPerson} onChange={(event) => setBonusPerson(event.target.value)}><option value="">Selecione</option>{people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
          <label>Dia<DateInput value={bonusDate} onChange={(event) => setBonusDate(event.target.value)} /></label>
          <label>Valor (R$)<input inputMode="decimal" value={bonusAmount} onChange={(event) => setBonusAmount(event.target.value)} placeholder="0,00" /></label>
          <label>Motivo<input value={bonusReason} onChange={(event) => setBonusReason(event.target.value)} maxLength={240} placeholder="Ex.: meta semanal" /></label>
          <button type="button" className="commission-bonus-submit" onClick={addBonus}>Registrar bônus</button>
        </section>}
        <section className="commission-bonus-list"><h2>Bônus desta semana</h2>{bonuses.length ? bonuses.map((bonus) => <article key={bonus.id}><div><strong>{people.find((person) => person.id === bonus.professionalId)?.name ?? "Profissional"}</strong><span>{dateLabel(bonus.date)} · {bonus.reason}</span></div><b>{money(bonus.amount)}</b></article>) : <p className="commission-empty">Nenhum bônus registrado nesta semana.</p>}</section>
        <div className="commission-list-tools">
          <input aria-label="Pesquisar atendimento" placeholder="Buscar cliente ou serviço" value={query}
            onChange={(event) => setQuery(event.target.value)} />
          <label><input type="checkbox" checked={includeUpcoming}
            onChange={(event) => setIncludeUpcoming(event.target.checked)} /> Incluir previstas</label>
        </div>
        <div className="commission-records">
          {!rows.length && <p className="commission-empty">Nenhum atendimento encontrado neste período.</p>}
          {rows.map(({ item, client, person, personId, breakdown, total }) => {
            const calculated = breakdown.reduce((sum, line) => sum + line.commission, 0);
            const historicalDifference = item.status === "concluido" && Math.abs(total - calculated) >= 0.01;
            return <details className="commission-record" key={`${item.id}:${personId}`}>
              <summary>
                <div><strong>{client}</strong><small>{dateLabel(item.date)} · {item.time} · {person}</small></div>
                <div className="commission-record-total"><b>{money(total)}</b><small>{item.status === "concluido" ? "Gerada" : "Prevista"}</small></div>
              </summary>
              <div className="commission-lines">
                {breakdown.map((line, index) => <div key={`${line.serviceId}:${index}`}>
                  <span><strong>{line.serviceName}</strong><small>{money(line.adjustedValue)} × {line.rate}%</small></span>
                  <b>{money(line.commission)}</b>
                </div>)}
                {historicalDifference && <p>O total foi salvo no fechamento. O detalhamento usa as taxas atuais e pode diferir do valor histórico.</p>}
              </div>
            </details>;
          })}
        </div>
      </div>
  </div>;
}
