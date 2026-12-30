import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarDays, Clock3, Plus, Scissors, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { appointmentServiceIds, appointmentServiceNames, dateLabel, money, statusLabels, offersService } from "@/features/charm/logic";
import { servicePrice } from "@/features/charm/workflows";
import type { Appointment, Client, EditorState } from "@/features/charm/types";
import "./booking-flow.css";
import { BookingClientPicker, findBookingClients } from "./booking-client-picker";
import { BookingReceptionRequest } from "./booking-reception-request";
import { possibleClientMatches } from "@/features/charm/client-matches";

export function BookingForm({ editor }: { editor: EditorState }) {
  const { data, today, saveAppointment, update, waitForSync, closeEditor, can } = useCharm();
  const { currentMembership } = useAuth();
  const navigate = useNavigate();
  const original = data.appointments.find((a) => a.id === editor.id);
  const ownId = currentMembership?.role === "professional" ? currentMembership.professional_id : null;
  const [clientId, setClientId] = useState(original?.clientId ?? editor.clientId ?? "");
  const [query, setQuery] = useState(data.clients.find((c) => c.id === (original?.clientId ?? editor.clientId))?.name ?? "");
  const [professionalId, setProfessionalId] = useState(original?.professionalId ?? ownId ?? editor.professionalId ?? data.professionals.find((p) => p.active)?.id ?? "");
  const [date, setDate] = useState(original?.date ?? editor.date ?? today);
  const [time, setTime] = useState(original?.time ?? editor.time ?? "09:00");
  const [services, setServices] = useState<string[]>(original ? appointmentServiceIds(original) : [editor.serviceId ?? ""]);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState("");
  const [busy, setBusy] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const duplicates = possibleClientMatches(data.clients, query, phone);
  const selectExisting = (client: Client) => {
    setClientId(client.id); setQuery(client.name); setNewClient(false); setError("");
    setPhone(""); setEmail(""); setBirthday("");
  };
  const register = () => {
    if (!query.trim() || phone.replace(/\D/g, "").length < 10) {
      setError("Informe o nome e um telefone com DDD."); return;
    }
    if (duplicates.some((match) => match.samePhone)) {
      setError("Este telefone já consta em um cadastro. Selecione a cliente existente abaixo."); return;
    }
    const client: Client = { id: crypto.randomUUID(), name: query.trim(), phone: phone.trim(),
      email: email.trim(), birthday, notes: "" };
    if (!update((d) => ({ ...d, clients: [...d.clients, client] }), "Cliente cadastrada.")) return;
    selectExisting(client);
  };
  const selectedProfessional = data.professionals.find((p) => p.id === professionalId);
  const prices = services.map((id, i) => original && professionalId === original.professionalId &&
    appointmentServiceIds(original)[i] === id
      ? original.servicePrices?.[i] ?? servicePrice(data, professionalId, id)
      : servicePrice(data, professionalId, id));
  const duration = services.reduce((n, id) => n + (data.services.find((s) => s.id === id)?.duration ?? 0), 0);
  const submit = async (force = false) => {
    if (busy) return;
    if (!clientId || !professionalId || !date || !time || !services.length || services.some((id) => !id)) {
      setError("Selecione cliente, profissional, data, horário e serviço."); return;
    }
    if (services.some((id) => !offersService(selectedProfessional, id) &&
      !(original && original.professionalId === professionalId && appointmentServiceIds(original).includes(id)))) {
      setError("Escolha serviços habilitados para esta profissional."); return;
    }
    const unchanged = original && JSON.stringify(appointmentServiceIds(original)) === JSON.stringify(services) &&
      original.professionalId === professionalId;
    const next: Appointment = {
      ...(original ?? {}), id: original?.id ?? crypto.randomUUID(), clientId, professionalId, date, time,
      serviceId: services[0]!, serviceIds: services, servicePrices: prices,
      duration: unchanged ? original.duration : duration,
      price: unchanged ? original.price : prices.reduce((a, b) => a + b, 0),
      status: original?.status ?? "pendente", notes: original?.notes ?? "",
    };
    setBusy(true);
    try {
      const result = await saveAppointment(next, force);
      if (result?.kind === "conflict") { setConflict(result.clientName); return; }
      if (result?.kind === "error") { setError(result.message); return; }
      const saved = await waitForSync();
      if (!saved) { setError("Não foi possível confirmar o salvamento. Tente novamente."); return; }
      closeEditor();
      if (!original || original.date !== date) {
        window.dispatchEvent(new CustomEvent("charm:appointment-saved", { detail: date }));
        void navigate({ to: "/agenda", search: { date } });
      }
    } catch { setError("Não foi possível confirmar o salvamento. Tente novamente."); }
    finally { setBusy(false); }
  };
  const handleSubmit = (e: FormEvent) => { e.preventDefault(); void submit(); };
  return <div className="booking-dialog-layout">
    <div className="booking-dialog-heading">
    <DialogHeader><DialogTitle>{original ? "Editar agendamento" : "Novo agendamento"}</DialogTitle>
      <DialogDescription>Reserve o horário. A cobrança acontece após o atendimento.</DialogDescription></DialogHeader>
    </div>
    <form onSubmit={handleSubmit} className="booking-form">
      <div className="booking-fields">
      <BookingClientPicker clients={data.clients} value={clientId} query={query}
        onQueryChange={(value) => { setQuery(value); setClientId(""); setNewClient(false); }}
        onSelect={(client) => { setClientId(client.id); setQuery(client.name); setNewClient(false); setError(""); }} />
      {!clientId && query.trim() && can("clients") && (!newClient
        ? <Button type="button" variant="outline" onClick={() => setNewClient(true)}><Plus /> Cadastrar cliente aqui</Button>
        : <div className="grid gap-2 rounded-lg border bg-muted/30 p-3">
          <Input type="tel" placeholder="Telefone com DDD" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input type="email" placeholder="E-mail opcional" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="grid gap-1 text-xs">Aniversário opcional<Input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} /></label>
          {duplicates.length > 0 && <div className="grid gap-2 rounded-md border border-amber-400 p-3 text-sm">
            <strong>Possível cadastro existente</strong>
            <p className="text-muted-foreground">Confira antes de cadastrar outra cliente.</p>
            {duplicates.map(({ client, samePhone }) => <Button key={client.id} type="button" variant="outline"
              className="h-auto justify-start whitespace-normal text-left" onClick={() => selectExisting(client)}>
              Usar {client.name}{samePhone ? " · mesmo telefone" : " · mesmo nome"}
            </Button>)}
          </div>}
          <Button type="button" variant="outline" onClick={register}>Cadastrar e continuar</Button>
        </div>)}
      {!clientId && query.trim() && !can("clients") && !findBookingClients(data.clients, query).length &&
        <BookingReceptionRequest client={query} date={date} time={time}
          professional={data.professionals.find((p) => p.id === professionalId)?.name ?? ""}
          services={services.flatMap((id) => {
            const service = data.services.find((s) => s.id === id);
            return service ? [service.name] : [];
          })} />}
      <label className="grid gap-1.5 text-sm font-medium">Profissional
        <select className="form-select" value={professionalId} disabled={Boolean(ownId)} onChange={(e) => {
          const id = e.target.value;
          const person = data.professionals.find((p) => p.id === id);
          setProfessionalId(id);
          if (!original || id !== original.professionalId)
            setServices((prev) => prev.map((service) => offersService(person, service) ? service : ""));
          setError("");
        }}>
          <option value="">Selecione</option>
          {data.professionals.filter((p) => p.active || p.id === professionalId).filter((p) => !ownId || p.id === ownId)
            .map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <div className="booking-date-row">
        <label className="grid gap-1.5 text-sm font-medium">Data<Input type="date" autoFocus={editor.focusField === "date"} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="grid gap-1.5 text-sm font-medium">Horário<Input type="time" step="60" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Serviços</span>
        {services.map((id, i) => <div key={i} className="flex gap-2">
          <select aria-label={`Serviço ${i + 1}`} className="form-select min-w-0 flex-1" value={id}
            onChange={(e) => setServices((all) => all.map((s, j) => i === j ? e.target.value : s))}>
            <option value="">Selecione um serviço</option>
            {data.services.filter((s) => (s.active && offersService(selectedProfessional, s.id)) || s.id === id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {services.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label="Remover serviço"
            onClick={() => setServices((all) => all.filter((_, j) => i !== j))}><X /></Button>}
        </div>)}
        <Button type="button" variant="ghost" className="justify-start" onClick={() => setServices((all) => [...all, ""])}><Plus /> Adicionar serviço</Button>
      </div>
      <div className="booking-estimate">
        <span className="flex items-center gap-2 text-muted-foreground"><Clock3 size={16} /> {duration} min</span>
        <strong>Previsto {money(prices.reduce((a, b) => a + b, 0))}</strong>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {conflict && <div role="alert" className="grid gap-2 rounded-lg border border-amber-400 p-3 text-sm">
        <span>O horário já tem um atendimento de {conflict}.</span>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void submit(true)}>Forçar encaixe</Button>
      </div>}
      </div>
      <DialogFooter className="booking-actions"><Button type="button" variant="outline" onClick={closeEditor}>Cancelar</Button>
        <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar agendamento"}</Button></DialogFooter>
    </form>
  </div>;
}

export function BookingArrival({ appointment }: { appointment: Appointment }) {
  const { data, can, update, waitForSync, openEditor, changeStatus } = useCharm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const client = data.clients.find((c) => c.id === appointment.clientId);
  const inactive = ["cancelado", "faltou"].includes(appointment.status);
  const group = data.appointments.filter((a) => a.clientId === appointment.clientId && a.date === appointment.date &&
    !["cancelado", "faltou"].includes(a.status)).sort((a, b) => a.time.localeCompare(b.time));
  const arrive = async () => {
    setBusy(true);
    const ids = new Set(group.filter((a) => a.status !== "concluido").map((a) => a.id));
    const stamp = new Date().toISOString();
    const ok = update((d) => ({ ...d, appointments: d.appointments.map((a) => ids.has(a.id)
      ? { ...a, status: "confirmado" as const, visitStage: "atendimento" as const, visitStageAt: stamp,
          ...(a.id === appointment.id && !a.startedAt ? { startedAt: stamp } : {}) } : a) }), "Chegada registrada.");
    const synced = ok && await waitForSync();
    setBusy(false);
    if (synced) openEditor({ kind: "appointment", id: appointment.id, appointmentView: "command" });
    else setError("Não foi possível confirmar a chegada. Tente novamente.");
  };
  return <div className="booking-dialog-layout">
    <div className="booking-dialog-heading">
    <DialogHeader><DialogTitle>{client?.name ?? "Cliente"}</DialogTitle>
      <DialogDescription>Agendamento · {dateLabel(appointment.date)} · {statusLabels[appointment.status]}</DialogDescription></DialogHeader>
    </div>
    <div className="booking-fields">
    <div className="divide-y rounded-lg border">
      {(inactive ? [appointment] : group).map((a) => <div key={a.id} className="grid gap-1 p-3 text-sm">
        <span className="flex items-center gap-2 font-medium"><Scissors size={16} /> {appointmentServiceNames(a, data.services)}</span>
        <span className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><Clock3 size={14} /> {a.time}</span>
          <span className="flex items-center gap-1"><UserRound size={14} /> {data.professionals.find((p) => p.id === a.professionalId)?.name ?? "Profissional"}</span>
        </span>
      </div>)}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
    <DialogFooter className="booking-actions">
      {can("agenda") && !inactive && appointment.status === "pendente" && <Button variant="outline" onClick={() => changeStatus(appointment.id, "confirmado")}>Confirmar horário</Button>}
      {can("agenda") && !inactive && <Button variant="outline" onClick={() => openEditor({ kind: "appointment", id: appointment.id, appointmentView: "booking" })}><CalendarDays /> Reagendar</Button>}
      {can("agenda") && !inactive && <Button type="button" variant="ghost"
        onClick={() => changeStatus(appointment.id, "cancelado")}>Cancelar horário</Button>}
      {!inactive && <Button disabled={busy || !can("agenda")} onClick={() => void arrive()}>{busy ? "Registrando…" : "Registrar chegada e abrir comanda"}</Button>}
    </DialogFooter>
  </div>;
}
