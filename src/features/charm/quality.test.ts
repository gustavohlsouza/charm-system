import { describe, expect, it } from "vitest";
import { createDemo } from "./demo";
import { inspectData } from "./quality";

describe("data quality review", () => {
  it("flags duplicate appointments, old unprocessed work, and stock below minimum", () => {
    const data = createDemo("2026-12-02");
    const appointment = data.appointments.find((item) => item.id === "a4");
    if (!appointment) throw new Error("Demo appointment a4 is required");
    data.appointments.push({ ...appointment, id: "overlap", time: "11:00" });
    const product = data.products[0];
    if (!product) throw new Error("A demo product is required");
    data.products[0] = { ...product, quantity: product.minimum };
    const issues = inspectData(data, "2026-12-15");
    expect(issues.map((item) => item.title)).toContain("Horários sobrepostos");
    expect(issues.map((item) => item.title)).toContain("Atendimento passado sem baixa");
    expect(issues.map((item) => item.title)).toContain("Abaixo do mínimo");
  });

  it("detects payments above command total, invalid records, and duplicate client phone", () => {
    const data = createDemo("2026-12-02");
    const appointment = data.appointments.find((item) => item.id === "a1");
    const client = data.clients[1];
    if (!appointment || !client) throw new Error("Expected demo data is missing");
    appointment.payments = [{ method: "Pix", amount: appointment.price + 1 }];
    client.phone = data.clients[0]?.phone ?? client.phone;
    data.products[0] = { ...data.products[0]!, quantity: -1 };
    const issues = inspectData(data, "2026-12-02");
    expect(issues.map((item) => item.title)).toContain("Pagamentos acima do total");
    expect(issues.map((item) => item.title)).toContain("Telefone repetido");
    expect(issues.map((item) => item.title)).toContain("Estoque negativo");
  });

  it("reports a clean dataset without issues", () => {
    const data = createDemo("2026-12-02");
    const onlyCompleted = data.appointments.filter((item) => item.status === "concluido");
    data.appointments = onlyCompleted.filter(
      (item, index) =>
        onlyCompleted.findIndex(
          (other) =>
            other.date === item.date &&
            other.professionalId === item.professionalId &&
            other.time === item.time,
        ) === index,
    );
    data.products = data.products.map((item) => ({ ...item, quantity: item.minimum + 1 }));
    expect(inspectData(data, "2026-12-02")).toEqual([]);
  });
});
