import { appointmentServiceIds } from "./logic";
import { shiftDate } from "./management";
import type { Appointment, CharmData, Client, Salon, Service } from "./types";

export function suggestedReturnDays(service: Service) {
  if (service.returnDays) return service.returnDays;
  const name = service.name.toLocaleLowerCase("pt-BR");
  if (/manuten|alongamento|gel|cílios|cilios|lash/.test(name)) return 21;
  if (/manicure|pedicure|esmaltação|esmal­tacao/.test(name)) return 14;
  if (/sobrancelha|brow|depilação|depilacao/.test(name)) return 30;
  if (/coloração|coloracao|raiz|corte|escova|hidratação|hidratacao/.test(name)) return 45;
  return 0;
}
export function returnSuggestions(data: CharmData, today: string) {
  const latest = new Map<string, { clientId: string; serviceId: string; date: string }>();
  for (const a of data.appointments.filter((x) => x.status === "concluido" && x.date <= today)) {
    for (const serviceId of appointmentServiceIds(a)) {
      const key = a.clientId + ":" + serviceId;
      if (!latest.has(key) || latest.get(key)!.date < a.date) latest.set(key,{ clientId: a.clientId, serviceId, date: a.date });
    }
  }
  return [...latest.values()].flatMap((v) => {
    const service = data.services.find((s) => s.id === v.serviceId && s.active);
    const client = data.clients.find((c) => c.id === v.clientId);
    const days = service && suggestedReturnDays(service);
    if (!service || !client || !days) return [];
    const due = shiftDate(v.date,days);
    const booked = data.appointments.some((a) => a.clientId === v.clientId && a.date >= today &&
      ["pendente","confirmado"].includes(a.status) && appointmentServiceIds(a).includes(v.serviceId));
    return due <= shiftDate(today,7) && !booked ? [{ client, service, last: v.date, due }] : [];
  }).sort((a,b) => a.due.localeCompare(b.due));
}
export function stockForecast(data: CharmData, today: string, leadDays = 7) {
  const start = shiftDate(today,-29);
  return data.products.map((product) => {
    const used = data.stockMovements.filter((m) => m.productId === product.id && m.type === "saida" &&
      m.date >= start && m.date <= today).reduce((s,m) => s+m.quantity,0);
    const daily = used / 30;
    const target = Math.max(product.minimum, daily * leadDays + product.minimum);
    return { product, used, daily, daysLeft: daily > 0 ? product.quantity/daily : null,
      reorder: Math.max(0,Math.ceil(target-product.quantity)) };
  }).filter((r) => r.reorder > 0).sort((a,b) => b.reorder-a.reorder);
}
export function campaignLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g,"");
  const national = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
  return national.length >= 10 ? `https://wa.me/55${national}?text=${encodeURIComponent(message)}` : "";
}
export function confirmationRequest(client: Client, salon: Salon, appointment: Appointment) {
  const reply = campaignLink(salon.phone,`Confirmo meu horário em ${appointment.date.split("-").reverse().join("/")} às ${appointment.time}. Nome: ${client.name}.`);
  const change = campaignLink(salon.phone,`Gostaria de alterar meu horário de ${appointment.date.split("-").reverse().join("/")} às ${appointment.time}. Nome: ${client.name}.`);
  return campaignLink(client.phone,`Olá, ${client.name}! Seu horário no ${salon.name} está marcado para ${appointment.date.split("-").reverse().join("/")} às ${appointment.time}.` +
    (reply && change ? `\nConfirmar presença: ${reply}\nSolicitar alteração: ${change}` : "\nResponda para confirmar ou solicitar alteração."));
}
export function clientSegments(data: CharmData, today: string) {
  return data.clients.map((client) => {
    const days = [...new Set(data.appointments.filter((a) => a.clientId === client.id && a.status === "concluido" &&
      a.date <= today).map((a) => a.date))].sort();
    const last = days.at(-1) ?? "";
    return { client, last, visits: days.length,
      birthday: Boolean(client.birthday && client.birthday.slice(5,7) === today.slice(5,7)),
      recurring: days.length >= 3, inactive: Boolean(last && last <= shiftDate(today,-45)) };
  });
}
export function dailyReceipts(data: CharmData, date: string, method: string) {
  return Math.round(data.transactions.filter((t) => t.type === "entrada" && t.date === date && t.payment === method)
    .reduce((s,t) => s+t.amount,0)*100)/100;
}
