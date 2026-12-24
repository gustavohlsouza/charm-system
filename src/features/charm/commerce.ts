import type { Appointment, CharmData, CommerceData, PrepaidSale } from "./types";
import { appointmentServiceIds } from "./logic";

export const emptyCommerce = (): CommerceData => ({ sales: [], uses: [], rewards: [] });
export const cents = (value: number) => Math.round(value * 100) / 100;
export function saleBalance(sale: PrepaidSale, commerce: CommerceData) {
  return Math.max(0, cents(sale.units - commerce.uses.filter((u) => u.saleId === sale.id)
    .reduce((sum, use) => sum + use.units, 0)));
}
export function clientVisits(data: CharmData, clientId: string) {
  return new Set(data.appointments.filter((a) => a.clientId === clientId && a.status === "concluido")
    .map((a) => a.date)).size;
}
export function loyaltyBalance(data: CharmData, clientId: string) {
  return Math.max(0, clientVisits(data, clientId) - (data.management?.commerce?.rewards ?? [])
    .filter((r) => r.clientId === clientId).reduce((sum, r) => sum + r.visits, 0));
}
export function creditQuote(sale: PrepaidSale, commerce: CommerceData, appointment: Appointment, data: CharmData) {
  if (sale.expiresAt && appointment.date > sale.expiresAt) return null;
  if (appointment.clientId !== sale.clientId || ["concluido", "cancelado", "faltou"].includes(appointment.status)) return null;
  if (commerce.uses.some((u) => u.saleId === sale.id && u.appointmentId === appointment.id)) return null;
  const due = cents(appointment.price - (appointment.payments ?? []).reduce((s, p) => s + p.amount, 0));
  const balance = saleBalance(sale, commerce);
  if (due <= 0 || balance <= 0) return null;
  if (sale.kind === "vale") {
    const amount = cents(Math.min(due, balance));
    return amount > 0 ? { units: amount, amount } : null;
  }
  if (commerce.uses.some((u) => u.appointmentId === appointment.id &&
    commerce.sales.find((s) => s.id === u.saleId)?.kind === "pacote")) return null;
  const ids = appointmentServiceIds(appointment);
  const index = ids.findIndex((id) => id === sale.serviceId);
  if (index < 0 || balance < 1) return null;
  const price = appointment.servicePrices?.[index] ?? data.services.find((s) => s.id === sale.serviceId)?.price ?? 0;
  const amount = cents(Math.min(due, price));
  return amount > 0 ? { units: 1, amount } : null;
}
