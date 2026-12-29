import type { Client } from "./types";

const normalizedName = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
const phoneDigits = (value: string) => value.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");

export function possibleClientMatches(clients: Client[], name: string, phone: string) {
  const normalized = normalizedName(name);
  const digits = phoneDigits(phone);
  return clients.flatMap((client) => {
    const samePhone = digits.length >= 10 && phoneDigits(client.phone ?? "") === digits;
    const sameName = Boolean(normalized && normalizedName(client.name) === normalized);
    return samePhone || sameName ? [{ client, samePhone, sameName }] : [];
  }).sort((a, b) => Number(b.samePhone) - Number(a.samePhone));
}
