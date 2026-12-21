import { describe, expect, it } from "vitest";
import { createEmptyWorkspace } from "./demo";
import { mergeWorkspace, WorkspaceMergeConflict } from "./workspace-merge";
import type { CharmData, Professional } from "./types";

const professional: Professional = {
  id: "p1", name: "Ana", specialty: "Cabelo", phone: "", color: "sage", commission: 30,
  active: true, availability: { days: [1, 2], start: "09:00", end: "18:00", blockedDates: [] },
};
const base: CharmData = { ...createEmptyWorkspace(), professionals: [professional] };
function withDays(days: number[]): CharmData {
  return { ...base, professionals: [{ ...professional, availability: { ...professional.availability!, days } }] };
}

describe("alterações simultâneas do salão", () => {
  it("preserva dias adicionados em acessos diferentes", () => {
    const merged = mergeWorkspace(base, withDays([1, 2, 3]), withDays([1, 2, 5]));
    expect(merged.professionals[0]?.availability?.days).toEqual([1, 2, 3, 5]);
  });
  it("preserva mudanças em campos e registros diferentes", () => {
    const local = withDays([1, 2, 3]);
    const remote = { ...base, professionals: [{ ...professional, specialty: "Unhas" }] };
    const merged = mergeWorkspace(base, local, remote);
    expect(merged.professionals[0]).toMatchObject({ specialty: "Unhas", availability: { days: [1, 2, 3] } });
  });
  it("pede revisão quando o mesmo campo recebe valores diferentes", () => {
    const local = { ...base, professionals: [{ ...professional, name: "Ana Maria" }] };
    const remote = { ...base, professionals: [{ ...professional, name: "Ana Paula" }] };
    expect(() => mergeWorkspace(base, local, remote)).toThrow(WorkspaceMergeConflict);
  });
  it("não recria um profissional removido enquanto era editado", () => {
    expect(() => mergeWorkspace(base, withDays([1, 2, 3]), { ...base, professionals: [] }))
      .toThrow(WorkspaceMergeConflict);
  });
});
