import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { appointmentCommission, appointmentServiceNames, money, monthRange } from "@/features/charm/logic";
import { emptyManagement } from "@/features/charm/management";
import "./operation-studio.css";

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[=+@\-\t\r]/.test(text) && typeof value === "string") text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function Operations31() {
  const { data, today, update } = useCharm();
  const range = monthRange(today);
  const [start, setStart] = useState(range.start);
  const [end, setEnd] = useState(range.end);
  const [person, setPerson] = useState("");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(today);
  const [notes, setNotes] = useState("");
  const [report, setReport] = useState("agenda");
  const [message, setMessage] = useState("");
  const tasks = data.management?.tasks ?? [];
  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !due) return;
    const saved = update((current) => {
      const management = current.management ?? emptyManagement();
      return { ...current, management: { ...management, tasks: [...(management.tasks ?? []),
        { id: crypto.randomUUID(), title: title.trim(), professionalId: person, dueDate: due, notes: notes.trim(), status: "aberta" }] } };
    }, "Tarefa cadastrada.");
    if (saved) { setTitle(""); setNotes(""); }
  };
  const toggle = (id: string) => update((current) => current.management ? { ...current, management: { ...current.management,
    tasks: (current.management.tasks ?? []).map((t) => t.id === id ? { ...t, status: t.status === "aberta" ? "concluida" : "aberta",
      completedAt: t.status === "aberta" ? new Date().toISOString() : "" } : t) } } : current, "Tarefa atualizada.");
  const exportReport = async () => {
    if (!start || !end || start > end) { setMessage("Confira o período."); return; }
    const appointments = data.appointments.filter((a) => a.date >= start && a.date <= end && (!person || a.professionalId === person));
    const rows: (string | number)[][] = report === "agenda"
      ? [["Data","Hora","Cliente","Profissional","Serviços","Status","Valor","Comissão"], ...appointments.map((a) => [
        a.date,a.time,data.clients.find((c) => c.id === a.clientId)?.name ?? "",data.professionals.find((p) => p.id === a.professionalId)?.name ?? "",
        appointmentServiceNames(a,data.services),a.status,a.price,appointmentCommission(a,data)])]
      : [["Data","Tipo","Descrição","Categoria","Valor","Pagamento"], ...data.transactions.filter((t) => t.date >= start && t.date <= end &&
        (!person || t.professionalId === person)).map((t) => [t.date,t.type,t.description,t.category,t.amount,t.payment])];
    const blob = new Blob(["\uFEFF"+rows.map((r) => r.map(csvCell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const filename = `charm-${report}-${start}-${end}.csv`;
    const file = new File([blob],filename,{type:"text/csv"});
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); } catch { setMessage("Compartilhamento cancelado."); }
    } else {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  return <>
    <section className="charm-studio"><header><h2>Central de tarefas</h2><p>Organize pendências e responsáveis.</p></header>
      <form className="studio-list" onSubmit={addTask}>
        <label>Tarefa<input required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Responsável<select value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Sem responsável</option>
          {data.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Prazo<input type="date" required value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <label>Observações<input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <Button type="submit">Adicionar tarefa</Button>
      </form>
      <div className="studio-list">{[...tasks].sort((a,b) => a.dueDate.localeCompare(b.dueDate)).map((t) => <div key={t.id}>
        <span><b>{t.title}</b><small>{t.dueDate} · {data.professionals.find((p) => p.id === t.professionalId)?.name ?? "Sem responsável"} · {t.status}</small><small>{t.notes}</small></span>
        <Button variant="outline" size="sm" onClick={() => toggle(t.id)}>{t.status === "aberta" ? "Concluir" : "Reabrir"}</Button>
      </div>)}{!tasks.length && <p>Nenhuma tarefa cadastrada.</p>}</div>
    </section>
    <section className="charm-studio"><header><h2>Exportar relatórios</h2><p>Baixe ou compartilhe os dados em CSV.</p></header>
      <div className="studio-list">
        <label>Relatório<select value={report} onChange={(e) => setReport(e.target.value)}><option value="agenda">Agendamentos e comissões</option><option value="financeiro">Movimentações financeiras</option></select></label>
        <label>Início<input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label>Fim<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <label>Profissional<select value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Todos</option>{data.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <Button onClick={() => void exportReport()}>Exportar CSV</Button>{message && <p role="status">{message}</p>}
      </div>
    </section>
  </>;
}
