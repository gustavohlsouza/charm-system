import type { CharmData } from "./types";
import type { ActivityNotice } from "./activity-notifications";

const sections = [
  ["clients", "clients", "Cliente"],
  ["professionals", "team", "Profissional"],
  ["services", "services", "Serviço"],
  ["products", "inventory", "Produto"],
  ["stockMovements", "inventory", "Movimentação de estoque"],
  ["suppliers", "inventory", "Fornecedor"],
  ["purchases", "inventory", "Compra"],
  ["transactions", "finance", "Lançamento financeiro"],
  ["cashSessions", "finance", "Caixa"],
  ["commissionPayments", "finance", "Repasse de comissão"],
  ["waitingList", "agenda", "Lista de espera"],
] as const;

function fingerprint(value: unknown) {
  const text = JSON.stringify(value) ?? "";
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

export function workspaceNotices(
  previous: CharmData, current: CharmData, role: string,
  permissions: Record<string, boolean>, now = new Date(),
): ActivityNotice[] {
  // Professional accounts receive only their own appointment activity.
  if (role === "professional") return [];
  const notices: ActivityNotice[] = [];
  const stamp = current.auditLog?.[0]?.at ?? now.toISOString();
  for (const [section, permission, label] of sections) {
    if (!permissions[permission]) continue;
    const before = new Map(previous[section].map((item) => [item.id, item as unknown]));
    const after = new Map(current[section].map((item) => [item.id, item as unknown]));
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const oldValue = before.get(id), newValue = after.get(id);
      if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue;
      const verb = oldValue === undefined ? "adicionado" : newValue === undefined ? "removido" : "atualizado";
      notices.push({
        id: `${section}:${id}:${stamp}:${fingerprint([oldValue, newValue])}`,
        appointmentId: "", kind: "workspace", title: `${label} ${verb}`,
        detail: "Alteração registrada no salão.", createdAt: now.toISOString(), read: false,
      });
    }
  }
  return notices.slice(0, 50);
}
