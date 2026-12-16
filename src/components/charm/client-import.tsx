import { useState, type ChangeEvent } from "react";
import { FileUp, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCharm } from "@/features/charm/store";
import { normalized } from "@/features/charm/logic";
import type { Client } from "@/features/charm/types";

type ImportedClient = Omit<Client, "id">;
interface ImportPreview {
  clients: ImportedClient[];
  duplicates: number;
  invalid: number;
}
const months = [
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
function phoneDigits(value: string) {
  return value.replace(/\D/g, "");
}
function sameClient(left: ImportedClient, right: Pick<Client, "name" | "phone">) {
  const sameName =
    normalized(left.name).replace(/\s+/g, " ").trim() ===
    normalized(right.name).replace(/\s+/g, " ").trim();
  const leftPhone = phoneDigits(left.phone);
  const rightPhone = phoneDigits(right.phone);
  return sameName && (!leftPhone || !rightPhone || leftPhone === rightPhone);
}
function parseLegacyClientList(source: string): ImportPreview {
  const cleanSource = source.replace(/^\uFEFF/, "");
  const lines = cleanSource.split(/\r?\n/);
  const hasTabularRows = lines.some((line) => line.trim() && line.includes("\t"));
  const records: string[] = [];
  if (hasTabularRows) {
    let current: string[] = [];
    const finish = () => {
      if (current.length) records.push(current.join("\n"));
      current = [];
    };
    for (const line of lines) {
      if (!line.trim()) {
        finish();
      } else if (line.includes("\t")) {
        finish();
        current = [line];
      } else if (current.length) {
        current.push(line);
      }
    }
    finish();
  } else {
    records.push(
      ...cleanSource
        .split(/\r?\n(?:[\t ]*\r?\n)+/)
        .map((record) => record.trim())
        .filter(Boolean),
    );
  }
  const clients: ImportedClient[] = [];
  let duplicates = 0;
  let invalid = 0;
  for (const record of records) {
    const lines = record.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const cells = lines.flatMap((line) => line.split("\t").map((cell) => cell.trim())).filter(Boolean);
    const name = cells[0]?.trim();
    if (!name) {
      invalid += 1;
      continue;
    }
    const values = cells.slice(1);
    const phones = values.flatMap((value) => {
      const match = value.match(/^\s*(cel(?:ular)?|tel(?:efone)?)\s*:\s*(.*?)\s*$/i);
      if (!match) return [];
      const candidate = match[2].replace(/\s*whatsapp.*$/i, "").trim();
      return [{ kind: match[1].toLowerCase().startsWith("cel") ? "cel" : "tel", value: candidate }];
    });
    const phone =
      phones.find((item) => item.kind === "cel" && phoneDigits(item.value).length >= 10)?.value ??
      phones.find((item) => phoneDigits(item.value).length >= 10)?.value ??
      phones[0]?.value ??
      "";
    let email = "";
    let birthday = "";
    const notes: string[] = [];
    for (const value of values) {
      const emailMatch = value.match(/^e-?mail\s*:\s*(.+)$/i);
      if (emailMatch) {
        const candidate = emailMatch[1].trim();
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) email = candidate;
        continue;
      }
      const birthdayMatch = value.match(/\b(\d{1,2})\s+de\s+([\p{L}]+)\s+de\s+(\d{4})\b/iu);
      if (birthdayMatch) {
        const monthIndex = months.indexOf(normalized(birthdayMatch[2]));
        if (monthIndex >= 0) {
          birthday = `${birthdayMatch[3]}-${String(monthIndex + 1).padStart(2, "0")}-${birthdayMatch[1].padStart(2, "0")}`;
          continue;
        }
      }
      if (/^(?:cel(?:ular)?|tel(?:efone)?)\s*:/i.test(value)) continue;
      const demographic = normalized(value).replace(/[.!:]/g, "").trim();
      if (["feminino", "masculino", "prefiro nao dizer"].includes(demographic)) continue;
      if (/^e-?mail\s*:/i.test(value)) continue;
      if (value) notes.push(value);
    }
    const client: ImportedClient = {
      name,
      phone,
      email,
      birthday,
      notes: [...new Set(notes)].join(" · "),
    };
    if (clients.some((existing) => sameClient(client, existing))) {
      duplicates += 1;
      continue;
    }
    clients.push(client);
  }
  return { clients, duplicates, invalid };
}
export function ClientImportControl() {
  const { data, update } = useCharm();
  const [open, setOpen] = useState(false);
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const existingDuplicates = (clients: ImportedClient[]) =>
    clients.filter((client) => data.clients.some((existing) => sameClient(client, existing))).length;
  const availableClients = preview
    ? preview.clients.filter((client) => !data.clients.some((existing) => sameClient(client, existing)))
    : [];
  const duplicateCount = (preview?.duplicates ?? 0) + existingDuplicates(preview?.clients ?? []);
  const analyze = (text: string) => {
    setRawText(text);
    setError("");
    const result = parseLegacyClientList(text);
    setPreview(result);
    if (!result.clients.length)
      setError("Não encontrei clientes nesse arquivo. Use a lista em texto exportada pelo outro sistema.");
  };
  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      analyze(await file.text());
    } catch {
      setError("Não foi possível ler o arquivo. Tente salvá-lo como texto UTF-8 e importar novamente.");
      setPreview(null);
    }
  };
  const close = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setRawText("");
      setPreview(null);
      setError("");
    }
  };
  const importClients = () => {
    if (!preview || !availableClients.length || saving) return;
    setSaving(true);
    const records = availableClients.map((client) => ({ ...client, id: crypto.randomUUID() }));
    const saved = update(
      (current) => {
        const newClients = records.filter(
          (client) => !current.clients.some((existing) => sameClient(client, existing)),
        );
        return newClients.length ? { ...current, clients: [...current.clients, ...newClients] } : current;
      },
      `${records.length} clientes importados da lista`,
    );
    setSaving(false);
    if (saved) close(false);
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <FileUp /> Importar clientes
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="dialog-scroll max-w-[700px]">
          <DialogHeader>
            <DialogTitle>Importar clientes</DialogTitle>
            <DialogDescription>
              Selecione o arquivo de texto exportado ou cole o conteúdo. O Charm identifica nome, telefone, e-mail, aniversário e observações, e remove duplicatas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-muted/20 p-4 text-sm hover:bg-muted/40">
              <Upload className="size-4 text-primary" />
              <span><strong>Escolher arquivo</strong><span className="ml-1 text-muted-foreground">.txt, .tsv ou .csv</span></span>
              <input className="sr-only" type="file" accept=".txt,.tsv,.csv,text/plain,text/csv" onChange={(event) => void onFile(event)} />
            </label>
            <div className="space-y-2">
              <label htmlFor="client-import-text" className="text-xs font-medium">Ou cole aqui a lista exportada</label>
              <textarea
                id="client-import-text"
                className="form-input min-h-36 resize-y text-xs"
                value={rawText}
                onChange={(event) => {
                  setRawText(event.target.value);
                  setPreview(null);
                  setError("");
                }}
                placeholder={"Adriana Alaminos\tCel: (11) 99626-6819\nFeminino"}
              />
              <Button type="button" variant="secondary" onClick={() => analyze(rawText)} disabled={!rawText.trim()}>
                Analisar lista
              </Button>
            </div>
            {error && <p role="alert" className="form-error">{error}</p>}
            {preview && !error && (
              <section className="space-y-3 rounded-xl border bg-card p-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div><strong className="block text-lg">{availableClients.length}</strong><span className="text-[11px] text-muted-foreground">novos clientes</span></div>
                  <div><strong className="block text-lg">{duplicateCount}</strong><span className="text-[11px] text-muted-foreground">duplicatas ignoradas</span></div>
                  <div><strong className="block text-lg">{preview.invalid}</strong><span className="text-[11px] text-muted-foreground">linhas inválidas</span></div>
                </div>
                <div className="max-h-44 divide-y overflow-y-auto rounded-lg border px-3">
                  {availableClients.slice(0, 12).map((client, index) => (
                    <div key={`${client.name}-${index}`} className="flex justify-between gap-3 py-2 text-xs">
                      <span className="truncate">{client.name}</span>
                      <span className="shrink-0 text-muted-foreground">{client.phone || "Sem telefone"}</span>
                    </div>
                  ))}
                  {availableClients.length > 12 && (
                    <p className="py-2 text-center text-[11px] text-muted-foreground">
                      E mais {availableClients.length - 12} clientes…
                    </p>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Os dados só serão salvos no espaço do salão quando você confirmar a importação. Informações de gênero não são armazenadas pelo Charm.
                </p>
              </section>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => close(false)}>Cancelar</Button>
            <Button onClick={importClients} disabled={!availableClients.length || saving}>
              {saving ? "Importando…" : `Importar ${availableClients.length} clientes`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
