import { useMemo, useState } from "react";
import "./commission-details.css";
import { DateInput } from "./date-input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import {
  appointmentCommission, appointmentCommissionBreakdown, commissionLedger, dateLabel, money, monthRange, normalized,
} from "@/features/charm/logic";

export function CommissionDetails({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data, today } = useCharm();
  const { currentMembership } = useAuth();
  const range = monthRange(today);
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [professionalId, setProfessionalId] = useState("all");
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [query, setQuery] = useState("");
  const professional = currentMembership?.role === "professional";
  const people = data.professionals.filter((person) =>
    !professional || Boolean(currentMembership?.professional_id && person.id === currentMembership.professional_id),
  );
  const selected = people.filter((person) => professional || professionalId === "all" || person.id === professionalId);
  const ids = new Set(selected.map((person) => person.id));
  const rows = data.appointments
    .filter((item) => ids.has(item.professionalId) && item.date >= start && item.date <= end &&
      (item.status === "concluido" || (includeUpcoming && ["pendente", "confirmado"].includes(item.status))))
    .map((item) => ({
      item,
      client: data.clients.find((entry) => entry.id === item.clientId)?.name ?? "Cliente",
      person: people.find((entry) => entry.id === item.professionalId)?.name ?? "Profissional",
      breakdown: appointmentCommissionBreakdown(item, data),
      total: appointmentCommission(item, data),
    }))
    .filter((row) => normalized(`${row.client} ${row.person} ${row.breakdown.map((line) => line.serviceName).join(" ")}`).includes(normalized(query.trim())))
    .sort((a, b) => `${b.item.date} ${b.item.time}`.localeCompare(`${a.item.date} ${a.item.time}`));
  const ledger = useMemo(() => selected.reduce((sum, person) => {
    const entry = commissionLedger(data, person.id, start, end);
    return { earned: sum.earned + entry.earned, paid: sum.paid + entry.paid, balance: sum.balance + entry.balance };
  }, { earned: 0, paid: 0, balance: 0 }), [data, start, end, selected]);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="commission-dialog">
      <DialogHeader>
        <DialogTitle>Comissões</DialogTitle>
        <DialogDescription>Veja quanto cada atendimento gerou e o cálculo por serviço.</DialogDescription>
      </DialogHeader>
      <div className="commission-content">
        <div className="commission-filters">
          <label>De <DateInput value={start} onChange={(event) => setStart(event.target.value)} /></label>
          <label>Até <DateInput value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          {!professional && <label>Profissional
            <select value={professionalId} onChange={(event) => setProfessionalId(event.target.value)}>
              <option value="all">Todos</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>}
        </div>
        {start > end && <p role="alert">A data inicial deve ser anterior à final.</p>}
        <div className="commission-totals">
          <div><span>Gerada</span><strong>{money(ledger.earned)}</strong></div>
          <div><span>Repassada</span><strong>{money(ledger.paid)}</strong></div>
          <div><span>Em aberto</span><strong>{money(ledger.balance)}</strong></div>
        </div>
        <div className="commission-list-tools">
          <input aria-label="Pesquisar atendimento" placeholder="Buscar cliente ou serviço" value={query}
            onChange={(event) => setQuery(event.target.value)} />
          <label><input type="checkbox" checked={includeUpcoming}
            onChange={(event) => setIncludeUpcoming(event.target.checked)} /> Incluir previstas</label>
        </div>
        <div className="commission-records">
          {!rows.length && <p className="commission-empty">Nenhum atendimento encontrado neste período.</p>}
          {rows.map(({ item, client, person, breakdown, total }) => {
            const calculated = breakdown.reduce((sum, line) => sum + line.commission, 0);
            const historicalDifference = item.status === "concluido" && Math.abs(total - calculated) >= 0.01;
            return <details className="commission-record" key={item.id}>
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
    </DialogContent>
  </Dialog>;
}
