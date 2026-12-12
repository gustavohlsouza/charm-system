import type { Appointment, CharmData, Color, Service, Status, Transaction } from "./types";
export const statusLabels: Record<Status, string> = {
  pendente: "Pendente",
  confirmado: "Confirmado",
  concluido: "Concluído",
  cancelado: "Cancelado",
  faltou: "Não compareceu",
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
export function appointmentReminderHref(
  phone: string,
  clientName: string,
  salonName: string,
  date: string,
  time: string,
) {
  const digits = phone.replace(/\D/g, "");
  const message = `Olá, ${clientName}! Passando para lembrar do seu horário no ${salonName} em ${dateLabel(date)} às ${time}. Para confirmar sua presença, responda por aqui. Se precisar reagendar, é só nos avisar.`;
  return digits.length >= 10
    ? `https://wa.me/55${digits.replace(/^55/, "")}?text=${encodeURIComponent(message)}`
    : "";
}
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
  if (["cancelado", "faltou"].includes(candidate.status)) return undefined;
  return appointments.find(
    (other) =>
      other.id !== candidate.id &&
      !["cancelado", "faltou"].includes(other.status) &&
      other.date === candidate.date &&
      other.professionalId === candidate.professionalId &&
      minutes(candidate.time) < minutes(other.time) + other.duration &&
      minutes(other.time) < minutes(candidate.time) + candidate.duration,
  );
}
function commandIncomeRows(appointment: Appointment, data: CharmData): Transaction[] {
  const serviceIds = appointmentServiceIds(appointment);
  const serviceItems = serviceIds.map((id) => data.services.find((service) => service.id === id));
  const serviceGross = (
    appointment.servicePrices ?? serviceItems.map((service) => service?.price ?? 0)
  ).reduce((sum, value) => sum + value, 0);
  const productGross = (appointment.products ?? []).reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const gross = serviceGross + productGross;
  let serviceRemaining = gross > 0 ? (appointment.price * serviceGross) / gross : appointment.price;
  let productRemaining = appointment.price - serviceRemaining;
  let totalRemaining = appointment.price;
  const client = data.clients.find((item) => item.id === appointment.clientId);
  const serviceName =
    serviceItems
      .map((item) => item?.name)
      .filter(Boolean)
      .join(" + ") || "Atendimento";
  const productName =
    (appointment.products ?? [])
      .map((line) => data.products.find((item) => item.id === line.productId)?.name ?? "Produto")
      .join(", ") || "Produtos";
  return (appointment.payments ?? [])
    .filter((payment) => payment.amount > 0)
    .flatMap((payment) => {
      const amount = Math.min(payment.amount, totalRemaining);
      totalRemaining -= amount;
      const serviceAmount = Math.min(amount, serviceRemaining);
      serviceRemaining -= serviceAmount;
      const productAmount = Math.min(amount - serviceAmount, productRemaining);
      productRemaining -= productAmount;
      const rows: Transaction[] = [];
      if (serviceAmount > 0)
        rows.push({
          id: crypto.randomUUID(),
          type: "entrada",
          description: `${serviceName} · ${client?.name ?? "Cliente"}`,
          category: "Serviços",
          amount: serviceAmount,
          date: appointment.date,
          payment: payment.method,
          appointmentId: appointment.id,
        });
      if (productAmount > 0)
        rows.push({
          id: crypto.randomUUID(),
          type: "entrada",
          description: `${productName} · ${client?.name ?? "Cliente"}`,
          category: "Venda de produtos",
          amount: productAmount,
          date: appointment.date,
          payment: payment.method,
          appointmentId: appointment.id,
        });
      return rows;
    });
}
export function completeAppointment(data: CharmData, id: string, createIncome: boolean): CharmData {
  const appointment = data.appointments.find((item) => item.id === id);
  if (!appointment) return data;
  const payments = appointment.payments?.filter((payment) => payment.amount > 0) ?? [];
  const recordedBalance = data.transactions
    .filter((item) => item.appointmentId === id)
    .reduce((sum, item) => sum + (item.type === "entrada" ? item.amount : -item.amount), 0);
  const alreadyRecorded = Math.abs(recordedBalance) > 0.001;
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
          id: crypto.randomUUID(),
          productId: product.id,
          type: "saida",
          quantity: quantitySold,
          date: appointment.date,
          reason: `Venda na comanda ${id}`,
        });
        return { ...product, quantity: Math.max(0, product.quantity - quantitySold) };
      });
  const incomeRows = commandIncomeRows(appointment, data);
  let cashRemaining = appointment.price;
  const cashPaid =
    createIncome && !appointment.financialProcessed && !alreadyRecorded
      ? payments.reduce((sum, payment) => {
          const received = Math.min(payment.amount, cashRemaining);
          cashRemaining -= received;
          return sum + (payment.method === "Dinheiro" ? received : 0);
        }, 0)
      : 0;
  const openSession = [...(data.cashSessions ?? [])]
    .reverse()
    .find((session) => session.status === "aberto");
  const cashSessions =
    openSession && cashPaid > 0
      ? data.cashSessions.map((session) =>
          session.id === openSession.id
            ? {
                ...session,
                movements: [
                  ...session.movements,
                  {
                    id: crypto.randomUUID(),
                    type: "entrada" as const,
                    amount: cashPaid,
                    note: `Recebimento da comanda ${id}`,
                    time: new Date().toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    appointmentId: id,
                  },
                ],
              }
            : session,
        )
      : data.cashSessions;
  return {
    ...data,
    appointments: data.appointments.map((item) =>
      item.id === id
        ? {
            ...item,
            status: "concluido",
            stockProcessed: true,
            financialProcessed: createIncome || item.financialProcessed,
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
    cashSessions,
    transactions:
      createIncome && !appointment.financialProcessed && !alreadyRecorded
        ? [...data.transactions, ...incomeRows]
        : data.transactions,
  };
}

export function reconcileAppointmentEdit(
  data: CharmData,
  previous: Appointment | undefined,
  next: Appointment,
): CharmData {
  if (!previous || (previous.status !== "concluido" && next.status !== "concluido")) return data;
  const productsChanged =
    JSON.stringify(previous.products ?? []) !== JSON.stringify(next.products ?? []) ||
    previous.status !== next.status;
  const financialChanged =
    previous.price !== next.price ||
    JSON.stringify(previous.payments ?? []) !== JSON.stringify(next.payments ?? []) ||
    JSON.stringify(previous.servicePrices ?? []) !== JSON.stringify(next.servicePrices ?? []) ||
    JSON.stringify(previous.serviceIds ?? [previous.serviceId]) !==
      JSON.stringify(next.serviceIds ?? [next.serviceId]) ||
    JSON.stringify(previous.products ?? []) !== JSON.stringify(next.products ?? []) ||
    previous.status !== next.status;
  let products = data.products;
  let stockMovements = data.stockMovements ?? [];
  const oldUnits = new Map<string, number>();
  const newUnits = new Map<string, number>();
  for (const item of previous.products ?? [])
    oldUnits.set(item.productId, (oldUnits.get(item.productId) ?? 0) + item.quantity);
  if (next.status === "concluido")
    for (const item of next.products ?? [])
      newUnits.set(item.productId, (newUnits.get(item.productId) ?? 0) + item.quantity);
  if (previous.stockProcessed && productsChanged) {
    const deltas = new Map(
      [...oldUnits.keys(), ...newUnits.keys()].map((key) => [
        key,
        (oldUnits.get(key) ?? 0) - (newUnits.get(key) ?? 0),
      ]),
    );
    products = data.products.map((product) => ({
      ...product,
      quantity: Math.max(0, product.quantity + (deltas.get(product.id) ?? 0)),
    }));
    stockMovements = [...stockMovements];
    for (const [productId, delta] of deltas)
      if (delta !== 0)
        stockMovements.unshift({
          id: crypto.randomUUID(),
          productId,
          type: delta > 0 ? "entrada" : "saida",
          quantity: Math.abs(delta),
          date: localDay(),
          reason: `Ajuste da comanda ${next.id}`,
        });
  }
  let transactions = data.transactions;
  let cashSessions = data.cashSessions ?? [];
  if (
    previous.status === "concluido" &&
    financialChanged &&
    (previous.financialProcessed ||
      data.transactions.some((item) => item.appointmentId === previous.id))
  ) {
    const linked = data.transactions.filter((item) => item.appointmentId === previous.id);
    const previousNet = linked.reduce(
      (sum, item) => sum + (item.type === "entrada" ? item.amount : -item.amount),
      0,
    );
    const reversals: Transaction[] =
      previousNet > 0
        ? [
            {
              id: crypto.randomUUID(),
              type: "despesa",
              description: `Estorno da comanda ${next.id}`,
              category: "Estorno",
              amount: previousNet,
              date: localDay(),
              payment: "Ajuste",
              appointmentId: next.id,
            },
          ]
        : previousNet < 0
          ? [
              {
                id: crypto.randomUUID(),
                type: "entrada",
                description: `Reversão de estorno ${next.id}`,
                category: "Ajuste",
                amount: Math.abs(previousNet),
                date: localDay(),
                payment: "Ajuste",
                appointmentId: next.id,
              },
            ]
          : [];
    const replacements = next.status === "concluido" ? commandIncomeRows(next, data) : [];
    transactions = [...transactions, ...reversals, ...replacements];
    const cashNet = cashSessions
      .flatMap((session) =>
        session.movements
          .filter((movement) => movement.appointmentId === next.id)
          .map((movement) => (movement.type === "entrada" ? movement.amount : -movement.amount)),
      )
      .reduce((sum, value) => sum + value, 0);
    let cashRemaining = next.price;
    const cashDesired =
      next.status === "concluido"
        ? (next.payments ?? []).reduce((sum, payment) => {
            const amount = Math.min(payment.amount, cashRemaining);
            cashRemaining -= amount;
            return sum + (payment.method === "Dinheiro" ? amount : 0);
          }, 0)
        : 0;
    const cashDelta = cashDesired - cashNet;
    if (Math.abs(cashDelta) > 0.001 && cashSessions.length) {
      const target =
        [...cashSessions].reverse().find((session) => session.status === "aberto") ??
        [...cashSessions]
          .reverse()
          .find((session) =>
            session.movements.some((movement) => movement.appointmentId === next.id),
          );
      if (target)
        cashSessions = cashSessions.map((session) =>
          session.id === target.id
            ? {
                ...session,
                movements: [
                  ...session.movements,
                  {
                    id: crypto.randomUUID(),
                    type: cashDelta > 0 ? "entrada" : "saida",
                    amount: Math.abs(cashDelta),
                    note: `Ajuste/estorno da comanda ${next.id}`,
                    time: new Date().toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    appointmentId: next.id,
                  },
                ],
              }
            : session,
        );
    }
  }
  return {
    ...data,
    products,
    stockMovements,
    transactions,
    cashSessions,
    appointments: data.appointments.map((item) =>
      item.id === next.id
        ? {
            ...next,
            stockProcessed: next.status === "concluido" && previous.stockProcessed,
            financialProcessed: next.status === "concluido",
          }
        : item,
    ),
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
  const commissions = completed.reduce((sum, item) => {
    const serviceIds = appointmentServiceIds(item);
    const serviceValues = item.servicePrices ?? serviceIds.map(
      (id) => data.services.find((service) => service.id === id)?.price ?? 0,
    );
    const serviceGross = serviceValues.reduce((total, value) => total + value, 0);
    const productsGross = (item.products ?? []).reduce(
      (total, line) => total + line.unitPrice * line.quantity,
      0,
    );
    const gross = serviceGross + productsGross;
    const serviceDiscount =
      gross > 0 ? (Math.min(item.discount ?? 0, gross) * serviceGross) / gross : 0;
    const commissionable = Math.max(0, serviceGross - serviceDiscount);
    const professional = data.professionals.find((p) => p.id === item.professionalId);
    const commission = serviceValues.reduce((total, value, index) => {
      const id = serviceIds[index];
      const weight = serviceGross > 0 ? value / serviceGross : 0;
      const netValue = Math.max(0, value - serviceDiscount * weight);
      const rate = professional?.commissionByService?.[id ?? ""] ?? professional?.commission ?? 0;
      return total + (netValue * rate) / 100;
    }, 0);
    return sum + (serviceGross > 0 ? commission : (commissionable * (professional?.commission ?? 0)) / 100);
  }, 0);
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

