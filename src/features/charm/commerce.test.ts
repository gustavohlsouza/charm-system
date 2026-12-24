import { describe, expect, it } from "vitest";
import { creditQuote, emptyCommerce, loyaltyBalance, saleBalance } from "./commerce";
import type { Appointment, CharmData, PrepaidSale } from "./types";

const sale: PrepaidSale = { id: "sale", clientId: "client", kind: "pacote", label: "Três sessões",
  serviceId: "service", units: 3, amount: 120, date: "2026-12-01" };
const appointment = { id: "appointment", clientId: "client", serviceId: "service", price: 50,
  status: "confirmado", date: "2026-12-02" } as Appointment;
const data = { services: [{ id: "service", price: 50 }], appointments: [], management: undefined } as unknown as CharmData;

describe("créditos e fidelidade", () => {
  it("conta sessões usadas e impede uso repetido", () => {
    const commerce = { ...emptyCommerce(), sales: [sale], uses: [
      { id: "use", saleId: "sale", appointmentId: "appointment", units: 1, amount: 50, date: "2026-12-02" },
    ] };
    expect(saleBalance(sale,commerce)).toBe(2);
    expect(creditQuote(sale,commerce,appointment,data)).toBeNull();
  });
  it("limita vale ao saldo e ao valor pendente", () => {
    const voucher: PrepaidSale = { ...sale, kind: "vale", units: 30, amount: 30 };
    expect(creditQuote(voucher,emptyCommerce(),appointment,data)).toEqual({ units: 30, amount: 30 });
    expect(creditQuote(voucher,emptyCommerce(),{ ...appointment, clientId: "outro" },data)).toBeNull();
  });
  it("conta fidelidade por dia de atendimento", () => {
    const visits = { ...data, appointments: [
      { ...appointment, status: "concluido" as const },
      { ...appointment, id: "second", status: "concluido" as const },
      { ...appointment, id: "third", date: "2026-12-03", status: "concluido" as const },
    ] };
    expect(loyaltyBalance(visits,"client")).toBe(2);
  });
});
