import { beforeEach, describe, expect, it } from "vitest";
import { createDemo } from "./demo";
import { localRepository } from "./storage";
describe("Local browser repository", () => {
  beforeEach(() => localStorage.clear());
  it("persists edits across reads in the same browser", () => {
    const data = createDemo();
    data.clients.push({
      id: "new-client",
      name: "Cliente fictícia",
      phone: "(11) 90000-9999",
      email: "ficticia@example.com",
      birthday: "",
      notes: "",
    });
    localRepository.write(data);
    expect(localRepository.read()?.clients.find((c) => c.id === "new-client")?.name).toBe(
      "Cliente fictícia",
    );
  });
  it("has no stored data before the first local save", () => {
    expect(localRepository.read()).toBeNull();
  });
  it("rejects invalid stored data instead of crashing a screen", () => {
    localStorage.setItem("charm-data-v1", JSON.stringify({ clients: "invalid" }));
    expect(() => localRepository.read()).toThrow();
  });
});
