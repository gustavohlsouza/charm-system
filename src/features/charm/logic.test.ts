import { describe, expect, it } from "vitest";
import {
  completeAppointment,
  conflictingAppointment,
  periodTotals,
  serviceProductUsage,
  appointmentCommission,
  commissionLedger,
} from "./logic";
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
  it("rejects appointments outside a professional's working hours or on a blocked day", () => {
    const professional = {
      id: "p1",
      name: "Equipe",
      specialty: "Cabelo",
      phone: "",
      color: "sage" as const,
      commission: 30,
      active: true,
      availability: {
        days: [1, 2, 3, 4, 5],
        start: "09:00",
        end: "18:00",
        blockedDates: ["2026-12-03"],
      },
    };
    expect(
      conflictingAppointment(
        { ...appointment, date: "2026-12-02", time: "08:30" },
        [],
        [professional],
      )?.id,
    ).toBe("outside-availability");
    expect(
      conflictingAppointment(
        { ...appointment, date: "2026-12-03", time: "10:00" },
        [],
        [professional],
      )?.id,
    ).toBe("outside-availability");
  });
});
describe("Completed appointments and finance", () => {
  it("offers a corresponding income with the original date and price", () => {
    const data = createDemo("2026-12-02");
    data.appointments = data.appointments.map((item) =>
      item.id === "a4" ? { ...item, payments: [{ method: "Pix", amount: 280 }] } : item,
    );
    const next = completeAppointment(data, "a4", true);
    expect(next.appointments.find((a) => a.id === "a4")?.status).toBe("concluido");
    expect(next.transactions.find((t) => t.appointmentId === "a4")).toMatchObject({
      amount: 280,
      date: "2026-12-02",
      type: "entrada",
    });
  });
  it("does not duplicate income when completion is repeated", () => {
    const demo = createDemo();
    demo.appointments = demo.appointments.map((item) =>
      item.id === "a4" ? { ...item, payments: [{ method: "Pix", amount: 280 }] } : item,
    );
    const data = completeAppointment(completeAppointment(demo, "a4", true), "a4", true);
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
  it("allocates discounts and manual total adjustments across service and retail lines proportionally", () => {
    const data = createDemo("2026-12-02");
    data.professionals = data.professionals.map((person) =>
      person.id === "p1" ? { ...person, commission: 50 } : person,
    );
    const item = data.appointments.find((appointment) => appointment.id === "a1");
    if (!item) throw new Error("Demo appointment a1 is required");
    const adjusted = {
      ...item,
      servicePrices: [100],
      products: [{ productId: "pr1", quantity: 1, unitPrice: 50 }],
      discount: 15,
      surcharge: 0,
      price: 120,
    };
    delete adjusted.commissionAmount;
    expect(appointmentCommission(adjusted, data)).toBe(40);
  });
  it("subtracts partial commission payments from the selected earning period", () => {
    const data = createDemo("2026-12-02");
    data.appointments = data.appointments.filter((appointment) => appointment.id === "a1");
    data.commissionPayments = [
      {
        id: "pay-1",
        professionalId: "p1",
        amount: 20,
        date: "2026-12-10",
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
        note: "Adiantamento",
      },
    ];
    expect(commissionLedger(data, "p1", "2026-12-01", "2026-12-31")).toMatchObject({
      earned: 52.5,
      paid: 20,
      balance: 32.5,
    });
  });
  it("keeps a completed appointment's commission fixed when rates later change", () => {
    const data = createDemo("2026-12-02");
    const completed = completeAppointment(data, "a1", false);
    const original = completed.appointments.find((item) => item.id === "a1")?.commissionAmount;
    completed.professionals = completed.professionals.map((person) =>
      person.id === "p1" ? { ...person, commission: 90 } : person,
    );
    expect(completed.appointments.find((item) => item.id === "a1")?.commissionAmount).toBe(
      original,
    );
    expect(periodTotals(completed, "2026-12-02", "2026-12-02").commissions).toBeGreaterThan(0);
  });
  it("sums configured product usage across services", () => {
    const data = createDemo();
    data.products = [
      {
        id: "prod1",
        name: "Tintura",
        category: "Cabelo",
        quantity: 10,
        minimum: 1,
        cost: 1,
        price: 2,
      },
    ];
    data.services = data.services.map((service) =>
      service.id === "s1"
        ? { ...service, productUsage: [{ productId: "prod1", quantity: 0.5, unitPrice: 0 }] }
        : service,
    );
    expect(serviceProductUsage(["s1", "s1"], data)).toMatchObject([
      { productId: "prod1", quantity: 1, unitPrice: 1 },
    ]);
  });
  it("deducts service product usage and saves the commission on completion", () => {
    const data = createDemo("2026-12-02");
    data.products = [
      {
        id: "prod1",
        name: "Tintura",
        category: "Cabelo",
        quantity: 2,
        minimum: 1,
        cost: 1,
        price: 2,
      },
    ];
    data.services = data.services.map((service) =>
      service.id === "s1"
        ? { ...service, productUsage: [{ productId: "prod1", quantity: 0.5, unitPrice: 0 }] }
        : service,
    );
    const completed = completeAppointment(data, "a1", false);
    expect(completed.products[0]?.quantity).toBe(1.5);
    expect(completed.stockMovements[0]?.reason).toContain("Consumo do serviço");
    expect(completed.appointments.find((item) => item.id === "a1")?.commissionAmount).toBe(52.5);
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
