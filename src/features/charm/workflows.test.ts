import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { commissionLedger } from "./logic";
import { commissionShare, needsDiscountApproval, refundable, reviewCommandRequest, servicePrice } from "./workflows";
import type { Appointment } from "./types";

const appointment: Appointment = {
  id: "a", clientId: "c", professionalId: "p", serviceId: "s", date: "2026-12-02",
  time: "10:00", duration: 60, price: 100, status: "concluido", notes: "",
  commissionAmount: 30, commissionLines: [{ serviceId: "s", serviceName: "Serviço", baseValue: 100, adjustedValue: 100, rate: 30, commission: 30 }],
  payments: [{ method: "Pix", amount: 100 }],
  commissionSplit: [{ professionalId: "p", percent: 75 }, { professionalId: "q", percent: 25 }],
  requests: [{ id: "r", kind: "estorno", amount: 20, reason: "Devolução", status: "pendente",
    requestedBy: "Recepção", requestedAt: "2026-12-02T12:00:00Z" }],
};

describe("Rotinas comerciais", () => {
  it("divide a comissão entre os profissionais", () => {
    const data = { ...createEmptyWorkspace(), appointments: [appointment] };
    expect(commissionShare(appointment, "q")).toBe(25);
    expect(commissionLedger(data, "q", "2026-12-01", "2026-12-31").serviceCommission).toBe(7.5);
  });
  it("registra uma devolução uma única vez e reduz a comissão", () => {
    const data = { ...createEmptyWorkspace(), appointments: [appointment] };
    const reviewed = reviewCommandRequest(data, "a", "r", true, "Gerência", "2026-12-02T12:00:00Z");
    expect(refundable(reviewed.appointments[0]!)).toBe(80);
    expect(reviewed.appointments[0]?.commissionAmount).toBe(24);
    expect(reviewed.transactions).toHaveLength(1);
    expect(reviewCommandRequest(reviewed, "a", "r", true, "Gerência", "2026-12-02T12:00:00Z")).toBe(reviewed);
  });
  it("pede aprovação acima do limite de desconto", () => {
    expect(needsDiscountApproval(createEmptyWorkspace(), 100, 15)).toBe(false);
    expect(needsDiscountApproval(createEmptyWorkspace(), 100, 16)).toBe(true);
  });
  it("usa preço específico quando configurado", () => {
    const data = createEmptyWorkspace();
    data.professionals = [{ id: "p", name: "Pessoa", specialty: "", phone: "", color: "sage", commission: 30,
      active: true, priceByService: { s: 123 } }];
    expect(servicePrice(data, "p", "s")).toBe(123);
  });
});
