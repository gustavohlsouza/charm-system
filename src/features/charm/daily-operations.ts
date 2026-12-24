import { conflictingAppointment, minutes, professionalScheduleForDate, localDay } from "./logic";
import { shiftDate } from "./management";
import type { Appointment, CharmData } from "./types";

export function resourceConflict(candidate: Appointment, appointments: Appointment[]) {
  if (!candidate.resourceIds?.length || ["cancelado","faltou"].includes(candidate.status)) return undefined;
  return appointments.find((a) => a.id !== candidate.id && a.date === candidate.date &&
    !["cancelado","faltou"].includes(a.status) && a.resourceIds?.some((id) => candidate.resourceIds?.includes(id)) &&
    minutes(candidate.time) < minutes(a.time)+a.duration && minutes(a.time) < minutes(candidate.time)+candidate.duration);
}
export function recurringAppointments(template: Appointment, first: string, interval: number, count: number,
  data: CharmData, seriesId: string, makeId: () => string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first) || !Number.isInteger(interval) || interval < 1 || interval > 12 || !Number.isInteger(count) || count < 1 || count > 52)
    return { appointments: [], error: "Informe data, intervalo e quantidade válidos." };
  const appointments: Appointment[] = [];
  for (let i = 0; i < count; i++) {
    const next: Appointment = { id: makeId(), seriesId, clientId: template.clientId, professionalId: template.professionalId,
      serviceId: template.serviceId, ...(template.serviceIds ? { serviceIds: [...template.serviceIds] } : {}),
      ...(template.servicePrices ? { servicePrices: [...template.servicePrices] } : {}),
      ...(template.resourceIds ? { resourceIds: [...template.resourceIds] } : {}),
      date: shiftDate(first,i*interval*7), time: template.time, duration: template.duration, price: template.price,
      status: "pendente", notes: template.notes };
    const existing = [...data.appointments,...appointments];
    if (conflictingAppointment(next,existing,data.professionals) || resourceConflict(next,existing))
      return { appointments: [], error: `Conflito em ${next.date} às ${next.time}. Escolha outra data ou ajuste a agenda.` };
    appointments.push(next);
  }
  return { appointments, error: "" };
}
export function actualMinutes(a: Appointment) {
  if (!a.startedAt || !a.endedAt) return null;
  const value = (new Date(a.endedAt).getTime()-new Date(a.startedAt).getTime())/60000;
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}
export function clientPriceHistory(data: CharmData, clientId: string, serviceId: string) {
  return data.appointments.filter((a) => a.clientId === clientId && a.status === "concluido")
    .flatMap((a) => {
      const ids = a.serviceIds?.length ? a.serviceIds : [a.serviceId];
      const index = ids.indexOf(serviceId);
      return index < 0 ? [] : [{ id: a.id, date: a.date, price: a.servicePrices?.[index] ??
        (ids.length === 1 ? a.price : null), total: a.price,
        paid: a.payments?.reduce((s,p) => s+p.amount,0) ?? null, professionalId: a.professionalId }];
    }).sort((a,b) => b.date.localeCompare(a.date));
}
export function waitSuggestions(data: CharmData, day: string) {
  return data.waitingList.filter((w) => !w.preferredDate || w.preferredDate <= day).flatMap((w) => {
    const service = data.services.find((s) => s.id === w.serviceId && s.active);
    if (!service) return [];
    const slots: { professionalId: string; time: string }[] = [];
    for (const p of data.professionals.filter((x) => x.active)) {
      const schedule = professionalScheduleForDate(p,day,true);
      if (!schedule) continue;
      const now = new Date();
      const earliest = day === localDay(now) ? now.getHours()*60+now.getMinutes()+1 : 0;
      for (let m = Math.ceil(Math.max(minutes(schedule.start),earliest)/30)*30;
        m+service.duration <= minutes(schedule.end) && slots.length < 3; m += 30) {
        if (schedule.breakStart && schedule.breakEnd && m < minutes(schedule.breakEnd) && m+service.duration > minutes(schedule.breakStart)) continue;
        const time = `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
        const a: Appointment = { id:"suggestion", clientId:w.clientId, professionalId:p.id, serviceId:service.id,
          date:day, time, duration:service.duration, price:service.price, status:"pendente", notes:"" };
        if (!conflictingAppointment(a,data.appointments,data.professionals)) slots.push({ professionalId:p.id,time });
      }
    }
    return [{ entry:w, service, slots }];
  });
}
