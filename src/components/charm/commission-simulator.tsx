import { useState } from "react";
import { useCharm } from "@/features/charm/store";
import { money, professionalCommissionRate } from "@/features/charm/logic";

export function CommissionSimulator() {
  const { data } = useCharm();
  const [personId, setPersonId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [rate, setRate] = useState("30");
  const [price, setPrice] = useState("");
  const person = data.professionals.find((p) => p.id === personId) ?? data.professionals[0];
  const service = data.services.find((s) => s.id === serviceId) ?? data.services[0];
  if (!person || !service) return null;
  const base = price === "" ? service.price : Math.max(0,Number(price) || 0);
  const current = professionalCommissionRate(person,service.id);
  const proposed = Math.min(100,Math.max(0,Number(rate) || 0));
  return <details className="management-card commission-simulation">
    <summary>Simular comissão por serviço</summary>
    <div className="management-form">
      <label>Profissional<select value={person.id} onChange={(e) => setPersonId(e.target.value)}>
        {data.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Serviço<select value={service.id} onChange={(e) => { setServiceId(e.target.value); setPrice(""); }}>
        {data.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Valor do serviço (R$)<input type="number" min="0" step=".01" value={price === "" ? service.price : price} onChange={(e) => setPrice(e.target.value)} /></label>
      <label>Percentual proposto<input type="number" min="0" max="100" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
    </div>
    <p>Atual · {current}% = {money(base*current/100)}</p>
    <p>Proposto · {proposed}% = {money(base*proposed/100)}</p>
    <p>Esta simulação não altera a comissão cadastrada.</p>
  </details>;
}
