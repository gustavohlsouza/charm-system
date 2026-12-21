import type { CharmData } from "./types";

export class WorkspaceMergeConflict extends Error {
  constructor() {
    super("As mesmas informações foram alteradas em outro acesso. Revise os dados antes de salvar novamente.");
    this.name = "WorkspaceMergeConflict";
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}
function same(left: unknown, right: unknown) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}
function hasId(value: unknown): value is Record<string, unknown> & { id: string } {
  return record(value) && typeof value["id"] === "string";
}

function mergeValue(base: unknown, local: unknown, remote: unknown, path: string[]): unknown {
  if (same(base, local)) return remote;
  if (same(base, remote) || same(local, remote)) return local;
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)) {
    const all = [...base, ...local, ...remote] as unknown[];
    const field = path[path.length - 1];
    if ((field === "days" || field === "blockedDates") &&
      all.every((item) => typeof item === "string" || typeof item === "number")) {
      const removed = new Set(base.filter((item) => !local.includes(item)));
      const added = local.filter((item) => !base.includes(item));
      return [...new Set([...remote.filter((item) => !removed.has(item)), ...added])].sort();
    }
    if (all.every(hasId)) {
      const index = (items: unknown[]) => new Map(items.filter(hasId).map((item) => [item.id, item]));
      const before = index(base), mine = index(local), latest = index(remote);
      const ids = [...new Set([...latest.keys(), ...mine.keys(), ...before.keys()])];
      const result = ids.flatMap((id) => {
        const value = mergeValue(before.get(id), mine.get(id), latest.get(id), [...path, id]);
        return value === undefined ? [] : [value];
      });
      if (field === "auditLog") {
        return result.filter(record).sort((a, b) => String(b["at"]).localeCompare(String(a["at"]))).slice(0, 2000);
      }
      return result;
    }
  }
  if (record(base) && record(local) && record(remote)) {
    const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)]);
    return Object.fromEntries([...keys].flatMap((key) => {
      const value = mergeValue(base[key], local[key], remote[key], [...path, key]);
      return value === undefined ? [] : [[key, value]];
    }));
  }
  throw new WorkspaceMergeConflict();
}

export function mergeWorkspace(base: CharmData, local: CharmData, remote: CharmData): CharmData {
  return mergeValue(base, local, remote, []) as CharmData;
}
