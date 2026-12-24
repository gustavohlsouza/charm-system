import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { defaultLoyalty, executiveMetrics, financialForecast, issueLoyalty, loyaltyBalancePoints, paidEligible } from "./executive";
import type { Appointment } from "./types";

const appointment: Appointment = { id:"a", clientId:"c", professionalId:"p", serviceId:"s",
  date:"2026-12-02", time:"10:00", duration:60, price:100, status:"concluido", notes:"",
  payments:[{ method:"Pix", amount:100 }] };
function fixture() {
  const data = createEmptyWorkspace();
  data.clients = [{ id:"c", name:"Cliente", phone:"", email:"", birthday:"", notes:"" }];
  data.professionals = [{ id:"p", name:"Profissional", specialty:"", phone:"", color:"sage", commission:30, active:true,
    availability:{ days:[3], start:"09:00", end:"12:00", blockedDates:[] } }];
  data.services = [{ id:"s", name:"Serviço", category:"unhas", duration:60, price:100, color:"sage", active:true }];
  data.appointments = [appointment];
  return data;
}
describe("Indicadores e fidelidade", () => {
  it("calcula ocupação sem contar horários sobrepostos duas vezes", () => {
    const data = fixture();
    data.appointments.push({ ...appointment, id:"b", time:"10:30" });
    const metrics = executiveMetrics(data,"2026-12-02","2026-12-02");
    expect(metrics.professionals[0]?.occupied).toBe(90);
    expect(metrics.professionals[0]?.capacity).toBe(180);
  });
  it("emite cashback uma vez e cria vale sem registrar receita", () => {
    const data = fixture();
    const next = issueLoyalty(data,"c","cashback","2026-12-02","award","a");
    expect(next.management?.commerce?.sales[0]?.amount).toBe(5);
    expect(next.transactions).toHaveLength(0);
    expect(issueLoyalty(next,"c","cashback","2026-12-02","other","a")).toBe(next);
  });
  it("resgata pontos e exclui pagamentos pré-pagos", () => {
    const data = fixture();
    expect(paidEligible({ ...appointment, payments:[{ method:"Crédito pré-pago", amount:100 }] },data)).toBe(0);
    const next = issueLoyalty(data,"c","pontos","2026-12-02","award");
    expect(next).toBe(data);
    expect(loyaltyBalancePoints(data,"c",defaultLoyalty())).toBe(10);
  });
  it("projeta apenas agenda futura e contas abertas no intervalo", () => {
    const data = fixture();
    data.appointments.push({ ...appointment, id:"b", status:"confirmado", payments:[] });
    expect(financialForecast(data,"2026-12-02","2026-12-31").net).toBe(100);
  });
});
