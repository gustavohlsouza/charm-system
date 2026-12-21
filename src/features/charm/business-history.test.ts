import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { buildHistory } from "./business-history";

describe("histórico comercial", () => {
  it("registra valores e perfil ao alterar um serviço", () => {
    const before = createEmptyWorkspace();
    const service = before.services[0]!;
    const after = { ...before, services: [{ ...service, price: 35 }, ...before.services.slice(1)] };
    const entries = buildHistory(before, after, "gerente", "manager", "2026-12-21T14:00:00Z", () => "e1");
    expect(entries).toHaveLength(1);
    expect(entries[0]?.details?.role).toBe("manager");
    expect(entries[0]?.details?.changes[0]?.field).toBe("Valor");
    expect(entries[0]?.details?.changes[0]?.after).toContain("35,00");
  });
  it("não copia o telefone antigo e novo para o histórico", () => {
    const before = createEmptyWorkspace();
    before.clients = [{ id: "c", name: "Ana", phone: "111", email: "", birthday: "", notes: "" }];
    const after = { ...before, clients: [{ ...before.clients[0]!, phone: "222" }] };
    const entries = buildHistory(before, after, "gerente", "manager", "2026-12-21T14:00:00Z", () => "e2");
    expect(entries[0]?.details?.changes).toEqual([{ field: "Telefone", before: "Informado", after: "Informado" }]);
  });
});
