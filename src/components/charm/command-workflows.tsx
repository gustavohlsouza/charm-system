import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { money } from "@/features/charm/logic";
import { refundable, reviewCommandRequest } from "@/features/charm/workflows";
import type { Appointment } from "@/features/charm/types";
import "./operation-studio.css";

export function CommissionSplitEditor({ primary, value, onChange }: {
  primary: string; value: NonNullable<Appointment["commissionSplit"]>;
  onChange: (value: NonNullable<Appointment["commissionSplit"]>) => void;
}) {
  const { data } = useCharm();
  const assistant = value.find((s) => s.professionalId !== primary);
  const set = (id: string, percent: number) => {
    if (!id || !primary) { onChange([]); return; }
    const share = Math.max(0,Math.min(100,percent));
    onChange([{ professionalId: primary, percent: 100-share }, { professionalId: id, percent: share }]);
  };
  return <details className="client-command-summary"><summary>Dividir comissão com auxiliar</summary>
    <div><p>A comissão calculada para o serviço será dividida entre os profissionais.</p>
      <label>Auxiliar<select value={assistant?.professionalId ?? ""} onChange={(e) => set(e.target.value,assistant?.percent ?? 50)}>
        <option value="">Sem divisão</option>{data.professionals.filter((p) => p.active && p.id !== primary).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {assistant && <label>Percentual da comissão do auxiliar<input type="number" min="0" max="100" step=".1" value={assistant.percent}
        onChange={(e) => set(assistant.professionalId,Number(e.target.value))} /></label>}
    </div></details>;
}
export function CommandRequests({ appointment, kind, discount = 0 }: {
  appointment: Appointment; kind: "desconto" | "estorno"; discount?: number;
}) {
  const { update } = useCharm();
  const { session } = useAuth();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const value = kind === "desconto" ? discount : Number(amount.replace(",","."));
    if (!Number.isFinite(value) || value <= 0 || !reason.trim() ||
      (kind === "estorno" && value > refundable(appointment))) {
      setError("Informe um valor válido e o motivo."); return;
    }
    const saved = update((current) => ({ ...current, appointments: current.appointments.map((a) => a.id === appointment.id
      ? { ...a, requests: [...(a.requests ?? []), { id: crypto.randomUUID(), kind, amount: value, reason: reason.trim(),
        status: "pendente", requestedBy: session?.user.email ?? "Sessão local", requestedAt: new Date().toISOString() }] } : a) }),
      "Solicitação enviada à gerência.");
    if (saved) { setAmount(""); setReason(""); setError(""); }
  };
  const requests = (appointment.requests ?? []).filter((r) => r.kind === kind);
  return <details className="client-command-summary"><summary>{kind === "estorno" ? "Solicitar devolução" : "Solicitar aprovação do desconto"}</summary>
    <div>{kind === "estorno" && <><p>Disponível para devolução {money(refundable(appointment))}. Créditos pré-pagos são tratados separadamente.</p>
      <label>Valor<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label></>}
      {kind === "desconto" && <p>Desconto solicitado {money(discount)}.</p>}
      <label>Motivo<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <Button type="button" onClick={submit}>Enviar à gerência</Button>
      {error && <p role="alert">{error}</p>}
      {requests.map((r) => <p key={r.id}>{money(r.amount)} · {r.status} · {r.reason}</p>)}
    </div></details>;
}
export function ApprovalCenter() {
  const { data, update, confirm } = useCharm();
  const { session } = useAuth();
  const requests = data.appointments.flatMap((a) => (a.requests ?? []).map((r) => ({ a, r })))
    .sort((a,b) => b.r.requestedAt.localeCompare(a.r.requestedAt));
  const review = (appointmentId: string, requestId: string, approve: boolean, refund: boolean) => confirm({
    title: approve ? refund ? "Registrar devolução efetuada?" : "Aprovar desconto?" : "Recusar solicitação?",
    description: refund && approve
      ? "Confirme somente após devolver o valor ao cliente. Será criada uma despesa e a comissão será reduzida proporcionalmente. Repasses já pagos precisam de conferência manual."
      : "A decisão ficará registrada na comanda.",
    action: approve ? "Confirmar" : "Recusar",
    onConfirm: () => { update((current) => reviewCommandRequest(current,appointmentId,requestId,approve,
      session?.user.email ?? "Gerência",new Date().toISOString()),"Solicitação revisada."); },
  });
  return <section className="charm-studio"><header><h2>Aprovações e devoluções</h2><p>Descontos acima de 15% e estornos aguardam revisão da gerência.</p></header>
    <div className="studio-list">{requests.map(({a,r}) => <div key={r.id}><span>{r.kind} · {data.clients.find((c) => c.id === a.clientId)?.name ?? "Cliente"}
      <small>{a.date} · {r.reason} · {r.requestedBy} · {r.status}</small>
      {r.commissionAdjustment !== undefined && <small>Ajuste de comissão {money(r.commissionAdjustment)}</small>}</span><b>{money(r.amount)}</b>
      {r.status === "pendente" && <><Button type="button" size="sm" onClick={() => review(a.id,r.id,true,r.kind === "estorno")}>Aprovar</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => review(a.id,r.id,false,false)}>Recusar</Button></>}</div>)}
      {!requests.length && <p>Nenhuma solicitação registrada.</p>}</div>
  </section>;
}
