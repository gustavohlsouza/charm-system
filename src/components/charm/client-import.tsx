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
      const candidate = (match[2] ?? "").replace(/\s*whatsapp.*$/i, "").trim();
      return [{ kind: (match[1] ?? "").toLowerCase().startsWith("cel") ? "cel" : "tel", value: candidate }];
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
        const candidate = (emailMatch[1] ?? "").trim();
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) email = candidate;
        continue;
      }
      const birthdayMatch = value.match(/\b(\d{1,2})\s+de\s+([\p{L}]+)\s+de\s+(\d{4})\b/iu);
      if (birthdayMatch) {
        const monthIndex = months.indexOf(normalized(birthdayMatch[2] ?? ""));
        if (monthIndex >= 0) {
          birthday = `${birthdayMatch[3]}-${String(monthIndex + 1).padStart(2, "0")}-${(birthdayMatch[1] ?? "").padStart(2, "0")}`;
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
function parseDelimitedRows(source: string, forcedDelimiter?: string) {
  const input = source.replace(/^\uFEFF/, "");
  const firstLine = input.split(/\r?\n/, 1)[0] ?? "";
  const delimiter =
    forcedDelimiter ??
    ["\t", ";", ","].sort(
      (a, b) => firstLine.split(b).length - firstLine.split(a).length,
    )[0]!;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const character = input[index]!;
    if (character === '"') {
      if (quoted && input[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && input[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += character;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
function normalizeBirthday(value: string) {
  const input = value.trim();
  const iso = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}-${String(Number(iso[3])).padStart(2, "0")}`;
  const numeric = input.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  if (numeric) return `${numeric[3]}-${(numeric[2] ?? "").padStart(2, "0")}-${(numeric[1] ?? "").padStart(2, "0")}`;
  const longDate = input.match(/\b(\d{1,2})\s+de\s+([\p{L}]+)\s+de\s+(\d{4})\b/iu);
  if (longDate) {
    const monthIndex = months.indexOf(normalized(longDate[2] ?? ""));
    if (monthIndex >= 0) return `${longDate[3]}-${String(monthIndex + 1).padStart(2, "0")}-${(longDate[1] ?? "").padStart(2, "0")}`;
  }
  const serial = Number(input);
  if (Number.isFinite(serial) && serial >= 1 && serial <= 100000) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  }
  return "";
}
function parseSpreadsheetRows(sourceRows: string[][]): ImportPreview {
  const rows = sourceRows
    .map((row) => row.map((cell) => String(cell ?? "").trim()))
    .filter((row) => row.some(Boolean));
  const headerIndex = rows.slice(0, 15).findIndex((row) =>
    row.some((cell) => /^(nome|nomecompleto|nomedacliente|cliente|client|name)$/.test(normalized(cell).replace(/[^a-z0-9]/g, ""))),
  );
  const headers = headerIndex >= 0 ? rows[headerIndex]!.map((cell) => normalized(cell).replace(/[^a-z0-9]/g, "")) : [];
  const findColumn = (patterns: RegExp[]) =>
    headers.findIndex((header) => patterns.some((pattern) => pattern.test(header)));
  const nameColumn = headerIndex >= 0 ? findColumn([/^(nome|nomecompleto|nomedacliente|cliente|client|name)$/]) : 0;
  const phoneColumn = headerIndex >= 0 ? findColumn([/celular|telefone|whatsapp|phone|^cel$/]) : -1;
  const emailColumn = headerIndex >= 0 ? findColumn([/^email$/]) : -1;
  const birthdayColumn = headerIndex >= 0 ? findColumn([/nascimento|aniversario|birthday|datanasc/]) : -1;
  const notesColumn = headerIndex >= 0 ? findColumn([/observacao|observacoes|notas|notes|^obs$/]) : -1;
  const start = headerIndex >= 0 ? headerIndex + 1 : 0;
  const clients: ImportedClient[] = [];
  let duplicates = 0;
  let invalid = 0;
  for (const row of rows.slice(start)) {
    const name = row[nameColumn]?.trim() ?? "";
    if (!name) {
      if (row.some(Boolean)) invalid += 1;
      continue;
    }
    const cells = row.filter(Boolean);
    const phoneValue =
      (phoneColumn >= 0 ? row[phoneColumn] : "") ||
      cells.find((value) => phoneDigits(value).length >= 10 && !value.includes("@")) ||
      "";
    const emailValue =
      (emailColumn >= 0 ? row[emailColumn] : "") ||
      cells.find((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) ||
      "";
    const birthdayValue = birthdayColumn >= 0 ? row[birthdayColumn] ?? "" : "";
    const notes =
      notesColumn >= 0
        ? row[notesColumn] ?? ""
        : cells.filter((value) => {
            if (value === name || value === phoneValue || value === emailValue || value === birthdayValue) return false;
            if (["feminino", "masculino", "prefiro não dizer"].includes(normalized(value).trim())) return false;
            return phoneDigits(value).length < 10 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
          }).join(" · ");
    const client: ImportedClient = {
      name,
      phone: phoneValue.replace(/^(?:cel(?:ular)?|tel(?:efone)?)\s*:\s*/i, "").replace(/\s*whatsapp.*$/i, "").trim(),
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue) ? emailValue : "",
      birthday: normalizeBirthday(birthdayValue),
      notes,
    };
    if (clients.some((existing) => sameClient(client, existing))) {
      duplicates += 1;
      continue;
    }
    clients.push(client);
  }
  return { clients, duplicates, invalid };
}
interface ZipEntry {
  method: number;
  compressedSize: number;
  localOffset: number;
}
function zipEntries(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  const minimum = Math.max(0, buffer.byteLength - 65557);
  let endOffset = -1;
  for (let offset = buffer.byteLength - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) throw new Error("O arquivo XLSX parece incompleto ou inválido.");
  const entryCount = view.getUint16(endOffset + 10, true);
  let offset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < entryCount; index += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(new Uint8Array(buffer, offset + 46, nameLength));
    entries.set(name, { method, compressedSize, localOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
async function unzipEntry(buffer: ArrayBuffer, entry: ZipEntry) {
  const view = new DataView(buffer);
  const offset = entry.localOffset;
  if (view.getUint32(offset, true) !== 0x04034b50) throw new Error("A planilha XLSX parece inválida.");
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const dataStart = offset + 30 + nameLength + extraLength;
  const compressed = buffer.slice(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) return compressed;
  if (entry.method !== 8) throw new Error("A compactação desta planilha não é compatível.");
  if (typeof DecompressionStream === "undefined") throw new Error("Este navegador não abre XLSX. Exporte a planilha como CSV e tente novamente.");
  try {
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(stream).arrayBuffer();
  } catch {
    throw new Error("Não foi possível abrir este XLSX. Exporte a planilha como CSV e tente novamente.");
  }
}
function parseXml(value: string) {
  const document = new DOMParser().parseFromString(value, "application/xml");
  if (document.getElementsByTagName("parsererror").length)
    throw new Error("O arquivo XLSX contém dados inválidos.");
  return document;
}
function descendants(element: Element | Document, name: string) {
  return Array.from(element.getElementsByTagNameNS("*", name));
}
function resolvePackagePath(base: string, target: string) {
  const path = target.startsWith("/") ? target.slice(1) : `${base}/${target}`;
  const parts: string[] = [];
  for (const segment of path.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}
async function readXlsxRows(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const entries = zipEntries(buffer);
  const getText = async (path: string) => {
    const entry = entries.get(path);
    return entry ? new TextDecoder().decode(await unzipEntry(buffer, entry)) : "";
  };
  const workbookText = await getText("xl/workbook.xml");
  if (!workbookText) throw new Error("Não encontrei uma planilha válida dentro do XLSX.");
  const workbook = parseXml(workbookText);
  const firstSheet = descendants(workbook, "sheet")[0];
  if (!firstSheet) throw new Error("A planilha XLSX está vazia.");
  const relationshipId = firstSheet.getAttribute("r:id") ?? "";
  const relationshipsText = await getText("xl/_rels/workbook.xml.rels");
  if (!relationshipsText) throw new Error("Não consegui abrir as abas da planilha XLSX.");
  const relationships = parseXml(relationshipsText);
  const relationship = descendants(relationships, "Relationship").find(
    (item) => item.getAttribute("Id") === relationshipId,
  );
  const sheetPath = resolvePackagePath("xl", relationship?.getAttribute("Target") ?? "worksheets/sheet1.xml");
  const sheetText = await getText(sheetPath);
  if (!sheetText) throw new Error("Não consegui ler a primeira aba da planilha XLSX.");
  const sharedText = await getText("xl/sharedStrings.xml");
  const sharedStrings = sharedText
    ? descendants(parseXml(sharedText), "si").map((item) => descendants(item, "t").map((node) => node.textContent ?? "").join(""))
    : [];
  const sheet = parseXml(sheetText);
  return descendants(sheet, "row").map((row) => {
    const cells: string[] = [];
    for (const cell of descendants(row, "c")) {
      const reference = cell.getAttribute("r") ?? "";
      const letters = reference.match(/^[A-Z]+/i)?.[0] ?? "";
      const column = [...letters.toUpperCase()].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const type = cell.getAttribute("t") ?? "";
      const value = descendants(cell, "v")[0]?.textContent ?? "";
      const output =
        type === "s" ? sharedStrings[Number(value)] ?? "" :
        type === "inlineStr" ? descendants(cell, "t").map((node) => node.textContent ?? "").join("") :
        value;
      if (column >= 0) cells[column] = output;
    }
    return Array.from({ length: cells.length }, (_, index) => cells[index] ?? "");
  });
}
export function ClientImportControl() {
  const { data, update } = useCharm();
  const [open, setOpen] = useState(false);
  const [rawText, setRawText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const existingDuplicates = (clients: ImportedClient[]) =>
    clients.filter((client) => data.clients.some((existing) => sameClient(client, existing))).length;
  const availableClients = preview
    ? preview.clients.filter((client) => !data.clients.some((existing) => sameClient(client, existing)))
    : [];
  const duplicateCount = (preview?.duplicates ?? 0) + existingDuplicates(preview?.clients ?? []);
  const showPreview = (result: ImportPreview) => {
    setPreview(result);
    setError(result.clients.length ? "" : "Não encontrei clientes nesse arquivo. Confira se há uma coluna de nome ou exporte como CSV.");
  };
  const analyze = (text: string) => {
    setRawText(text);
    setError("");
    const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
    const firstCells = firstLine.split("\t").map((cell) => normalized(cell).replace(/[^a-z0-9]/g, ""));
    const hasHeader = firstCells.some((cell) => /^(nome|nomecompleto|nomedacliente|cliente|client|name)$/.test(cell));
    const hasDelimitedColumns =
      (!firstLine.includes("\t") && (firstLine.includes(";") || firstLine.includes(","))) ||
      hasHeader;
    showPreview(
      hasDelimitedColumns
        ? parseSpreadsheetRows(parseDelimitedRows(text))
        : parseLegacyClientList(text),
    );
  };
  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    setReadingFile(true);
    setError("");
    try {
      if (extension === "xls") {
        throw new Error("O formato antigo .xls não é compatível. Salve a planilha como .xlsx ou .csv.");
      }
      if (extension === "xlsx") {
        setRawText("");
        showPreview(parseSpreadsheetRows(await readXlsxRows(file)));
      } else {
        const text = await file.text();
        setRawText("");
        if (extension === "csv" || extension === "tsv") {
          const rows = parseDelimitedRows(text, extension === "tsv" ? "\t" : undefined);
          showPreview(parseSpreadsheetRows(rows));
        } else analyze(text);
      }
    } catch (error) {
      setPreview(null);
      setError(error instanceof Error ? error.message : "Não foi possível ler o arquivo.");
    } finally {
      setReadingFile(false);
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
              Selecione um arquivo XLSX, CSV, TSV ou TXT, ou cole o conteúdo. O Charm identifica nome, telefone, e-mail, aniversário e observações, mostra uma prévia e ignora duplicatas. Para Excel antigo (.xls), salve como XLSX ou CSV.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-primary/40 bg-muted/20 p-4 text-sm hover:bg-muted/40">
              <Upload className="size-4 text-primary" />
              <span><strong>{readingFile ? "Lendo planilha…" : "Escolher arquivo"}</strong><span className="ml-1 text-muted-foreground">.xlsx, .csv, .tsv ou .txt</span></span>
              <input className="sr-only" type="file" accept=".xlsx,.xls,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/plain,text/csv" onChange={(event) => void onFile(event)} />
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
