import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { actualMinutes, clientPriceHistory, recurringAppointments, resourceConflict } from "./daily-operations";
import { creditQuote, emptyCommerce } from "./commerce";
import type { Appointment } from "./types";

const sample: Appointment = { id:"a", clientId:"c", professionalId:"p", serviceId:"s",
  date:"2026-12-02", time:"10:00", duration:60, price:100, status:"concluido", notes:"",
  resourceIds:["room"], startedAt:"2026-12-02T10:00:00Z", endedAt:"2026-12-02T11:15:00Z" };
describe("Rotinas do salão", () => {
  it("detecta conflito de recurso entre profissionais diferentes", () => {
    expect(resourceConflict({ ...sample, id:"b", professionalId:"q", status:"pendente" },[sample])?.id).toBe("a");
    expect(resourceConflict({ ...sample, id:"b", time:"11:00" },[sample])).toBeUndefined();
  });
  it("cria séries sem copiar pagamentos ou estado concluído", () => {
    const data = createEmptyWorkspace();
    let n = 0;
    const result = recurringAppointments(sample,"2026-12-09",1,3,data,"series",() => String(++n));
    expect(result.error).toBe("");
    expect(result.appointments.map((a) => a.date)).toEqual(["2026-12-09","2026-12-16","2026-12-23"]);
    expect(result.appointments[0]?.status).toBe("pendente");
    expect(result.appointments[0]?.startedAt).toBeUndefined();
  });
  it("compara duração e recupera preços anteriores", () => {
    const data = { ...createEmptyWorkspace(), appointments:[sample] };
    expect(actualMinutes(sample)).toBe(75);
    expect(clientPriceHistory(data,"c","s")[0]?.price).toBe(100);
  });
  it("impede usar pacote após a validade", () => {
    const sale = { id:"sale", clientId:"c", kind:"vale" as const, label:"Vale", units:100, amount:100,
      date:"2026-12-01", expiresAt:"2026-12-01" };
    expect(creditQuote(sale,emptyCommerce(),{ ...sample, status:"pendente" },createEmptyWorkspace())).toBeNull();
  });
});
