import { describe, expect, it } from "vitest";
import { completeAppointment, conflictingAppointment, periodTotals } from "./logic";
import { createDemo } from "./demo";
import type { Appointment } from "./types";
const appointment: Appointment = {
  id: "candidate",
  clientId: "c1",
  serviceId: "s1",
  professionalId: "p1",
  date: "2026-12-02",
  time: "10:00",
  duration: 60,
  price: 150,
  status: "confirmado",
  notes: "",
};
describe("Appointment conflict prevention", () => {
  it("rejects an overlapping appointment for the same professional, accounting for duration", () => {
    const existing = { ...appointment, id: "existing", time: "09:30", duration: 60 };
    expect(conflictingAppointment(appointment, [existing])?.id).toBe("existing");
  });
  it("allows consecutive appointments with no overlap", () => {
    expect(
      conflictingAppointment(appointment, [{ ...appointment, id: "existing", time: "09:00" }]),
    ).toBeUndefined();
  });
  it("allows simultaneous appointments for different professionals", () => {
    expect(
      conflictingAppointment(appointment, [
        { ...appointment, id: "existing", professionalId: "p2" },
      ]),
    ).toBeUndefined();
  });
  it("does not block time with canceled appointments", () => {
    expect(
      conflictingAppointment(appointment, [
        { ...appointment, id: "existing", status: "cancelado" },
      ]),
    ).toBeUndefined();
  });
  it("does not conflict with itself when editing", () => {
    expect(conflictingAppointment(appointment, [appointment])).toBeUndefined();
  });
});
describe("Completed appointments and finance", () => {
  it("offers a corresponding income with the original date and price", () => {
    const data = createDemo("2026-12-02");
    const next = completeAppointment(data, "a4", true);
    expect(next.appointments.find((a) => a.id === "a4")?.status).toBe("concluido");
    expect(next.transactions.find((t) => t.appointmentId === "a4")).toMatchObject({
      amount: 280,
      date: "2026-12-02",
      type: "entrada",
    });
  });
  it("does not duplicate income when completion is repeated", () => {
    const data = completeAppointment(completeAppointment(createDemo(), "a4", true), "a4", true);
    expect(data.transactions.filter((t) => t.appointmentId === "a4")).toHaveLength(1);
  });
  it("allows completion without creating income", () => {
    const data = completeAppointment(createDemo(), "a4", false);
    expect(data.appointments.find((a) => a.id === "a4")?.status).toBe("concluido");
    expect(data.transactions.filter((t) => t.appointmentId === "a4")).toHaveLength(0);
  });
  it("calculates commissions only from completed appointments using the professional percentage", () => {
    const data = createDemo("2026-12-02");
    const totals = periodTotals(data, "2026-12-02", "2026-12-02");
    expect(totals.commissions).toBe(150 * 0.35 + 55 * 0.4);
  });
  it("uses a professional's service-specific commission and falls back to their default", () => {
    const data = createDemo("2026-12-02");
    data.professionals = data.professionals.map((person) =>
      person.id === "p1" ? { ...person, commissionByService: { s1: 50 } } : person,
    );
    const totals = periodTotals(data, "2026-12-02", "2026-12-02");
    expect(totals.commissions).toBe(150 * 0.5 + 55 * 0.4);
  });
  it("filters totals inclusively by date and subtracts expenses from income", () => {
    const totals = periodTotals(createDemo("2026-12-02"), "2026-12-02", "2026-12-02");
    expect(totals.income).toBe(205);
    expect(totals.expenses).toBe(320);
    expect(totals.balance).toBe(-115);
  });
  it("preserves historical appointments when professionals or services are deactivated", () => {
    const data = createDemo();
    data.professionals = data.professionals.map((p) => ({ ...p, active: false }));
    data.services = data.services.map((s) => ({ ...s, active: false }));
    expect(periodTotals(data, "2026-12-02", "2026-12-02").completed).toHaveLength(2);
    expect(data.appointments.find((a) => a.id === "a1")?.serviceId).toBe("s1");
  });
});
