import type {
  Appointment,
  CharmData,
  Color,
  Service,
  Status,
  Transaction,
  Professional,
} from "./types";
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
export function waitingListContactHref(
  phone: string,
  clientName: string,
  salonName: string,
  serviceName: string,
) {
  const digits = phone.replace(/\D/g, "");
  const message = `Olá, ${clientName}! Você está na lista de espera para ${serviceName} no ${salonName}. Ainda tem interesse em receber um aviso quando surgir um horário?`;
  return digits.length >= 10
    ? `https://wa.me/55${digits.replace(/^55/, "")}?text=${encodeURIComponent(message)}`
    : "";
}
export function clientFollowupHref(
  phone: string,
  clientName: string,
  salonName: string,
  daysAway: number,
) {
  const digits = phone.replace(/\D/g, "");
  const when = daysAway === 1 ? "há um dia" : `há ${daysAway} dias`;
  const message = `Olá, ${clientName}! Tudo bem? Já faz ${when} desde seu último atendimento no ${salonName}. Quando quiser voltar, será um prazer receber você novamente.`;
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
export function conflictingAppointment(
  candidate: Appointment,
  appointments: Appointment[],
  professionals?: Professional[],
) {
  if (["cancelado", "faltou"].includes(candidate.status)) return undefined;
  const professional = professionals?.find((item) => item.id === candidate.professionalId);
  const original = appointments.find((item) => item.id === candidate.id);
  const scheduleChanged =
    !original ||
    original.date !== candidate.date ||
    original.time !== candidate.time ||
    original.professionalId !== candidate.professionalId;
  if (professional?.availability && scheduleChanged) {
    const availability = professionalScheduleForDate(professional, candidate.date);
    // Workdays and explicit blocked dates still apply, but start/end/break are informational.
    if (!availability)
      return {
        ...candidate,
        id: "outside-availability",
        clientId: "",
        time: "09:00",
      };
  }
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
type DaySchedule = { start: string; end: string; breakStart?: string; breakEnd?: string };
export function professionalScheduleForDate(
  professional: Professional,
  date: string,
  assumeDefault = false,
): DaySchedule | null {
  const availability = professional.availability;
  if (!availability)
    return assumeDefault && parseDay(date).getDay() > 0 && parseDay(date).getDay() < 6
      ? { start: "09:00", end: "18:00" }
      : null;
  if (availability.blockedDates.includes(date)) return null;
  const override = availability.dateOverrides?.find((item) => item.date === date);
  if (override)
    return {
      start: override.start,
      end: override.end,
      ...(availability.breakStart ? { breakStart: availability.breakStart } : {}),
      ...(availability.breakEnd ? { breakEnd: availability.breakEnd } : {}),
    };
  if (!availability.days.includes(parseDay(date).getDay())) return null;
  return availability;
}
export function professionalAvailableMinutes(professional: Professional, date: string) {
  const schedule = professionalScheduleForDate(professional, date, true);
  if (!schedule) return 0;
  let available = Math.max(0, minutes(schedule.end) - minutes(schedule.start));
  if (schedule.breakStart && schedule.breakEnd)
    available -= Math.max(
      0,
      Math.min(minutes(schedule.end), minutes(schedule.breakEnd)) -
        Math.max(minutes(schedule.start), minutes(schedule.breakStart)),
    );
  return Math.max(0, available);
}
export function availableAppointmentSlots(
  date: string,
  duration: number,
  professionals: Professional[],
  appointments: Appointment[],
) {
  return professionals.flatMap((professional) => {
    if (!professional.active) return [];
    const schedule = professionalScheduleForDate(professional, date, true);
    if (!schedule) return [];
    const slots: { professional: Professional; time: string }[] = [];
    const latestStart = 24 * 60 - duration;
    for (let starts = 0; starts <= latestStart; starts += 30) {
      const ends = starts + duration;
      const overlaps = appointments.some(
        (item) =>
          item.professionalId === professional.id &&
          item.date === date &&
          !["cancelado", "faltou"].includes(item.status) &&
          starts < minutes(item.time) + item.duration &&
          minutes(item.time) < ends,
      );
      if (!overlaps)
        slots.push({
          professional,
          time: `${String(Math.floor(starts / 60)).padStart(2, "0")}:${String(starts % 60).padStart(2, "0")}`,
        });
    }
    const preferredStart = minutes(schedule.start);
    return slots.sort(
      (a, b) => Math.abs(minutes(a.time) - preferredStart) - Math.abs(minutes(b.time) - preferredStart),
    );
  });
}
export function professionalCommissionRate(professional: Professional, serviceId: string) {
  const serviceRate = professional.commissionByService?.[serviceId] ?? 0;
  return serviceRate > 0 ? serviceRate : professional.commission;
}
export function appointmentCommissionBreakdown(appointment: Appointment, data: CharmData) {
  if (appointment.status === "concluido" && appointment.commissionLines) return appointment.commissionLines;
  const serviceIds = appointmentServiceIds(appointment);
  const catalogValues = serviceIds.map((id) => data.services.find((service) => service.id === id)?.price ?? 0);
  let values = appointment.servicePrices ?? catalogValues;
  const productGross = (appointment.products ?? []).reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  let serviceGross = values.reduce((sum, value) => sum + value, 0);
  // Older completed commands may have a zero snapshot or zeroed item prices.
  if (serviceGross <= 0 && productGross <= 0 && appointment.price > 0 && serviceIds.length > 0) {
    const catalogGross = catalogValues.reduce((sum, value) => sum + value, 0);
    values = catalogGross > 0 ? catalogValues : serviceIds.map(() => appointment.price / serviceIds.length);
    serviceGross = values.reduce((sum, value) => sum + value, 0);
  }
  const gross = serviceGross + productGross;
  const discount = Math.min(appointment.discount ?? 0, gross);
  const expectedTotal = Math.max(0, gross - discount) + (appointment.surcharge ?? 0);
  const manualAdjustment = appointment.price - expectedTotal;
  const professional = data.professionals.find((item) => item.id === appointment.professionalId);
  return serviceIds.map((serviceId, index) => {
    const service = data.services.find((item) => item.id === serviceId);
    const base = values[index] ?? 0;
    const share = gross > 0 ? base / gross : 0;
    const rate = professional ? professionalCommissionRate(professional, serviceId) : 0;
    const adjustedValue = Math.max(0, base - discount * share + manualAdjustment * share);
    return {
      serviceId,
      serviceName: service?.name ?? "Serviço removido",
      baseValue: base,
      adjustedValue,
      rate,
      commission: (adjustedValue * rate) / 100,
    };
  });
}
export function appointmentCommission(appointment: Appointment, data: CharmData) {
  if (appointment.status === "concluido" && appointment.commissionLines)
    return appointment.commissionLines.reduce((sum, line) => sum + line.commission, 0);
  const professional = data.professionals.find((item) => item.id === appointment.professionalId);
  if (!professional) return 0;
  // Preserve historical positive snapshots; recompute zero snapshots using current configured rates.
  if (appointment.commissionAmount !== undefined && appointment.commissionAmount > 0)
    return appointment.commissionAmount;
  return appointmentCommissionBreakdown(appointment, data).reduce((sum, item) => sum + item.commission, 0);
}
export function serviceProductUsage(serviceIds: string[], data: CharmData) {
  const quantities = new Map<string, number>();
  for (const serviceId of serviceIds) {
    for (const item of data.services.find((service) => service.id === serviceId)?.productUsage ??
      [])
      quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({
    productId,
    quantity,
    unitPrice: data.products.find((product) => product.id === productId)?.cost ?? 0,
  }));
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
      // O valor pré-pago já foi recebido na venda do crédito.
      if (payment.method.startsWith("Crédito pré-pago · ")) return [];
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
export function completeAppointment(data: CharmData, id: string, createIncome: boolean, operatorId?: string): CharmData {
  const appointment = data.appointments.find((item) => item.id === id);
  if (!appointment) return data;
  const payments = appointment.payments?.filter((payment) => payment.amount > 0) ?? [];
  const recordedBalance = data.transactions
    .filter((item) => item.appointmentId === id)
    .reduce((sum, item) => sum + (item.type === "entrada" ? item.amount : -item.amount), 0);
  const alreadyRecorded = Math.abs(recordedBalance) > 0.001;
  const products = appointment.products ?? [];
  const usage = (
    appointment.serviceUsage ?? serviceProductUsage(appointmentServiceIds(appointment), data)
  ).map((line) => ({
    ...line,
    unitPrice:
      data.products.find((product) => product.id === line.productId)?.cost ?? line.unitPrice,
  }));
  const allStockUse = [...products, ...usage];
  const stockMovements = [...(data.stockMovements ?? [])];
  const updatedProducts = appointment.stockProcessed
    ? data.products
    : data.products.map((product) => {
        const quantitySold = allStockUse
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (!quantitySold) return product;
        const sold = products
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        const consumed = usage
          .filter((item) => item.productId === product.id)
          .reduce((sum, item) => sum + item.quantity, 0);
        if (sold)
          stockMovements.unshift({
            id: crypto.randomUUID(),
            productId: product.id,
            type: "saida",
            quantity: sold,
            date: appointment.date,
            reason: `Venda na comanda ${id}`,
          });
        if (consumed)
          stockMovements.unshift({
            id: crypto.randomUUID(),
            productId: product.id,
            type: "saida",
            quantity: consumed,
            date: appointment.date,
            reason: `Consumo do serviço na comanda ${id}`,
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
    .find((session) => session.status === "aberto" && (!operatorId || session.operatorId === operatorId));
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
            ...(item.startedAt && !item.endedAt ? { endedAt: new Date().toISOString() } : {}),
            stockProcessed: true,
            serviceUsage: usage,
            commissionLines: appointment.commissionLines ?? appointmentCommissionBreakdown(appointment, data),
            commissionAmount:
              appointment.commissionAmount ?? appointmentCommission(appointment, data),
            financialProcessed: createIncome || item.financialProcessed === true,
            history:
              item.status === "concluido"
                ? (item.history ?? [])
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
    JSON.stringify(previous.serviceUsage ?? []) !== JSON.stringify(next.serviceUsage ?? []) ||
    JSON.stringify(appointmentServiceIds(previous)) !==
      JSON.stringify(appointmentServiceIds(next)) ||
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
  for (const item of [...(previous.products ?? []), ...(previous.serviceUsage ?? [])])
    oldUnits.set(item.productId, (oldUnits.get(item.productId) ?? 0) + item.quantity);
  if (next.status === "concluido")
    for (const item of [...(next.products ?? []), ...(next.serviceUsage ?? [])])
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
            stockProcessed: next.status === "concluido" && previous.stockProcessed === true,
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
    return sum + appointmentCommission(item, data);
  }, 0);
  return { income, expenses, balance: income - expenses, commissions, completed };
}
export function commissionLedger(
  data: CharmData,
  professionalId: string,
  start: string,
  end: string,
) {
  const earned = data.appointments
    .filter(
      (item) =>
        item.status === "concluido" &&
        (item.commissionSplit?.length
          ? item.commissionSplit.some((share) => share.professionalId === professionalId)
          : item.professionalId === professionalId) &&
        item.date >= start &&
        item.date <= end,
    )
    .reduce((sum, item) => sum + appointmentCommission(item, data) *
      (item.commissionSplit?.length ? (item.commissionSplit.find((s) => s.professionalId === professionalId)?.percent ?? 0)/100 : 1), 0);
    const bonuses = (data.professionalBonuses ?? [])
      .filter((item) => item.professionalId === professionalId && item.date >= start && item.date <= end)
      .reduce((sum, item) => sum + item.amount, 0);
  const paid = (data.commissionPayments ?? [])
    .filter(
      (item) =>
        item.professionalId === professionalId &&
        item.periodStart === start &&
        item.periodEnd === end,
    )
    .reduce((sum, item) => sum + item.amount, 0);
    return { earned: earned + bonuses, serviceCommission: earned, bonuses, paid, balance: Math.max(0, earned + bonuses - paid) };
}
export const monthRange = (day: string) => {
  const date = parseDay(day);
  return {
    start: `${day.slice(0, 7)}-01`,
    end: localDay(new Date(date.getFullYear(), date.getMonth() + 1, 0)),
  };
};
export const weekRange = (day: string) => {
  const date = parseDay(day);
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { start: localDay(monday), end: localDay(sunday) };
};
export const normalized = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Unconfigured existing profiles retain the full catalog until explicitly configured. */
export function offersService(professional: Professional | undefined, serviceId: string) {
  return !professional || professional.serviceIds === undefined || professional.serviceIds.includes(serviceId);
}
