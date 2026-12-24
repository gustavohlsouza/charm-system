import { appointmentCommission, appointmentCommissionBreakdown, appointmentServiceIds, minutes, professionalScheduleForDate } from "./logic";
import { outstanding, shiftDate, priorMonthToDate } from "./management";
import { commissionShare, roundMoney } from "./workflows";
import { emptyCommerce } from "./commerce";
import { emptyManagement } from "./management";
import type { Appointment, CharmData, LoyaltyProgram, Professional } from "./types";

export const defaultLoyalty = (): LoyaltyProgram => ({
  pointsPerTenReais: 1, cashbackPercent: 5, pointsForVoucher: 100, voucherValue: 10, awards: [],
});
export function paidEligible(a: Appointment, data: CharmData) {
  if (a.status !== "concluido") return 0;
  const paid = a.payments !== undefined
    ? a.payments.filter((p) => !p.method.startsWith("Crédito pré-pago")).reduce((s,p) => s+p.amount,0)
    : data.transactions.filter((t) => t.appointmentId === a.id && t.type === "entrada").reduce((s,t) => s+t.amount,0);
  const refunds = (a.requests ?? []).filter((r) => r.kind === "estorno" && r.status === "aprovado").reduce((s,r) => s+r.amount,0);
  return Math.max(0,roundMoney(Math.min(a.price,paid)-refunds));
}
export function loyaltyBalancePoints(data: CharmData, clientId: string, program: LoyaltyProgram) {
  const earned = data.appointments.filter((a) => a.clientId === clientId)
    .reduce((s,a) => s+Math.floor(paidEligible(a,data)/10*program.pointsPerTenReais),0);
  const spent = program.awards.filter((a) => a.clientId === clientId && a.kind === "pontos").reduce((s,a) => s+a.points,0);
  return Math.max(0,earned-spent);
}
export function issueLoyalty(data: CharmData, clientId: string, kind: "cashback" | "pontos",
  day: string, id: string, appointmentId?: string): CharmData {
  const management = data.management ?? emptyManagement();
  const program = management.loyalty ?? defaultLoyalty();
  if (!data.clients.some((c) => c.id === clientId)) return data;
  let amount = 0, points = 0;
  if (kind === "cashback") {
    const a = data.appointments.find((item) => item.id === appointmentId && item.clientId === clientId);
    if (!a || program.awards.some((w) => w.kind === "cashback" && w.appointmentId === a.id)) return data;
    amount = roundMoney(paidEligible(a,data)*program.cashbackPercent/100);
  } else {
    points = program.pointsForVoucher;
    if (points <= 0 || loyaltyBalancePoints(data,clientId,program) < points) return data;
    amount = program.voucherValue;
  }
  if (!Number.isFinite(amount) || amount <= 0) return data;
  const commerce = management.commerce ?? emptyCommerce();
  return { ...data, management: { ...management, loyalty: { ...program, awards: [...program.awards, {
    id, clientId, kind, amount, points, date: day, saleId: id, ...(appointmentId ? { appointmentId } : {}),
  }] }, commerce: { ...commerce, sales: [...commerce.sales, {
    id, clientId, kind: "vale", label: kind === "cashback" ? "Cashback" : "Recompensa por pontos",
    units: amount, amount, date: day,
  }] } } };
}
function unionMinutes(intervals: [number,number][]) {
  let end = -1, sum = 0;
  for (const [start,stop] of intervals.sort((a,b) => a[0]-b[0])) {
    sum += Math.max(0,stop-Math.max(start,end)); end = Math.max(end,stop);
  }
  return sum;
}
function capacityFor(person: Professional, day: string, appointments: Appointment[]) {
  const schedule = professionalScheduleForDate(person,day,true);
  if (!schedule) return { capacity: 0, occupied: 0 };
  const start = minutes(schedule.start), end = minutes(schedule.end);
  const pauseStart = schedule.breakStart ? Math.max(start,Math.min(end,minutes(schedule.breakStart))) : end;
  const pauseEnd = schedule.breakEnd ? Math.max(pauseStart,Math.min(end,minutes(schedule.breakEnd))) : pauseStart;
  const windows: [number,number][] = [[start,pauseStart],[pauseEnd,end]];
  const items = appointments;
  const occupied = windows.reduce((s,[lo,hi]) => s+unionMinutes(items.map((a) =>
    [Math.max(lo,minutes(a.time)),Math.min(hi,minutes(a.time)+a.duration)] as [number,number])
    .filter(([a,b]) => b > a)),0);
  return { capacity: windows.reduce((s,[a,b]) => s+Math.max(0,b-a),0), occupied };
}
export function executiveMetrics(data: CharmData, start: string, end: string) {
  const appointments = data.appointments.filter((a) => a.date >= start && a.date <= end && a.status === "concluido");
  const transactions = data.transactions.filter((t) => t.date >= start && t.date <= end);
  const income = transactions.filter((t) => t.type === "entrada").reduce((s,t) => s+t.amount,0);
  const expenses = transactions.filter((t) => t.type === "despesa").reduce((s,t) => s+t.amount,0);
  const days: string[] = [];
  for (let d = start; d <= end && days.length < 366; d = shiftDate(d,1)) days.push(d);
  const byPersonDay = new Map<string,Appointment[]>();
  for (const a of appointments) {
    const key = a.professionalId+":"+a.date;
    const list = byPersonDay.get(key) ?? []; list.push(a); byPersonDay.set(key,list);
  }
  const lines = appointments.flatMap((a) => appointmentCommissionBreakdown(a,data).map((line) => {
    const service = data.services.find((s) => s.id === line.serviceId);
    const usage = service?.productUsage ?? [];
    const material = usage.reduce((s,u) => s+u.quantity*(data.products.find((p) => p.id === u.productId)?.cost ?? 0),0);
    return { ...line, material, contribution: line.adjustedValue-line.commission-material,
      missingCost: !service || usage.some((u) => !data.products.find((p) => p.id === u.productId)) };
  }));
  const professionals = data.professionals.map((p) => {
    const own = appointments.filter((a) => a.professionalId === p.id);
    const slots = days.map((d) => capacityFor(p,d,byPersonDay.get(p.id+":"+d) ?? []));
    const capacity = slots.reduce((s,d) => s+d.capacity,0);
    const occupied = slots.reduce((s,d) => s+d.occupied,0);
    const revenue = own.reduce((s,a) => s+a.price,0);
    const commission = appointments.reduce((s,a) => s+appointmentCommission(a,data)*commissionShare(a,p.id)/100,0);
    return { person: p, count: own.length, revenue, commission, capacity, occupied,
      occupancy: capacity ? occupied/capacity*100 : null, ticket: own.length ? revenue/own.length : 0 };
  });
  return { income, expenses, balance: income-expenses, count: appointments.length, professionals, lines,
    contribution: lines.reduce((s,l) => s+l.contribution,0), material: lines.reduce((s,l) => s+l.material,0),
    commission: lines.reduce((s,l) => s+l.commission,0),
    clients: new Set(appointments.map((a) => a.clientId)).size,
    ticket: appointments.length ? appointments.reduce((s,a) => s+a.price,0)/appointments.length : 0 };
}
export function financialForecast(data: CharmData, start: string, end: string) {
  const booked = data.appointments.filter((a) => a.date >= start && a.date <= end && ["pendente","confirmado"].includes(a.status))
    .reduce((s,a) => s+Math.max(0,a.price-(a.payments ?? []).reduce((n,p) => n+p.amount,0)),0);
  const plans = (data.management?.plans ?? []).filter((p) => p.status === "aberto" && p.dueDate >= start && p.dueDate <= end);
  const receivable = plans.filter((p) => p.type === "receber").reduce((s,p) => s+p.amount,0);
  const payable = plans.filter((p) => p.type === "pagar").reduce((s,p) => s+p.amount,0);
  const debt = data.appointments.reduce((s,a) => s+outstanding(a,data),0);
  return { booked, receivable, payable, debt, net: booked+receivable-payable };
}
export function dailyBrief(data: CharmData, today: string) {
  const prior = priorMonthToDate(today);
  const start = today.slice(0,7)+"-01";
  const income = (from: string, to: string) => data.transactions.filter((t) => t.type === "entrada" && t.date >= from && t.date <= to)
    .reduce((s,t) => s+t.amount,0);
  const current = income(start,today), previous = income(prior.start,prior.end);
  const upcoming = data.appointments.filter((a) => a.date === today && ["pendente","confirmado"].includes(a.status));
  const unconfirmed = upcoming.filter((a) => a.status === "pendente").length;
  const overdue = data.appointments.filter((a) => a.date < today && ["pendente","confirmado"].includes(a.status)).length;
  const low = data.products.filter((p) => p.quantity <= p.minimum).length;
  return { current, previous, variation: previous ? (current-previous)/previous*100 : null,
    upcoming: upcoming.length, unconfirmed, overdue, low };
}
export function serviceTotals(lines: ReturnType<typeof executiveMetrics>["lines"]) {
  const totals = new Map<string,{ name: string; count: number; revenue: number; material: number; commission: number; contribution: number; missingCost: boolean }>();
  for (const l of lines) {
    const row = totals.get(l.serviceId) ?? { name: l.serviceName, count: 0, revenue: 0, material: 0, commission: 0, contribution: 0, missingCost: false };
    row.count++; row.revenue += l.adjustedValue; row.material += l.material; row.commission += l.commission;
    row.contribution += l.contribution; row.missingCost ||= l.missingCost; totals.set(l.serviceId,row);
  }
  return [...totals.values()].sort((a,b) => b.contribution-a.contribution);
}
