import { describe, expect, it } from "vitest";
import { buildPushEvents } from "../../supabase/functions/_shared/notification-events";

describe("eventos de notificação", () => {
  const appointment = { id: "a1", professionalId: "p1", status: "confirmado", date: "2026-12-22", time: "10:00" };
  it("identifica novo atendimento e finalização", () => {
    expect(buildPushEvents({}, { appointments: [appointment] }, 2)[0]?.title).toBe("Novo agendamento");
    const events = buildPushEvents({ appointments: [appointment] }, {
      appointments: [{ ...appointment, status: "concluido" }],
    }, 3);
    expect(events[0]).toMatchObject({ title: "Comanda finalizada", professionalId: "p1", appointmentId: "a1" });
  });
  it("identifica mudança de valor e ignora dados iguais", () => {
    expect(buildPushEvents({ appointments: [appointment] }, { appointments: [appointment] }, 3)).toHaveLength(0);
    expect(buildPushEvents({ appointments: [appointment] }, {
      appointments: [{ ...appointment, price: 50 }],
    }, 4)[0]?.title).toBe("Comanda atualizada");
  });
  it("classifica alterações de outras áreas", () => {
    expect(buildPushEvents({}, { products: [{ id: "x" }] }, 5)[0]).toMatchObject({
      title: "Produto adicionado", permission: "inventory",
    });
  });
  it("associa bônus ao profissional e identifica alterações na espera", () => {
    const events = buildPushEvents({}, {
      professionalBonuses: [{ id: "b1", professionalId: "p1" }],
      waitingList: [{ id: "w1" }],
    }, 6);
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: "Bônus profissional adicionado", professionalId: "p1", permission: "commissions" }),
      expect.objectContaining({ title: "Lista de espera adicionada", permission: "agenda" }),
    ]));
  });
});

