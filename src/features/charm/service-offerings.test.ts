import { describe, expect, it } from "vitest";
import { offersService } from "./logic";

describe("serviços oferecidos pela profissional", () => {
  it("mantém o catálogo legado até a configuração explícita", () => {
    const professional = { id: "p", name: "Ana", specialty: "Unhas", phone: "", color: "rose" as const, commission: 30, active: true };
    expect(offersService(professional, "corte")).toBe(true);
    expect(offersService({ ...professional, serviceIds: [] }, "corte")).toBe(false);
    expect(offersService({ ...professional, serviceIds: ["gel"] }, "gel")).toBe(true);
    expect(offersService({ ...professional, serviceIds: ["gel"] }, "corte")).toBe(false);
  });
});

