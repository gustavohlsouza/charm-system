import type { Appointment, CharmData, Color, Status, Transaction } from "./types";
export const statusLabels: Record<Status, string> = {
  pendente: "Pendente",
  confirmado: "Confirmado",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
export const colorLabels: Record<Color, string> = {
  terracotta: "Terracota",
  sage: "Verde suave",
  rose: "Rosa",
  gold: "Dourado",
  blue: "Azul",
};
export const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
export const localDay = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const parseDay = (day: string) => new Date(`${day}T12:00:00`);
export const dateLabel = (day: string, options?: Intl.DateTimeFormatOptions) =>
  parseDay(day).toLocaleDateString(
    "pt-BR",
    options ?? { day: "2-digit", month: "2-digit", year: "numeric" },
  );
export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
export const minutes = (time: string) => {
  const [hours = "0", mins = "0"] = time.split(":");
  return Number(hours) * 60 + Number(mins);
};
export function conflictingAppointment(candidate: Appointment, appointments: Appointment[]) {
  if (candidate.status === "cancelado") return undefined;
  return appointments.find(
    (other) =>
      other.id !== candidate.id &&
      other.status !== "cancelado" &&
      other.date === candidate.date &&
      other.professionalId === candidate.professionalId &&
      minutes(candidate.time) < minutes(other.time) + other.duration &&
      minutes(other.time) < minutes(candidate.time) + candidate.duration,
  );
}
export function completeAppointment(data: CharmData, id: string, createIncome: boolean): CharmData {
  const appointment = data.appointments.find((item) => item.id === id);
  if (!appointment) return data;
  const alreadyExists = data.transactions.some((item) => item.appointmentId === id);
  const client = data.clients.find((item) => item.id === appointment.clientId);
  const service = data.services.find((item) => item.id === appointment.serviceId);
  const income: Transaction = {
    id: `income-${id}`,
    type: "entrada",
    description: `${service?.name ?? "Atendimento"} · ${client?.name ?? "Cliente"}`,
    category: "Serviços",
    amount: appointment.price,
    date: appointment.date,
    payment: "Não informado",
    appointmentId: id,
  };
  return {
    ...data,
    appointments: data.appointments.map((item) =>
      item.id === id ? { ...item, status: "concluido" } : item,
    ),
    transactions:
      createIncome && !alreadyExists ? [...data.transactions, income] : data.transactions,
  };
}
export function periodTotals(data: CharmData, start: string, end: string) {
  const transactions = data.transactions.filter((item) => item.date >= start && item.date <= end);
  const income = transactions
    .filter((item) => item.type === "entrada")
    .reduce((sum, item) => sum + item.amount, 0);
  const expenses = transactions
    .filter((item) => item.type === "despesa")
    .reduce((sum, item) => sum + item.amount, 0);
  const completed = data.appointments.filter(
    (item) => item.status === "concluido" && item.date >= start && item.date <= end,
  );
  const commissions = completed.reduce(
    (sum, item) =>
      sum +
      (item.price *
        (data.professionals.find((p) => p.id === item.professionalId)?.commission ?? 0)) /
        100,
    0,
  );
  return { income, expenses, balance: income - expenses, commissions, completed };
}
export const monthRange = (day: string) => {
  const date = parseDay(day);
  return {
    start: `${day.slice(0, 7)}-01`,
    end: localDay(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  };
};
export const normalized = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
