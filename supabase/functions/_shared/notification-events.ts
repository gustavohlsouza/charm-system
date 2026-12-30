type Row = Record<string, unknown> & { id: string };
type Workspace = {
  appointments?: Row[];
  clients?: Row[];
  professionals?: Row[];
  services?: Row[];
  products?: Row[];
  stockMovements?: Row[];
  suppliers?: Row[];
  purchases?: Row[];
  cashSessions?: Row[];
  transactions?: Row[];
  commissionPayments?: Row[];
  professionalBonuses?: Row[];
  waitingList?: Row[];
};

export type PushEvent = {
  id: string;
  title: string;
  body: string;
  permission: string;
  professionalId?: string;
  appointmentId?: string;
};

const sections = [
  ["clients", "clients", "Cliente"],
  ["professionals", "team", "Profissional"],
  ["services", "services", "Serviço"],
  ["products", "inventory", "Produto"],
  ["stockMovements", "inventory", "Movimentação de estoque"],
  ["suppliers", "inventory", "Fornecedor"],
  ["purchases", "inventory", "Compra"],
  ["cashSessions", "finance", "Caixa"],
  ["transactions", "finance", "Lançamento financeiro"],
  ["commissionPayments", "finance", "Repasse de comissão"],
  ["professionalBonuses", "commissions", "Bônus profissional"],
  ["waitingList", "agenda", "Lista de espera"],
] as const;

function fingerprint(value: unknown) {
  const text = JSON.stringify(value) ?? "";
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

function index(rows: Row[] | undefined) {
  return new Map((rows ?? []).map((row) => [row.id, row]));
}

const money = (value: number) => new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL",
}).format(value);

function completedPayment(item: Row, clientName = "Cliente", professionalName = "Profissional") {
  const total = Math.max(0, Number(item["price"] ?? 0));
  const paid = Array.isArray(item["payments"])
    ? item["payments"].reduce((sum, payment) => sum + (payment && typeof payment === "object" ? Math.max(0, Number((payment as Record<string, unknown>)["amount"] ?? 0)) : 0), 0)
    : 0;
  const balance = Math.max(0, total - paid);
  return {
    title: total > 0 && balance <= 0.01 ? "Pagamento concluído" : "Comanda finalizada",
    detail: `${clientName} · ${professionalName} · Recebido ${money(paid)} de ${money(total)}${balance > 0.01 ? ` · Em aberto ${money(balance)}` : ""}`,
  };
}

// Called with two consecutive saved versions of the same salon workspace.
export function buildPushEvents(before: Workspace, after: Workspace, version: number): PushEvent[] {
  const events: PushEvent[] = [];
  const oldAppointments = index(before.appointments);
  for (const item of after.appointments ?? []) {
    const old = oldAppointments.get(item.id);
    if (old && JSON.stringify(old) === JSON.stringify(item)) continue;
    let title = "Comanda atualizada";
    if (!old) title = "Novo agendamento";
    else if (old["status"] !== item["status"] && item["status"] === "concluido") {
      const client = (after.clients ?? []).find((entry) => entry.id === item["clientId"]);
      const professional = (after.professionals ?? []).find((entry) => entry.id === item["professionalId"]);
      title = completedPayment(item,
        typeof client?.["name"] === "string" ? client["name"] : "Cliente",
        typeof professional?.["name"] === "string" ? professional["name"] : "Profissional").title;
    }
    else if (old["status"] !== item["status"] && item["status"] === "cancelado") title = "Agendamento cancelado";
    else if (old["date"] !== item["date"] || old["time"] !== item["time"] ||
      old["professionalId"] !== item["professionalId"]) title = "Agendamento alterado";
    const client = (after.clients ?? []).find((entry) => entry.id === item["clientId"]);
    const professional = (after.professionals ?? []).find((entry) => entry.id === item["professionalId"]);
    const day = typeof item["date"] === "string" ? item["date"].split("-").reverse().join("/") : "";
    const when = day && typeof item["time"] === "string" ? `${day} às ${item["time"]}` : "";
    const appointmentDetails = [typeof client?.["name"] === "string" ? client["name"] : "Cliente",
      typeof professional?.["name"] === "string" ? professional["name"] : "Profissional", when].filter(Boolean).join(" · ");
    const serviceNames = (Array.isArray(item["serviceIds"]) ? item["serviceIds"] : [item["serviceId"]])
      .map((id) => (after.services ?? []).find((service) => service.id === id)?.["name"])
      .filter((name): name is string => typeof name === "string");
    const clientName = typeof client?.["name"] === "string" ? client["name"] : "Cliente";
    const professionalName = typeof professional?.["name"] === "string" ? professional["name"] : "Profissional";
    const paid = Array.isArray(item["payments"])
      ? item["payments"].reduce((sum, payment) => sum + (payment && typeof payment === "object" ? Math.max(0, Number((payment as Record<string, unknown>)["amount"] ?? 0)) : 0), 0)
      : 0;
    const body = title === "Pagamento concluído" || title === "Comanda finalizada"
      ? completedPayment(item, clientName, professionalName).detail
      : title === "Novo agendamento"
        ? [appointmentDetails, serviceNames.slice(0, 2).join(" + "), money(Math.max(0, Number(item["price"] ?? 0)))].filter(Boolean).join(" · ")
        : title === "Comanda atualizada"
          ? [appointmentDetails, `Total ${money(Math.max(0, Number(item["price"] ?? 0))) }`, `Recebido ${money(paid)}`].join(" · ")
          : title === "Agendamento alterado" || title === "Agendamento cancelado"
            ? appointmentDetails : "Abra o Charm para consultar os detalhes.";
    events.push({
      id: `${version}:appointments:${item.id}`, title,
      body,
      permission: "agenda", appointmentId: item.id,
      ...(typeof item["professionalId"] === "string" ? { professionalId: item["professionalId"] } : {}),
    });
  }
  const newAppointments = index(after.appointments);
  for (const item of oldAppointments.values()) {
    if (newAppointments.has(item.id)) continue;
    events.push({
      id: `${version}:appointments:${item.id}:removed`, title: "Agendamento removido",
      body: "Abra o Charm para consultar os detalhes.", permission: "agenda", appointmentId: item.id,
      ...(typeof item["professionalId"] === "string" ? { professionalId: item["professionalId"] } : {}),
    });
  }
  for (const [section, permission, label] of sections) {
    const oldRows = index(before[section]), newRows = index(after[section]);
    for (const id of new Set([...oldRows.keys(), ...newRows.keys()])) {
      const old = oldRows.get(id), current = newRows.get(id);
      if (JSON.stringify(old) === JSON.stringify(current)) continue;
      const feminine = section === "stockMovements" || section === "waitingList" || section === "purchases";
      const action = !old ? (feminine ? "adicionada" : "adicionado") :
        !current ? (feminine ? "removida" : "removido") : (feminine ? "atualizada" : "atualizado");
      events.push({
        id: `${version}:${section}:${id}:${fingerprint(current)}`,
        title: `${label} ${action}`, body: "Há uma alteração no salão.", permission,
        ...(section === "professionalBonuses" && typeof (current ?? old)?.["professionalId"] === "string"
          ? { professionalId: (current ?? old)!["professionalId"] as string } : {}),
      });
    }
  }
  return events;
}
