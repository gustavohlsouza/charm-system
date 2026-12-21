import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { closingSnapshot, managementMetrics, nextMonth, outstanding, priorMonthToDate } from "./management";
import { appointmentCommission, completeAppointment } from "./logic";
import type { Appointment } from "./types";

const fixture = () => {
  const data = createEmptyWorkspace();
  const service = data.services[0]!;
  data.professionals = [{ id: "p", name: "Ana", specialty: "", phone: "", color: "sage", commission: 30, active: true }];
  const appointment: Appointment = { id: "a", clientId: "c", professionalId: "p", serviceId: service.id,
    serviceIds: [service.id], servicePrices: [100], date: "2026-12-21", time: "10:00", duration: 60,
    price: 100, status: "confirmado", notes: "", payments: [{ method: "Pix", amount: 80 }] };
  data.appointments = [appointment];
  return { data, appointment };
};
describe("gestão", () => {
  it("calcula saldo pendente e visitas por dia", () => {
    const { data, appointment } = fixture();
    appointment.status = "concluido";
    data.appointments.push({ ...appointment, id: "b" });
    expect(outstanding(appointment,data)).toBe(20);
    expect(managementMetrics(data,"2026-12-21").newClients).toBe(1);
    expect(closingSnapshot(data,"2026-12-21","gerente","c","agora").completed).toBe(2);
  });
  it("preserva a taxa de comissão ao concluir", () => {
    const { data } = fixture();
    const completed = completeAppointment(data,"a",true);
    const appointment = completed.appointments[0]!;
    completed.professionals[0]!.commission = 50;
    expect(appointmentCommission(appointment,completed)).toBeCloseTo(30);
  });
  it("ajusta datas no fim do mês", () => {
    expect(nextMonth("2026-01-31")).toBe("2026-02-28");
    expect(priorMonthToDate("2026-03-31").end).toBe("2026-02-28");
  });
});
