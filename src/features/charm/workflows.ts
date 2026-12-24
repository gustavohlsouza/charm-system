import type { Appointment, CharmData, CommandRequest } from "./types";
import { appointmentCommissionBreakdown, localDay } from "./logic";

export const roundMoney = (n: number) => Math.round(n*100)/100;
export function servicePrice(data: CharmData, professionalId: string, serviceId: string) {
  return data.professionals.find((p) => p.id === professionalId)?.priceByService?.[serviceId]
    ?? data.services.find((s) => s.id === serviceId)?.price ?? 0;
}
export function commissionShare(appointment: Appointment, professionalId: string) {
  return appointment.commissionSplit?.length
    ? appointment.commissionSplit.find((p) => p.professionalId === professionalId)?.percent ?? 0
    : appointment.professionalId === professionalId ? 100 : 0;
}
export function refundable(appointment: Appointment) {
  const paid = (appointment.payments ?? []).filter((p) => !p.method.startsWith("Crédito pré-pago"))
    .reduce((s,p) => s+p.amount,0);
  const refunded = (appointment.requests ?? []).filter((r) => r.kind === "estorno" && r.status === "aprovado")
    .reduce((s,r) => s+r.amount,0);
  return Math.max(0,roundMoney(paid-refunded));
}
export function reviewCommandRequest(data: CharmData, appointmentId: string, requestId: string,
  approve: boolean, actor: string, stamp: string): CharmData {
  const appointment = data.appointments.find((a) => a.id === appointmentId);
  const request = appointment?.requests?.find((r) => r.id === requestId);
  if (!appointment || !request || request.status !== "pendente") return data;
  if (approve && request.kind === "desconto" && ["concluido","cancelado","faltou"].includes(appointment.status)) return data;
  if (approve && request.kind === "estorno" && (appointment.status !== "concluido" || request.amount > refundable(appointment))) return data;
  let adjustment = 0;
  let updated = appointment;
  if (approve && request.kind === "estorno") {
    const lines = appointmentCommissionBreakdown(appointment,data);
    const total = lines.reduce((s,l) => s+l.commission,0);
    const previousRefund = (appointment.requests ?? []).filter((r) => r.kind === "estorno" && r.status === "aprovado")
      .reduce((s,r) => s+r.amount,0);
    const remaining = Math.max(0, appointment.price-previousRefund);
    const factor = remaining > 0 ? Math.max(0,1-request.amount/remaining) : 0;
    const nextLines = lines.map((l) => ({ ...l, commission: roundMoney(l.commission*factor) }));
    const nextTotal = roundMoney(nextLines.reduce((s,l) => s+l.commission,0));
    adjustment = Math.max(0,roundMoney(total-nextTotal));
    updated = { ...appointment, commissionLines: nextLines, commissionAmount: nextTotal };
  }
  const reviewed: CommandRequest = { ...request, status: approve ? "aprovado" : "recusado",
    reviewedBy: actor, reviewedAt: stamp, ...(adjustment > 0 ? { commissionAdjustment: adjustment } : {}) };
  updated = { ...updated, requests: (updated.requests ?? []).map((r) => r.id === requestId ? reviewed : r) };
  return { ...data, appointments: data.appointments.map((a) => a.id === appointmentId ? updated : a),
    transactions: approve && request.kind === "estorno" ? [...data.transactions, {
      id: "refund-"+request.id, type: "despesa", description: "Estorno de comanda · "+request.reason,
      category: "Estornos", amount: request.amount, date: localDay(new Date(stamp)), payment: "Estorno", appointmentId,
    }] : data.transactions };
}
export function needsDiscountApproval(data: CharmData, gross: number, discount: number, appointmentId?: string) {
  const limit = data.management?.discountApprovalPercent ?? 15;
  if (gross <= 0 || discount/gross*100 <= limit) return false;
  return !data.appointments.find((a) => a.id === appointmentId)?.requests?.some((r) =>
    r.kind === "desconto" && r.status === "aprovado" && Math.abs(r.amount-discount) < .005);
}
