import type { Appointment, CharmData, DailyClosing, ManagementData } from "./types";
import { appointmentCommission, appointmentServiceIds, localDay, minutes, parseDay, professionalAvailableMinutes } from "./logic";

export const emptyManagement = (): ManagementData => ({ monthlyGoal: 0, professionalGoals: {}, plans: [], closings: [] });
export const shiftDate = (day: string, n: number) => {
  const d = parseDay(day); d.setDate(d.getDate() + n); return localDay(d);
};
export function nextMonth(day: string) {
  const d = parseDay(day);
  const last = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate();
  return localDay(new Date(d.getFullYear(), d.getMonth()+1, Math.min(d.getDate(),last), 12));
}
export function priorMonthToDate(day: string) {
  const d = parseDay(day);
  const first = new Date(d.getFullYear(), d.getMonth() - 1, 1, 12);
  const last = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
  return { start: localDay(first), end: localDay(new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last), 12)) };
}
export function outstanding(item: Appointment, data: CharmData) {
  if (item.status !== "concluido") return 0;
  const paid = item.payments !== undefined ? item.payments.reduce((s,p) => s + p.amount, 0)
    : data.transactions.filter((t) => t.appointmentId === item.id)
      .reduce((s,t) => s + (t.type === "entrada" ? t.amount : -t.amount), 0);
  return Math.max(0, Math.round((item.price - paid) * 100) / 100);
}
export function closingSnapshot(data: CharmData, day: string, actor: string, id: string, savedAt: string): DailyClosing {
  const transactions = data.transactions.filter((t) => t.date === day);
  const appointments = data.appointments.filter((a) => a.date === day && a.status === "concluido");
  const payments: Record<string, number> = {};
  for (const t of transactions.filter((t) => t.type === "entrada")) {
    const method = t.payment || "Não informado";
    payments[method] = (payments[method] ?? 0) + t.amount;
  }
  return { id, date: day, actor, savedAt, payments,
    income: transactions.filter((t) => t.type === "entrada").reduce((s,t) => s+t.amount,0),
    expenses: transactions.filter((t) => t.type === "despesa").reduce((s,t) => s+t.amount,0),
    commissions: appointments.reduce((s,a) => s+appointmentCommission(a,data),0),
    pending: appointments.reduce((s,a) => s+outstanding(a,data),0),
    discounts: appointments.reduce((s,a) => s+(a.discount ?? 0),0), completed: appointments.length };
}
export function managementMetrics(data: CharmData, today: string) {
  const start = today.slice(0,7) + "-01";
  const previous = priorMonthToDate(today);
  const inRange = (date: string) => date >= start && date <= today;
  const completed = data.appointments.filter((a) => a.status === "concluido" && inRange(a.date));
  const income = data.transactions.filter((t) => t.type === "entrada" && inRange(t.date)).reduce((s,t) => s+t.amount,0);
  const expenses = data.transactions.filter((t) => t.type === "despesa" && inRange(t.date)).reduce((s,t) => s+t.amount,0);
  const previousIncome = data.transactions.filter((t) => t.type === "entrada" && t.date >= previous.start && t.date <= previous.end).reduce((s,t) => s+t.amount,0);
  const clientDays = new Map<string, Set<string>>();
  for (const a of data.appointments.filter((a) => a.status === "concluido" && a.date <= today)) {
    const days = clientDays.get(a.clientId) ?? new Set<string>(); days.add(a.date); clientDays.set(a.clientId,days);
  }
  const activeClients = new Set(completed.map((a) => a.clientId));
  const newClients = [...activeClients].filter((id) => [...(clientDays.get(id) ?? [])].sort()[0]! >= start).length;
  const returning = activeClients.size - newClients;
  const overdueClients = data.clients.flatMap((client) => {
    const days = [...(clientDays.get(client.id) ?? [])].sort();
    const last = days.at(-1);
    return last && days.length >= 2 && last <= shiftDate(today,-45) ? [{ client, last }] : [];
  });
  const services = data.services.map((service) => ({ name: service.name,
    count: completed.filter((a) => appointmentServiceIds(a).includes(service.id)).length }))
    .filter((s) => s.count).sort((a,b) => b.count-a.count);
  const professionals = data.professionals.map((person) => {
    const appointments = completed.filter((a) => a.professionalId === person.id);
    const revenue = appointments.reduce((s,a) => s+a.price,0);
    const commission = appointments.reduce((s,a) => s+appointmentCommission(a,data),0);
    const paid = data.commissionPayments.filter((p) => p.professionalId === person.id).reduce((s,p) => s+p.amount,0);
    const earned = data.appointments.filter((a) => a.professionalId === person.id && a.status === "concluido").reduce((s,a) => s+appointmentCommission(a,data),0);
    const available = professionalAvailableMinutes(person,today);
    const booked = data.appointments.filter((a) => a.professionalId === person.id && a.date === today && !["cancelado","faltou"].includes(a.status)).reduce((s,a) => s+a.duration,0);
    const tomorrow = shiftDate(today,1);
    const tomorrowBooked = data.appointments.filter((a) => a.professionalId === person.id && a.date === tomorrow && !["cancelado","faltou"].includes(a.status)).reduce((s,a) => s+a.duration,0);
    const tomorrowAvailable = professionalAvailableMinutes(person,tomorrow);
    return { person, revenue, commission, count: appointments.length, balance: Math.max(0,earned-paid),
      occupancy: person.availability && available ? Math.min(100,booked/available*100) : null,
      freeTomorrow: person.availability ? Math.max(0,tomorrowAvailable-tomorrowBooked) : null };
  }).sort((a,b) => b.revenue-a.revenue);
  const pending = data.appointments.reduce((s,a) => s+outstanding(a,data),0);
  const chart = Array.from({length: 14}, (_,i) => {
    const date = shiftDate(today,i-13);
    return { date, income: data.transactions.filter((t) => t.date === date && t.type === "entrada").reduce((s,t) => s+t.amount,0) };
  });
  const hours = Array.from({length:24}, (_,hour) => ({ hour, count: completed.filter((a) => Math.floor(minutes(a.time)/60) === hour).length }))
    .filter((h) => h.count).sort((a,b) => b.count-a.count);
  return { start, income, expenses, previousIncome, completed, newClients, returning, overdueClients, services,
    professionals, pending, chart, hours, average: activeClients.size ? completed.reduce((s,a) => s+a.price,0)/activeClients.size : 0 };
}
