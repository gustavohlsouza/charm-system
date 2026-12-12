import type { Appointment, CharmData, Color, Service, Status, Transaction } from "./types";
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
export const appointmentServiceIds = (
  appointment: Pick<Appointment, "serviceId" | "serviceIds">,
) => (appointment.serviceIds?.length ? appointment.serviceIds : [appointment.serviceId]);
export const appointmentServiceNames = (
  appointment: Pick<Appointment, "serviceId" | "serviceIds">,
  services: Service[],
) =>
  appointmentServiceIds(appointment)
    .map((id) => services.find((service) => service.id === id)?.name)
    .filter((name): name is string => Boolean(name))
    .join(" + ");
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
  const description = `${appointmentServiceNames(appointment, data.services) || "Atendimento"} · ${client?.name ?? "Cliente"}`;
  const payments = appointment.payments?.filter((payment) => payment.amount > 0) ?? [];
  const products = appointment.products ?? [];
  const stockMovements = [...(data.stockMovements ?? [])];
  const updatedProducts = appointment.stockProcessed
    ? data.products
    : data.products.map((product) => {
        const quantitySold = products
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (!quantitySold) return product;
        stockMovements.unshift({
          id: `sale-${id}-${product.id}`,
          productId: product.id,
          type: "saida",
          quantity: quantitySold,
          date: appointment.date,
          reason: `Venda na comanda ${id}`,
        });
        return { ...product, quantity: Math.max(0, product.quantity - quantitySold) };
      });
  let remaining = appointment.price;
  const incomeRows: Transaction[] = payments.length
    ? payments.flatMap((payment, index) => {
        const amount = Math.min(payment.amount, remaining);
        remaining -= amount;
        return amount > 0
          ? [
              {
                id: `income-${id}-${index + 1}`,
                type: "entrada",
                description,
                category: "Serviços",
                amount,
                date: appointment.date,
                payment: payment.method,
                appointmentId: id,
              },
            ]
          : [];
      })
    : [
        {
          id: `income-${id}`,
          type: "entrada",
          description,
          category: "Serviços",
          amount: appointment.price,
          date: appointment.date,
          payment: "Não informado",
          appointmentId: id,
        },
      ];
  return {
    ...data,
    appointments: data.appointments.map((item) =>
      item.id === id
        ? {
            ...item,
            status: "concluido",
            stockProcessed: true,
            history:
              item.status === "concluido"
                ? item.history
                : [
                    ...(item.history ?? []),
                    {
                      id: `finalized-${id}`,
                      date: `${appointment.date} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
                      description: createIncome
                        ? "Comanda finalizada e pagamento registrado"
                        : "Comanda finalizada sem lançamento financeiro",
                    },
                  ],
          }
        : item,
    ),
    products: updatedProducts,
    stockMovements,
    transactions:
      createIncome && !alreadyExists ? [...data.transactions, ...incomeRows] : data.transactions,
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
