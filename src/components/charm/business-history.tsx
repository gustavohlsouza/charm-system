import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, History, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { historyRoleLabels } from "@/features/charm/business-history";
import type { AuditEntry } from "@/features/charm/types";
import { PageHeading } from "./shared";
import "./business-history.css";

const operations = { created: "Criação", updated: "Alteração", removed: "Remoção" };
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Data indisponível" : date.toLocaleString("pt-BR");
};
function localDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function download(rows: AuditEntry[], excel: boolean) {
  const table = [["Data e hora", "Usuário", "Perfil", "Área", "Operação", "Registro", "Campo", "Antes", "Depois"]];
  for (const entry of rows) {
    const d = entry.details;
    const base = [formatDate(entry.at), entry.actor, d ? historyRoleLabels[d.role] ?? d.role : "Não registrado",
      d?.area ?? entry.areas.join(", "), d ? operations[d.operation] : "Histórico anterior", d?.subject ?? entry.action];
    if (d?.changes.length) d.changes.forEach((change) => table.push([...base, change.field, change.before, change.after]));
    else table.push([...base, "", "", ""]);
  }
  const safe = (v: string) => /^[=+@\-\t\r]/.test(v) ? "'" + v : v;
  const xml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const content = excel
    ? '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Histórico"><Table>' +
      table.map((row) => "<Row>" + row.map((cell) => '<Cell><Data ss:Type="String">' + xml(cell) + "</Data></Cell>").join("") + "</Row>").join("") +
      "</Table></Worksheet></Workbook>"
    : "\uFEFF" + table.map((row) => row.map((cell) => '"' + safe(cell).replace(/"/g, '""') + '"').join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: excel ? "application/vnd.ms-excel" : "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = `historico-charm.${excel ? "xls" : "csv"}`; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BusinessHistoryPage() {
  const { currentMembership } = useAuth();
  const { data, syncStatus } = useCharm();
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [actor, setActor] = useState("");
  const [role, setRole] = useState("");
  const [operation, setOperation] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const entries = useMemo(() => [...data.auditLog].sort((a,b) => b.at.localeCompare(a.at)), [data.auditLog]);
  const areas = [...new Set(entries.flatMap((e) => e.details ? [e.details.area] : e.areas))].sort();
  const actors = [...new Set(entries.map((e) => e.actor))].sort();
  const filtered = entries.filter((e) => {
    const d = e.details, date = localDate(e.at);
    const text = [e.actor, e.action, ...(e.areas ?? []), d?.subject, d?.reference,
      ...(d?.changes.flatMap((c) => [c.field, c.before, c.after]) ?? [])].join(" ").toLocaleLowerCase("pt-BR");
    return (!query || text.includes(query.trim().toLocaleLowerCase("pt-BR"))) &&
      (!area || (d ? d.area === area : e.areas.includes(area))) && (!actor || e.actor === actor) &&
      (!role || d?.role === role) && (!operation || d?.operation === operation) &&
      (!from || date >= from) && (!to || date <= to);
  });
  const discounts = filtered.filter((e) => e.details?.changes.some((c) =>
    c.field === "Desconto" && c.before !== c.after)).length;
  const cancellations = filtered.filter((e) => e.details?.changes.some((c) =>
    c.field === "Situação" && c.after === "cancelado")).length;
  const size = 25, pages = Math.max(1, Math.ceil(filtered.length / size)), current = Math.min(page, pages - 1);
  const reset = () => { setQuery(""); setArea(""); setActor(""); setRole(""); setOperation(""); setFrom(""); setTo(""); setPage(0); };
  if (currentMembership?.role !== "manager") return <p>Esta página está disponível para a gerência.</p>;
  return <section className="business-history">
    <PageHeading title="Histórico de alterações" subtitle="Acompanhe as mudanças registradas nas operações do salão." />
    <div className="history-stats">
      <div><small>Registros disponíveis</small><strong>{entries.length}</strong></div>
      <div><small>Resultados filtrados</small><strong>{filtered.length}</strong></div>
      <div><small>Alterações de desconto</small><strong>{discounts}</strong></div>
      <div><small>Cancelamentos</small><strong>{cancellations}</strong></div>
    </div>
    <div className="history-filters">
      <label className="history-search"><Search size={17} /><input placeholder="Buscar cliente, serviço, valor ou registro" value={query}
        onChange={(e) => { setQuery(e.target.value); setPage(0); }} /></label>
      <div className="history-filter-grid">
        <label>Área<select value={area} onChange={(e) => { setArea(e.target.value); setPage(0); }}><option value="">Todas</option>{areas.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label>Usuário<select value={actor} onChange={(e) => { setActor(e.target.value); setPage(0); }}><option value="">Todos</option>{actors.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label>Perfil<select value={role} onChange={(e) => { setRole(e.target.value); setPage(0); }}><option value="">Todos</option>{Object.entries(historyRoleLabels).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>
        <label>Operação<select value={operation} onChange={(e) => { setOperation(e.target.value); setPage(0); }}><option value="">Todas</option>{Object.entries(operations).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>
        <label>De<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
        <label>Até<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
      </div>
      <div className="history-actions"><Button variant="ghost" onClick={reset}>Limpar filtros</Button>
        <Button variant="outline" disabled={!filtered.length || syncStatus !== "synced"} onClick={() => download(filtered, false)}><Download /> CSV</Button>
        <Button variant="outline" disabled={!filtered.length || syncStatus !== "synced"} onClick={() => download(filtered, true)}><Download /> Excel</Button>
      </div>
    </div>
    {syncStatus !== "synced" && <p className="history-note">Aguarde a sincronização para consultar os registros do salão.</p>}
    <div className="history-list">
      {!filtered.length && <div className="history-empty"><History /><strong>Nenhum registro encontrado</strong><p>As novas alterações aparecerão aqui. Experimente também ajustar os filtros.</p></div>}
      {filtered.slice(current * size, (current + 1) * size).map((entry) => {
        const d = entry.details;
        return <article key={entry.id} className="history-entry">
          <div className="history-entry-head"><span className="history-badge">{d ? operations[d.operation] : "Registro anterior"}</span>
            <time dateTime={entry.at}>{formatDate(entry.at)}</time></div>
          <strong>{d?.subject ?? entry.action}</strong>
          <p>{d?.area ?? entry.areas.join(" · ")} · {entry.actor} · {d ? historyRoleLabels[d.role] ?? d.role : "Perfil não registrado"}</p>
          {d?.reference && <small>Referência · {d.reference}</small>}
          {d?.changes.length ? <details><summary>Ver {d.changes.length} {d.changes.length === 1 ? "alteração" : "alterações"}</summary>
            <div className="history-changes">{d.changes.map((change, i) => <div key={i}>
              <b>{change.field}</b><span><small>Antes</small>{change.before}</span><span><small>Depois</small>{change.after}</span>
            </div>)}</div></details> : null}
        </article>;
      })}
    </div>
    {pages > 1 && <div className="history-actions"><Button variant="outline" disabled={!current} onClick={() => setPage(current-1)}><ChevronLeft /> Anterior</Button>
      <span>{current+1} de {pages}</span><Button variant="outline" disabled={current+1 >= pages} onClick={() => setPage(current+1)}>Próxima <ChevronRight /></Button></div>}
    <p className="history-note">O histórico detalhado começa com esta atualização. São mantidos até 2.000 registros recentes no espaço do salão. Dados pessoais sensíveis aparecem apenas como alteração registrada.</p>
  </section>;
}
