import { describe, expect, it } from "vitest";
import { possibleClientMatches } from "./client-matches";
import type { Client } from "./types";

const clients: Client[] = [{ id: "1", name: "Márcia Silva", phone: "(11) 99999-1234", email: "", birthday: "", notes: "" }];
describe("possíveis clientes duplicados", () => {
  it("compara nome sem acento e sem diferença de caixa", () => {
    expect(possibleClientMatches(clients, " marcia  silva ", "")[0]).toMatchObject({ sameName: true, samePhone: false });
  });
  it("reconhece telefone com código do país e pontuação", () => {
    expect(possibleClientMatches(clients, "Outro nome", "+55 11 99999-1234")[0]).toMatchObject({ samePhone: true });
  });
  it("não confunde números incompletos", () => {
    expect(possibleClientMatches(clients, "Outra", "9999")).toHaveLength(0);
  });
});
