import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { defaultSalonServices } from "./service-catalog";

describe("empty Charm workspace", () => {
  it("starts without demo records while keeping a valid salon profile", () => {
    const workspace = createEmptyWorkspace();

    expect(workspace.clients).toEqual([]);
    expect(workspace.professionals).toEqual([]);
    expect(workspace.services.map((s) => s.id)).toEqual(defaultSalonServices.map((s) => s.id));
    expect(workspace.appointments).toEqual([]);
    expect(workspace.transactions).toEqual([]);
    expect(workspace.products).toEqual([]);
    expect(workspace.stockMovements).toEqual([]);
    expect(workspace.cashSessions).toEqual([]);
    expect(workspace.suppliers).toEqual([]);
    expect(workspace.purchases).toEqual([]);
    expect(workspace.commissionPayments).toEqual([]);
    expect(workspace.auditLog).toEqual([]);
    expect(workspace.waitingList).toEqual([]);
    expect(workspace.salon.name).toBe("Meu salão");
  });
});
