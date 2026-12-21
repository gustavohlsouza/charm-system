type Row = Record<string, unknown> & { id: string };
type Workspace = {
  appointments?: Row[];
  clients?: Row[];
  products?: Row[];
  stockMovements?: Row[];
  transactions?: Row[];
  commissionPayments?: Row[];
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
  ["products", "inventory", "Produto"],
  ["stockMovements", "inventory", "Movimentação de estoque"],
  ["transactions", "finance", "Lançamento financeiro"],
  ["commissionPayments", "finance", "Repasse de comissão"],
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

// Called with two consecutive saved versions of the same salon workspace.
export function buildPushEvents(before: Workspace, after: Workspace, version: number): PushEvent[] {
  const events: PushEvent[] = [];
  const oldAppointments = index(before.appointments);
  for (const item of after.appointments ?? []) {
    const old = oldAppointments.get(item.id);
    if (old && JSON.stringify(old) === JSON.stringify(item)) continue;
    let title = "Comanda atualizada";
    if (!old) title = "Novo agendamento";
    else if (old["status"] !== item["status"] && item["status"] === "concluido") title = "Comanda finalizada";
    else if (old["status"] !== item["status"] && item["status"] === "cancelado") title = "Agendamento cancelado";
    else if (old["date"] !== item["date"] || old["time"] !== item["time"] ||
      old["professionalId"] !== item["professionalId"]) title = "Agendamento alterado";
    events.push({
      id: `${version}:appointments:${item.id}`, title,
      body: "Abra o Charm para consultar os detalhes.",
      permission: "agenda", appointmentId: item.id,
      professionalId: typeof item["professionalId"] === "string" ? item["professionalId"] : undefined,
    });
  }
  for (const [section, permission, label] of sections) {
    const oldRows = index(before[section]), newRows = index(after[section]);
    for (const id of new Set([...oldRows.keys(), ...newRows.keys()])) {
      const old = oldRows.get(id), current = newRows.get(id);
      if (JSON.stringify(old) === JSON.stringify(current)) continue;
      const action = !old ? "adicionado" : !current ? "removido" : "atualizado";
      events.push({
        id: `${version}:${section}:${id}:${fingerprint(current)}`,
        title: `${label} ${action}`, body: "Há uma alteração no salão.", permission,
      });
    }
  }
  return events;
}
