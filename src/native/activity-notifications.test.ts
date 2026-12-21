import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "@/features/charm/demo";
import type { Appointment } from "@/features/charm/types";
import { appointmentNotices, visibleAppointments } from "./activity-notifications";

const appointment: Appointment = {
  id: "a1", clientId: "c1", professionalId: "p1", serviceId: "s1",
  date: "2026-12-19", time: "10:00", duration: 60, price: 45,
  status: "confirmado", notes: "",
};
const now = new Date("2026-12-19T09:00:00");
const data = createEmptyWorkspace();

describe("avisos da agenda", () => {
  it("identifica um novo agendamento e a finalização", () => {
    expect(appointmentNotices(new Map(), [appointment], data, now)[0]?.kind).toBe("created");
    const previous = new Map([[appointment.id, appointment]]);
    expect(appointmentNotices(previous, [{ ...appointment, status: "concluido" }], data, now)[0]?.kind)
      .toBe("completed");
  });
  it("avisa sobre horários próximos e ignora atendimentos concluídos", () => {
    const previous = new Map([[appointment.id, appointment]]);
    const near = new Date("2026-12-19T09:50:00");
    expect(appointmentNotices(previous, [appointment], data, near).map((item) => item.kind)).toEqual(["reminder"]);
    expect(appointmentNotices(previous, [{ ...appointment, status: "concluido" }], data, near)
      .map((item) => item.kind)).toEqual(["completed"]);
  });
  it("limita os avisos do profissional aos próprios atendimentos", () => {
    const workspace = { ...data, appointments: [appointment, { ...appointment, id: "a2", professionalId: "p2" }] };
    expect(visibleAppointments(workspace, "professional", "p1")).toHaveLength(1);
    expect(visibleAppointments(workspace, "professional", null)).toHaveLength(0);
    expect(visibleAppointments(workspace, "manager", null)).toHaveLength(2);
  });
});
