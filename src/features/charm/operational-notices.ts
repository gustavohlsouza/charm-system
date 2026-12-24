import type { CharmData } from "./types";
import type { ActivityNotice } from "./activity-notifications";
import { commissionLedger, minutes, weekRange } from "./logic";
import { shiftDate } from "./management";

export function operationalNotices(data: CharmData, today: string, role: string, permissions: Record<string, boolean>, now = new Date()): ActivityNotice[] {
  if (role !== "manager") return [];
  const notices: ActivityNotice[] = [];
  const add = (key: string, title: string, detail: string) => notices.push({
    id: `operation:${today}:${key}`, appointmentId: "", kind: "workspace", title, detail, createdAt: now.toISOString(), read: false,
  });
  const late = data.appointments.filter((a) => a.date === today && ["pendente","confirmado"].includes(a.status) &&
    minutes(a.time) + 15 < now.getHours()*60 + now.getMinutes());
  if (permissions['agenda'] && late.length) add("late", "Atendimentos atrasados", `${late.length} agendamento(s) passaram do horário há mais de 15 minutos.`);
  const stock = data.products.filter((p) => p.quantity <= p.minimum);
  if (permissions['inventory'] && stock.length) add("stock", "Estoque abaixo do mínimo", `${stock.length} produto(s) precisam de atenção.`);
  const due = (data.management?.plans ?? []).filter((p) => p.status === "aberto" && p.dueDate <= today);
  if (due.length) add("due", "Contas vencidas ou para hoje", `${due.length} conta(s) aguardam quitação.`);
  const previous = weekRange(shiftDate(today, -7));
  const unpaid = data.professionals.reduce((s,p) => s + commissionLedger(data,p.id,previous.start,previous.end).balance, 0);
  if (permissions['finance'] && unpaid > 0) add("weekly", "Repasse semanal pendente", "Confira os saldos da semana anterior em Comissões.");
  return notices;
}

export function bonusNotices(previous: CharmData, current: CharmData): ActivityNotice[] {
  const old = new Set((previous.professionalBonuses ?? []).map((b) => b.id));
  return (current.professionalBonuses ?? []).filter((b) => !old.has(b.id)).map((b) => ({
    id: `bonus:${b.id}`, appointmentId: "", kind: "workspace", title: "Bônus registrado",
    detail: `${b.reason} · ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(b.amount)}`,
    createdAt: b.createdAt, read: false,
  }));
}
