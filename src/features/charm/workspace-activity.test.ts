import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { workspaceNotices } from "./workspace-activity";
import { appointmentNotices } from "./activity-notifications";
import type { Appointment } from "./types";

describe("avisos de atividade", () => {
  it("avisa sobre alterações de cadastros apenas com acesso à área", () => {
    const before = createEmptyWorkspace();
    const after = { ...before, clients: [{ id: "c1", name: "Teste", phone: "", email: "", birthday: "", notes: "" }] };
    expect(workspaceNotices(before, after, "manager", { clients: true })[0]?.title).toBe("Cliente adicionado");
    expect(workspaceNotices(before, after, "manager", {})).toHaveLength(0);
    expect(workspaceNotices(before, after, "professional", { clients: true })).toHaveLength(0);
  });
  it("mostra valor recebido e saldo em aberto ao finalizar uma comanda", () => {
    const data = createEmptyWorkspace();
    const appointment: Appointment = {
      id: "a", clientId: "c", professionalId: "p", serviceId: "s",
      date: "2026-12-22", time: "10:00", duration: 60, price: 75, status: "concluido", notes: "",
      payments: [{ method: "Pix", amount: 20 }],
    };
    const notices = appointmentNotices(new Map(), [appointment], {
      ...data,
      clients: [{ id: "c", name: "Amanda", phone: "", email: "", birthday: "", notes: "" }],
      professionals: [{ id: "p", name: "Alexandra", specialty: "Unhas", phone: "", color: "rose", commission: 30, active: true }],
    });
    expect(notices[0]).toMatchObject({
      title: "Comanda finalizada",
      detail: expect.stringContaining("Em aberto"),
    });
  });
  it("diz pagamento concluído quando o total foi pago", () => {
    const data = createEmptyWorkspace();
    const appointment: Appointment = {
      id: "a", clientId: "c", professionalId: "p", serviceId: "s",
      date: "2026-12-22", time: "10:00", duration: 60, price: 75, status: "concluido", notes: "",
      payments: [{ method: "Pix", amount: 75 }],
    };
    const notice = appointmentNotices(new Map(), [appointment], data)[0];
    expect(notice?.title).toBe("Pagamento concluído");
    expect(notice?.detail).toContain("75,00");
  });
  it("identifica alteração de valor na comanda", () => {
    const data = createEmptyWorkspace();
    const appointment: Appointment = {
      id: "a", clientId: "c", professionalId: "p", serviceId: "s",
      date: "2026-12-22", time: "10:00", duration: 60, price: 45, status: "confirmado", notes: "",
    };
    const notices = appointmentNotices(new Map([["a", appointment]]), [{ ...appointment, price: 50 }], data);
    expect(notices[0]?.kind).toBe("changed");
  });
});
