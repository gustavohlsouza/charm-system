import type { Appointment, CharmData } from "@/features/charm/types";

export type ActivityKind = "created" | "completed" | "changed" | "cancelled" | "reminder" | "workspace";
export interface ActivityNotice {
  id: string;
  appointmentId: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  createdAt: string;
  read: boolean;
}

const formatNoticeMoney = (value: number) => new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL",
}).format(value);

export function visibleAppointments(data: CharmData, role: string, professionalId: string | null) {
  if (role === "professional") {
    return data.appointments.filter((item) => Boolean(professionalId) && item.professionalId === professionalId);
  }
  return data.appointments;
}

export function appointmentNotices(
  previous: Map<string, Appointment>,
  appointments: Appointment[],
  data: CharmData,
  now = new Date(),
): ActivityNotice[] {
  const notices: ActivityNotice[] = [];
  for (const item of appointments) {
    const before = previous.get(item.id);
    let kind: ActivityKind | undefined;
    let title = "";
    if (!before) {
      kind = item.status === "concluido" ? "completed" : "created";
      title = kind === "completed" ? "Comanda finalizada" : "Novo agendamento";
    } else if (before.status !== item.status && item.status === "concluido") {
      kind = "completed";
      title = "Comanda finalizada";
    } else if (before.status !== item.status && ["cancelado", "faltou"].includes(item.status)) {
      kind = "cancelled";
      title = item.status === "faltou" ? "Cliente faltou" : "Agendamento cancelado";
    } else if (before.date !== item.date || before.time !== item.time ||
      before.professionalId !== item.professionalId || before.status !== item.status ||
      JSON.stringify([before.serviceId, before.serviceIds, before.servicePrices, before.products, before.price,
        before.discount, before.surcharge, before.payments, before.notes, before.duration]) !==
      JSON.stringify([item.serviceId, item.serviceIds, item.servicePrices, item.products, item.price,
        item.discount, item.surcharge, item.payments, item.notes, item.duration])) {
      kind = "changed";
      title = "Agendamento atualizado";
    }
    if (kind) notices.push(makeNotice(item, data, kind, title, now));
    const minutesUntil = (new Date(`${item.date}T${item.time}`).getTime() - now.getTime()) / 60_000;
    if (["pendente", "confirmado"].includes(item.status) && minutesUntil > 0 && minutesUntil <= 15) {
      notices.push(makeNotice(item, data, "reminder", "Atendimento em breve", now));
    }
  }
  return notices;
}

function makeNotice(item: Appointment, data: CharmData, kind: ActivityKind, title: string, now: Date): ActivityNotice {
  const client = data.clients.find((entry) => entry.id === item.clientId)?.name ?? "Cliente";
  const professional = data.professionals.find((entry) => entry.id === item.professionalId)?.name ?? "Profissional";
  const date = item.date.split("-").reverse().join("/");
  const total = Math.max(0, item.price);
  const paid = (item.payments ?? []).reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  const balance = Math.max(0, total - paid);
  const serviceNames = (item.serviceIds ?? [item.serviceId])
    .map((id) => data.services.find((service) => service.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const serviceSummary = serviceNames.slice(0, 2).join(" + ");
  const paymentSummary = `Recebido ${formatNoticeMoney(paid)} de ${formatNoticeMoney(total)}${balance > 0.01 ? ` · Em aberto ${formatNoticeMoney(balance)}` : ""}`;
  if (kind === "completed") title = total > 0 && balance <= 0.01 ? "Pagamento concluído" : "Comanda finalizada";
  const revision = kind === "changed" ? JSON.stringify([item.serviceIds, item.servicePrices, item.products, item.price,
    item.discount, item.surcharge, item.payments, item.notes, item.duration, item.professionalId]) : "";
  let hash = 0;
  for (const char of revision) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return {
    id: `${item.id}:${kind}:${item.date}:${item.time}:${item.status}:${hash}`,
    appointmentId: item.id,
    kind,
    title,
    detail: kind === "completed"
      ? `${client} · ${professional} · ${date} às ${item.time} · ${paymentSummary}`
      : kind === "created"
        ? `${client} · ${professional} · ${serviceSummary || "Serviço"} · ${date} às ${item.time} · ${formatNoticeMoney(total)}`
        : `${client} · ${professional} · ${date} às ${item.time}${kind === "changed" ? ` · Total ${formatNoticeMoney(total)} · Recebido ${formatNoticeMoney(paid)}` : ""}`,
    createdAt: now.toISOString(),
    read: false,
  };
}
