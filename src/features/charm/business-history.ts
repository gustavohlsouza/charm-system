import type { AuditEntry, CharmData } from "./types";

export type HistoryChange = { field: string; before: string; after: string };
export type HistoryDetails = {
  role: string;
  area: string;
  operation: "created" | "updated" | "removed";
  subject: string;
  reference?: string;
  changes: HistoryChange[];
};

export const historyRoleLabels: Record<string, string> = {
  manager: "Gerência", supervisor: "Supervisão", receptionist: "Recepção",
  professional: "Profissional", local: "Sessão local",
};

const collections = [
  ["appointments", "Agenda e comandas"],
  ["transactions", "Financeiro"],
  ["cashSessions", "Caixa"],
  ["commissionPayments", "Comissões"],
  ["services", "Serviços"],
  ["professionals", "Equipe"],
  ["clients", "Clientes"],
  ["products", "Estoque"],
  ["stockMovements", "Movimentações de estoque"],
  ["suppliers", "Fornecedores"],
  ["purchases", "Compras"],
  ["waitingList", "Lista de espera"],
] as const;

const fields: Record<string, string> = {
  name: "Nome", category: "Categoria", specialty: "Especialidade", active: "Ativo",
  price: "Valor", duration: "Duração", date: "Data", time: "Horário", status: "Situação",
  clientId: "Cliente", professionalId: "Profissional", serviceId: "Serviço",
  serviceIds: "Serviços", servicePrices: "Valores dos serviços", products: "Produtos",
  discount: "Desconto", discountReason: "Motivo do desconto", surcharge: "Acréscimo", payments: "Pagamentos",
  commissionAmount: "Comissão", commission: "Comissão padrão", commissionByService: "Comissões por serviço",
  amount: "Valor", type: "Tipo", description: "Descrição", payment: "Forma de pagamento",
  quantity: "Quantidade", minimum: "Estoque mínimo", cost: "Custo", unitCost: "Custo unitário",
  total: "Total", productId: "Produto", supplierId: "Fornecedor", preferredDate: "Data preferida",
  openingBalance: "Saldo inicial", closingBalance: "Saldo final", openedAt: "Abertura",
  closedAt: "Fechamento", movements: "Movimentações", reason: "Motivo",
  periodStart: "Início do período", periodEnd: "Fim do período",
  phone: "Telefone", email: "E-mail", birthday: "Aniversário", notes: "Observações",
  allergies: "Alergias", preferences: "Preferências", colorFormula: "Fórmula",
  address: "Endereço", tagline: "Descrição do salão", availability: "Disponibilidade",
  productUsage: "Consumo de produtos", note: "Observação", color: "Cor",
  monthlyGoal: "Meta mensal", professionalGoals: "Metas individuais", dueDate: "Vencimento",
  income: "Entradas", expenses: "Despesas", commissions: "Comissões", pending: "Pendências",
  receiptIssuedAt: "Emissão do recibo", financialProcessed: "Processamento financeiro",
};
const privateFields = new Set(["phone", "email", "birthday", "notes", "allergies", "preferences", "colorFormula", "address"]);
const currencyFields = new Set(["price", "discount", "surcharge", "commissionAmount", "amount", "cost", "unitCost", "total", "openingBalance", "closingBalance", "monthlyGoal", "income", "expenses", "commissions", "pending"]);
const currency = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Row = Record<string, unknown>;
const asRow = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function nameFor(key: string, value: unknown, data: CharmData) {
  if (typeof value !== "string") return String(value ?? "—");
  const list = key === "clientId" ? data.clients : key === "professionalId" ? data.professionals
    : key === "serviceId" || key === "serviceIds" ? data.services : key === "productId" ? data.products
    : key === "supplierId" ? data.suppliers : [];
  return list.find((item) => item.id === value)?.name ?? value;
}

function format(key: string, value: unknown, data: CharmData, row: Row): string {
  if (value === undefined || value === null || value === "") return "—";
  if (privateFields.has(key)) return "Informado";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "number") return currencyFields.has(key) ? currency(value)
    : key === "commission" ? `${value}%` : key === "duration" ? `${value} min` : String(value);
  if (key === "professionalGoals") return Object.entries(asRow(value)).map(([id, amount]) =>
    `${nameFor("professionalId", id, data)}: ${currency(Number(amount))}`).join(", ") || "—";
  if (key === "commissionByService") return Object.entries(asRow(value)).map(([id, rate]) =>
    `${nameFor("serviceId", id, data)}: ${rate}%`).join(", ") || "Padrão";
  if (Array.isArray(value)) {
    return value.map((item, index) => {
      if (key === "servicePrices" && typeof item === "number") {
        const ids = Array.isArray(row["serviceIds"]) ? row["serviceIds"] : [row["serviceId"]];
        return `${nameFor("serviceId", ids[index], data)}: ${currency(item)}`;
      }
      if (typeof item === "string") return nameFor(key, item, data);
      const obj = asRow(item);
      if (key === "payments") return `${obj["method"] ?? "Pagamento"}: ${typeof obj["amount"] === "number" ? currency(obj["amount"]) : "—"}`;
      if (obj["productId"]) return `${nameFor("productId", obj["productId"], data)} × ${obj["quantity"] ?? 1}`;
      if (key === "movements") return `${obj["type"] ?? ""} ${typeof obj["amount"] === "number" ? currency(obj["amount"]) : ""}`;
      return Object.entries(obj).map(([k, v]) => `${fields[k] ?? k}: ${String(v)}`).join(" · ");
    }).join(" | ") || "—";
  }
  if (typeof value === "object") return Object.entries(asRow(value)).map(([k, v]) =>
    `${fields[k] ?? k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" · ") || "—";
  return nameFor(key, value, data);
}

export function buildHistory(previous: CharmData, next: CharmData, actor: string, role: string,
  at: string, makeId: () => string): AuditEntry[] {
  const entries: AuditEntry[] = [];
  const add = (area: string, operation: HistoryDetails["operation"], before: Row, after: Row) => {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    const changes: HistoryChange[] = [];
    for (const key of keys) {
      if (key === "id" || key === "history" || key === "serviceCatalogVersion" || !fields[key] || equal(before[key], after[key])) continue;
      if (key === "commissionByService") {
        const a = asRow(before[key]), b = asRow(after[key]);
        for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (equal(a[id] ?? 0, b[id] ?? 0)) continue;
          changes.push({ field: `Comissão · ${nameFor("serviceId", id, next)}`,
            before: Number(a[id] ?? 0) > 0 ? `${a[id]}%` : "Padrão",
            after: Number(b[id] ?? 0) > 0 ? `${b[id]}%` : "Padrão" });
        }
      } else changes.push({ field: fields[key]!, before: format(key, before[key], previous, before),
        after: format(key, after[key], next, after) });
    }
    if (!changes.length) return;
    const row = Object.keys(after).length ? after : before;
    const subject = String(row["name"] ?? row["description"] ??
      (row["clientId"] ? nameFor("clientId", row["clientId"], next) : area));
    const reference = typeof row["id"] === "string" ? row["id"] : undefined;
    const verb = operation === "created" ? "Cadastro criado" : operation === "removed" ? "Registro removido" : "Registro atualizado";
    entries.push({ id: makeId(), at, actor, action: `${verb} · ${subject}`, areas: [area],
      details: { role, area, operation, subject, ...(reference ? { reference } : {}), changes } });
  };
  for (const [key, area] of collections) {
    const before = new Map((previous[key] as unknown as Row[]).map((item) => [String(item["id"]), item]));
    const after = new Map((next[key] as unknown as Row[]).map((item) => [String(item["id"]), item]));
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const a = before.get(id), b = after.get(id);
      if (equal(a, b)) continue;
      add(area, !a ? "created" : !b ? "removed" : "updated", a ?? {}, b ?? {});
    }
  }
  const oldManagement = previous.management, newManagement = next.management;
  if (!equal(oldManagement?.monthlyGoal ?? 0, newManagement?.monthlyGoal ?? 0) ||
      !equal(oldManagement?.professionalGoals ?? {}, newManagement?.professionalGoals ?? {})) {
    add("Gestão", "updated", { name: "Metas", monthlyGoal: oldManagement?.monthlyGoal ?? 0, professionalGoals: oldManagement?.professionalGoals ?? {} },
      { name: "Metas", monthlyGoal: newManagement?.monthlyGoal ?? 0, professionalGoals: newManagement?.professionalGoals ?? {} });
  }
  for (const section of ["plans", "closings"] as const) {
    const before = new Map((oldManagement?.[section] ?? []).map((v) => [v.id, asRow(v)]));
    const after = new Map((newManagement?.[section] ?? []).map((v) => [v.id, asRow(v)]));
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const a = before.get(id), b = after.get(id);
      if (!equal(a,b)) add("Gestão", !a ? "created" : !b ? "removed" : "updated", a ?? {}, b ?? {});
    }
  }
  if (!equal(previous.salon, next.salon)) add("Configurações", "updated", asRow(previous.salon), asRow(next.salon));
  return entries;
}
