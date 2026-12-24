import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { clientSegments, dailyReceipts, returnSuggestions, stockForecast, suggestedReturnDays } from "./business-insights";
import type { Appointment } from "./types";

const appointment = (changes: Partial<Appointment> = {}): Appointment => ({
  id: "a", clientId: "c", serviceId: "s", professionalId: "p", date: "2026-12-01",
  time: "10:00", duration: 60, price: 50, status: "concluido", notes: "", ...changes,
});
describe("planejamento do salão", () => {
  it("sugere retorno sem duplicar cliente com nova reserva", () => {
    const data = createEmptyWorkspace();
    data.clients = [{ id: "c", name: "Cliente", phone: "", email: "", birthday: "", notes: "" }];
    data.services = [{ id: "s", name: "Manicure", category: "unhas", duration: 60, price: 50, color: "sage", active: true }];
    data.appointments = [appointment()];
    expect(suggestedReturnDays(data.services[0]!)).toBe(14);
    expect(returnSuggestions(data,"2026-12-10")).toHaveLength(1);
    data.appointments.push(appointment({ id: "b", date: "2026-12-16", status: "confirmado" }));
    expect(returnSuggestions(data,"2026-12-10")).toHaveLength(0);
  });
  it("conta visitas por dia e confere recebimentos por forma", () => {
    const data = createEmptyWorkspace();
    data.clients = [{ id: "c", name: "Cliente", phone: "", email: "", birthday: "1990-12-12", notes: "" }];
    data.appointments = [appointment(), appointment({ id: "b" }), appointment({ id: "c", date: "2026-12-02" })];
    expect(clientSegments(data,"2026-12-10")[0]).toMatchObject({ visits: 2, birthday: true, recurring: false });
    data.transactions = [{ id: "t", type: "entrada", description: "", category: "", amount: 50, date: "2026-12-10", payment: "Pix" }];
    expect(dailyReceipts(data,"2026-12-10","Pix")).toBe(50);
    expect(dailyReceipts(data,"2026-12-10","Dinheiro")).toBe(0);
  });
  it("considera saídas e mínimo na reposição", () => {
    const data = createEmptyWorkspace();
    data.products = [{ id: "p", name: "Base", category: "", quantity: 2, minimum: 3, cost: 1, price: 2 }];
    data.stockMovements = [{ id: "m", productId: "p", type: "saida", quantity: 30, date: "2026-12-05", reason: "Consumo" }];
    expect(stockForecast(data,"2026-12-10")[0]?.reorder).toBe(8);
  });
});
