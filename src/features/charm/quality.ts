import type { Appointment, CharmData, EditorKind } from "./types";
import { appointmentServiceIds, localDay, minutes } from "./logic";

export interface DataIssue {
  id: string;
  severity: "critical" | "warning" | "info";
  area: string;
  title: string;
  detail: string;
  target?: { kind: EditorKind; id: string };
  productId?: string;
}

const digits = (value: string) => value.replace(/\D/g, "");
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && localDay(date) === value;
};
const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

export function inspectData(data: CharmData, today: string): DataIssue[] {
  const issues: DataIssue[] = [];
  const add = (issue: Omit<DataIssue, "id">) =>
    issues.push({
      ...issue,
      id: `${issue.area}:${issue.title}:${issue.target?.id ?? issue.productId ?? issues.length}`,
    });

  const phoneOwners = new Map<string, string>();
  const emailOwners = new Map<string, string>();
  for (const client of data.clients) {
    const phone = digits(client.phone);
    const email = client.email.trim().toLocaleLowerCase("pt-BR");
    const previousPhone = phone && phoneOwners.get(phone);
    if (previousPhone)
      add({
        severity: "warning",
        area: "Clientes",
        title: "Telefone repetido",
        detail: `${client.name} usa o mesmo telefone cadastrado para ${previousPhone}.`,
        target: { kind: "client", id: client.id },
      });
    else if (phone) phoneOwners.set(phone, client.name);
    const previousEmail = email && emailOwners.get(email);
    if (previousEmail)
      add({
        severity: "warning",
        area: "Clientes",
        title: "E-mail repetido",
        detail: `${client.name} usa o mesmo e-mail cadastrado para ${previousEmail}.`,
        target: { kind: "client", id: client.id },
      });
    else if (email) emailOwners.set(email, client.name);
  }

  const appointments = data.appointments;
  for (const appointment of appointments) {
    const missing: string[] = [];
    if (!data.clients.some((item) => item.id === appointment.clientId)) missing.push("cliente");
    if (!data.professionals.some((item) => item.id === appointment.professionalId))
      missing.push("profissional");
    const serviceIds = appointmentServiceIds(appointment);
    if (
      !serviceIds.length ||
      serviceIds.some((id) => !data.services.some((item) => item.id === id))
    )
      missing.push("serviço");
    if (missing.length)
      add({
        severity: "critical",
        area: "Agenda",
        title: "Agendamento com vínculo ausente",
        detail: `Não foi possível localizar: ${missing.join(", ")}.`,
        target: { kind: "appointment", id: appointment.id },
      });
    if (appointment.price < 0 || !Number.isFinite(appointment.price))
      add({
        severity: "critical",
        area: "Financeiro",
        title: "Valor de comanda inválido",
        detail: "O total está negativo ou não é um número válido.",
        target: { kind: "appointment", id: appointment.id },
      });
    if (!validDate(appointment.date))
      add({
        severity: "critical",
        area: "Agenda",
        title: "Data inválida",
        detail: `A data registrada (${appointment.date}) não é válida.`,
        target: { kind: "appointment", id: appointment.id },
      });
    if (!validTime(appointment.time))
      add({
        severity: "critical",
        area: "Agenda",
        title: "Horário inválido",
        detail: `O horário cadastrado (${appointment.time}) não é válido.`,
        target: { kind: "appointment", id: appointment.id },
      });
    if (appointment.date < today && ["pendente", "confirmado"].includes(appointment.status))
      add({
        severity: "warning",
        area: "Agenda",
        title: "Atendimento passado sem baixa",
        detail: `O horário de ${appointment.date} às ${appointment.time} continua como ${appointment.status}.`,
        target: { kind: "appointment", id: appointment.id },
      });
    const paid = (appointment.payments ?? []).reduce((sum, item) => sum + item.amount, 0);
    if (paid > appointment.price + 0.01)
      add({
        severity: "warning",
        area: "Financeiro",
        title: "Pagamentos acima do total",
        detail: `Foram registrados R$ ${paid.toFixed(2)} em pagamentos para uma comanda de R$ ${appointment.price.toFixed(2)}.`,
        target: { kind: "appointment", id: appointment.id },
      });
  }

  const activeAppointments = appointments.filter(
    (item) => !["cancelado", "faltou"].includes(item.status),
  );
  for (let index = 0; index < activeAppointments.length; index++) {
    const appointment = activeAppointments[index];
    if (!appointment) continue;
    for (const other of activeAppointments.slice(index + 1)) {
      if (
        appointment.date === other.date &&
        appointment.professionalId === other.professionalId &&
        minutes(appointment.time) < minutes(other.time) + other.duration &&
        minutes(other.time) < minutes(appointment.time) + appointment.duration
      ) {
        const first = appointment.id < other.id ? appointment : other;
        const second = first.id === appointment.id ? other : appointment;
        add({
          severity: "warning",
          area: "Agenda",
          title: "Horários sobrepostos",
          detail: `${first.time} e ${second.time} estão marcados para a mesma profissional.`,
          target: { kind: "appointment", id: first.id },
        });
      }
    }
  }

  for (const product of data.products) {
    if (product.quantity < 0)
      add({
        severity: "critical",
        area: "Estoque",
        title: "Estoque negativo",
        detail: `${product.name} está com ${product.quantity} unidades.`,
        productId: product.id,
      });
    else if (
      product.quantity <= product.minimum &&
      !issues.some((issue) => issue.productId === product.id)
    )
      add({
        severity: "info",
        area: "Estoque",
        title: "Abaixo do mínimo",
        detail: `${product.name}: ${product.quantity} unidades; mínimo cadastrado de ${product.minimum}.`,
        productId: product.id,
      });
  }
  for (const movement of data.stockMovements ?? [])
    if (!data.products.some((item) => item.id === movement.productId))
      add({
        severity: "warning",
        area: "Estoque",
        title: "Movimentação sem produto",
        detail: `A movimentação de ${movement.quantity} unidades não está ligada a um produto existente.`,
      });

  for (const transaction of data.transactions) {
    if (transaction.amount <= 0 || !Number.isFinite(transaction.amount))
      add({
        severity: "critical",
        area: "Financeiro",
        title: "Lançamento com valor inválido",
        detail: transaction.description || "O lançamento não possui uma descrição.",
        target: { kind: "transaction", id: transaction.id },
      });
    if (!transaction.category.trim() || !transaction.description.trim())
      add({
        severity: "warning",
        area: "Financeiro",
        title: "Lançamento incompleto",
        detail: "Confira a descrição e a categoria deste registro.",
        target: { kind: "transaction", id: transaction.id },
      });
    if (
      transaction.appointmentId &&
      !appointments.some((item) => item.id === transaction.appointmentId)
    )
      add({
        severity: "warning",
        area: "Financeiro",
        title: "Lançamento sem comanda",
        detail: "A comanda relacionada não existe mais na agenda.",
        target: { kind: "transaction", id: transaction.id },
      });
  }

  const openCashSessions = (data.cashSessions ?? []).filter((item) => item.status === "aberto");
  if (openCashSessions.length > 1)
    add({
      severity: "warning",
      area: "Caixa",
      title: "Mais de um caixa aberto",
      detail: `${openCashSessions.length} sessões estão abertas ao mesmo tempo.`,
    });

  return issues.sort((a, b) => {
    const severity = { critical: 0, warning: 1, info: 2 };
    return severity[a.severity] - severity[b.severity] || a.area.localeCompare(b.area);
  });
}
