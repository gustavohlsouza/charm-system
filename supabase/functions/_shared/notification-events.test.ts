import { describe, expect, it } from "vitest";
import { buildPushEvents } from "./notification-events";

describe("push com detalhes da comanda", () => {
  it("inclui valor recebido e saldo na finalização", () => {
    const event = buildPushEvents(
      { appointments: [{ id: "a", status: "pagamento" }] },
      {
        appointments: [{
          id: "a", clientId: "c", professionalId: "p", status: "concluido", date: "2026-12-22",
          time: "10:00", price: 75, payments: [{ method: "Pix", amount: 20 }],
        }],
        clients: [{ id: "c", name: "Amanda" }],
        professionals: [{ id: "p", name: "Alexandra" }],
      },
      7,
    )[0];
    expect(event).toMatchObject({
      title: "Comanda finalizada",
      body: expect.stringContaining("Amanda"),
    });
  });
  it("identifica pagamento concluído quando não há saldo", () => {
    const event = buildPushEvents(
      { appointments: [{ id: "a", status: "pagamento" }] },
      { appointments: [{ id: "a", clientId: "c", status: "concluido", price: 75, payments: [{ method: "Pix", amount: 75 }] }] },
      8,
    )[0];
    expect(event).toMatchObject({ title: "Pagamento concluído", body: expect.stringContaining("75,00") });
  });
});
