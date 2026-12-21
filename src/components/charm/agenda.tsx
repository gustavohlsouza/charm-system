import { useState, useEffect } from "react";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  MessageCircle,
  Check,
  UserRoundPlus,
  Trash2,
  ClipboardList,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import {
  parseDay,
  localDay,
  dateLabel,
  minutes,
  statusLabels,
  appointmentServiceNames,
  appointmentReminderHref,
  waitingListContactHref,
  availableAppointmentSlots,
} from "@/features/charm/logic";
import { PageHeading, Panel, AppointmentTable, Avatar } from "./shared";
import { ProfessionalAgenda } from "./professional-agenda";
import type { Appointment } from "@/features/charm/types";
type View = "day" | "week" | "month";
export function AgendaPage({ initialDate }: { initialDate?: string }) {
  const { currentMembership } = useAuth();
  return currentMembership?.role === "professional"
    ? <ProfessionalAgenda initialDate={initialDate} />
    : <SalonAgendaPage initialDate={initialDate} />;
}

function SalonAgendaPage({ initialDate }: { initialDate?: string }) {
  const { data, today, openEditor, changeStatus, update } = useCharm();
  const { currentMembership } = useAuth();
  const isProfessional = currentMembership?.role === "professional";
  const assignedProfessionalId = currentMembership?.professional_id ?? "";
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("day");
  const [professionalId, setProfessionalId] = useState("");
  const selectableProfessionals = data.professionals
    .filter((person) => person.active || data.appointments.some((item) => item.professionalId === person.id))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "pt-BR"));
  const activeProfessionalId = isProfessional ? assignedProfessionalId
    : selectableProfessionals.find((person) => person.id === professionalId)?.id ?? selectableProfessionals[0]?.id ?? "";
  const [status, setStatus] = useState("all");
  const [waitClient, setWaitClient] = useState("");
  const [waitService, setWaitService] = useState("");
  const [waitDate, setWaitDate] = useState(today);
  useEffect(() => {
    if (initialDate) setSelected(initialDate);
  }, [initialDate]);
  useEffect(() => {
    const onSaved = (event: Event) => {
      const date = (event as CustomEvent<string>).detail;
      if (typeof date === "string") setSelected(date);
    };
    window.addEventListener("charm:appointment-saved", onSaved);
    return () => window.removeEventListener("charm:appointment-saved", onSaved);
  }, []);
  const day = selected ?? initialDate ?? today;
  const current = parseDay(day);
  const professionals = data.professionals.filter((person) => person.id === activeProfessionalId);
  const filtered = data.appointments.filter(
    (a) =>
      (!isProfessional || Boolean(assignedProfessionalId && a.professionalId === assignedProfessionalId)) &&
      Boolean(activeProfessionalId && a.professionalId === activeProfessionalId) &&
      (status === "all" ? a.status !== "cancelado" : a.status === status),
  );
  const dayAppointments = filtered
    .filter((a) => a.date === day)
    .sort((a, b) => a.time.localeCompare(b.time));
  const reminderEnd = parseDay(today);
  reminderEnd.setDate(reminderEnd.getDate() + 7);
  const upcomingReminders = filtered
    .filter(
      (item) =>
        item.date >= today &&
        item.date <= localDay(reminderEnd) &&
        ["pendente", "confirmado"].includes(item.status),
    )
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const move = (n: number) => {
    const date = parseDay(day);
    if (view === "month") {
      date.setDate(1);
      date.setMonth(date.getMonth() + n);
    } else date.setDate(date.getDate() + n * (view === "week" ? 7 : 1));
    setSelected(localDay(date));
  };
  const weekStart = parseDay(day);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + i);
    return localDay(date);
  });
  const visibleAppointments = filtered.filter((a) =>
    view === "week" ? weekDays.includes(a.date) : a.date === day,
  );
  const startHour = Math.min(
    8,
    ...visibleAppointments.map((a) => Math.floor(minutes(a.time) / 60)),
  );
  const endHour = Math.max(
    20,
    ...visibleAppointments.map((a) => Math.ceil((minutes(a.time) + a.duration) / 60)),
  );
  const halfHourSlots = Array.from(
    { length: (endHour - startHour) * 2 },
    (_, index) => {
      const slotMinutes = startHour * 60 + index * 30;
      return {
        index,
        time: `${String(Math.floor(slotMinutes / 60)).padStart(2, "0")}:${String(slotMinutes % 60).padStart(2, "0")}`,
      };
    },
  );
  const first = new Date(current.getFullYear(), current.getMonth(), 1);
  const monthStart = new Date(first);
  monthStart.setDate(1 - ((first.getDay() + 6) % 7));
  const monthDays = Array.from(
    {
      length:
        35 +
        (new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate() +
          ((first.getDay() + 6) % 7) >
        35
          ? 7
          : 0),
    },
    (_, i) => {
      const date = new Date(monthStart);
      date.setDate(date.getDate() + i);
      return localDay(date);
    },
  );
  return (
    <>
      <PageHeading
        title="Agenda"
        subtitle={isProfessional ? "Sua agenda de atendimentos e compromissos." : "Um tempo para cada cliente. Um cuidado em cada encontro."}
        action={
          <Button disabled={!activeProfessionalId} onClick={() => openEditor({ kind: "appointment", date: day, professionalId: activeProfessionalId })}>
            <Plus />
            Novo agendamento
          </Button>
        }
      />
      {!isProfessional && <div className="agenda-professional-picker">
        <label htmlFor="agenda-professional">Agenda do funcionário</label>
        <select id="agenda-professional" className="form-select" value={activeProfessionalId}
          disabled={!selectableProfessionals.length} onChange={(event) => setProfessionalId(event.target.value)}>
          {!selectableProfessionals.length && <option value="">Nenhum funcionário cadastrado</option>}
          {selectableProfessionals.map((person) => <option key={person.id} value={person.id}>
            {person.name}{!person.active ? " (inativo)" : ""}
          </option>)}
        </select>
      </div>}
      <div className="agenda-toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setSelected(today)}>
            Hoje
          </Button>
          <label className="flex items-center gap-2 rounded-md border bg-background px-2 text-xs text-muted-foreground">
            <CalendarDays className="size-4" />
            <span className="sr-only">Escolher data da agenda</span>
            <Input
              type="date"
              value={day}
              aria-label="Escolher data da agenda"
              className="h-9 w-[145px] border-0 bg-transparent px-0 text-xs shadow-none"
              onChange={(event) => setSelected(event.target.value)}
            />
          </label>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Período anterior"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Próximo período" onClick={() => move(1)}>
            <ChevronRight />
          </Button>
          <h2 className="ml-1 text-sm font-medium">
            {view === "month"
              ? dateLabel(day, { month: "long", year: "numeric" })
              : view === "week"
                ? `${dateLabel(weekDays[0] ?? day, { day: "2-digit", month: "short" })} — ${dateLabel(weekDays[6] ?? day, { day: "2-digit", month: "short" })}`
                : dateLabel(day, { weekday: "long", day: "numeric", month: "long" })}
          </h2>
        </div>
        <div className="segmented">
          {(["day", "week", "month"] as View[]).map((v) => (
            <Button
              key={v}
              variant="ghost"
              size="sm"
              className={v === view ? "selected" : ""}
              aria-pressed={v === view}
              onClick={() => setView(v)}
            >
              {v === "day" ? "Dia" : v === "week" ? "Semana" : "Mês"}
            </Button>
          ))}
        </div>
      </div>
      {view === "day" && (
        <div className="agenda-date-strip mb-4 overflow-x-auto rounded-xl border border-border/70 bg-card p-2">
          <div className="grid min-w-[560px] grid-cols-7 gap-1">
            {weekDays.map((date) => {
              const count = filtered.filter((item) => item.date === date).length;
              const isSelected = date === day;
              return (
                <Button
                  key={date}
                  type="button"
                  variant={isSelected ? "secondary" : "ghost"}
                  aria-pressed={isSelected}
                  aria-label={`${dateLabel(date, { weekday: "long", day: "numeric", month: "long" })}, ${count} agendamentos`}
                  className={`h-auto min-h-[68px] flex-col gap-1 px-2 py-2 ${isSelected ? "ring-1 ring-primary/30" : ""}`}
                  onClick={() => setSelected(date)}
                >
                  <span className="text-[10px] capitalize text-muted-foreground">
                    {dateLabel(date, { weekday: "short" })}
                  </span>
                  <span className="text-lg leading-none">{parseDay(date).getDate()}</span>
                  <span className="text-[9px] text-muted-foreground">
                    {count ? `${count} ${count === 1 ? "agenda" : "agendas"}` : "livre"}
                  </span>
                </Button>
              );
            })}
          </div>
        </div>
      )}
      <div className="filter-bar">
        <select
          className="form-select"
          aria-label="Filtrar por situação"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">Todas as situações (exceto cancelados)</option>
          {Object.entries(statusLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <span className="ml-auto text-[11px] text-muted-foreground">
          {dayAppointments.length} atendimentos no dia
        </span>
      </div>
      {view === "day" && (
        <div className="android-day-agenda hidden">
          <div className="android-day-heading">
            <strong>Atendimentos do dia</strong>
            <span>{dayAppointments.length} agendamentos</span>
          </div>
          {dayAppointments.length ? dayAppointments.map((item) => (
            <button key={item.id} type="button" className="android-appointment"
              onClick={() => openEditor({ kind: "appointment", id: item.id })}>
              <span className="android-appointment-time">{item.time}</span>
              <span className="android-appointment-info">
                <strong>{data.clients.find((client) => client.id === item.clientId)?.name ?? "Cliente"}</strong>
                <span>{appointmentServiceNames(item, data.services)}</span>
                <small>{data.professionals.find((person) => person.id === item.professionalId)?.name ?? "Profissional"}</small>
              </span>
              <span className={`status status-${item.status}`}>{statusLabels[item.status]}</span>
            </button>
          )) : (
            <div className="android-agenda-empty">
              <p>Nenhum atendimento neste dia.</p>
              <Button variant="outline" onClick={() => openEditor({ kind: "appointment", date: day })}>
                <Plus /> Novo agendamento
              </Button>
            </div>
          )}
        </div>
      )}
      {view === "month" ? (
        <Panel className="agenda-month">
          <div className="month-grid">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
              <div className="p-3 text-center text-xs text-muted-foreground" key={d}>
                {d}
              </div>
            ))}
            {monthDays.map((d) => {
              const appointments = filtered
                .filter((a) => a.date === d)
                .sort((a, b) => a.time.localeCompare(b.time));
              return (
                <div
                  className={`month-cell ${d.slice(0, 7) !== day.slice(0, 7) ? "other" : ""}`}
                  key={d}
                >
                  <Button
                    variant={d === today ? "default" : "ghost"}
                    size="sm"
                    className="size-7 p-0 text-xs"
                    aria-label={`Ver ${dateLabel(d)}`}
                    onClick={() => {
                      setSelected(d);
                      setView("day");
                    }}
                  >
                    {parseDay(d).getDate()}
                  </Button>
                  {appointments.slice(0, 3).map((a) => (
                    <Button
                      key={a.id}
                      variant="ghost"
                      className={`month-appointment color-${data.professionals.find((p) => p.id === a.professionalId)?.color ?? "sage"}`}
                      onClick={() => openEditor({ kind: "appointment", id: a.id })}
                    >
                      {a.time} {data.clients.find((c) => c.id === a.clientId)?.name.split(" ")[0]}
                    </Button>
                  ))}
                  {appointments.length > 3 && (
                    <Button
                      variant="link"
                      className="h-6 p-0 text-[10px]"
                      onClick={() => {
                        setSelected(d);
                        setView("day");
                      }}
                    >
                      +{appointments.length - 3} atendimentos
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      ) : (
        <Panel className={`agenda-timeline ${view === "day" ? "desktop-day-timeline" : ""}`}>
          <div
            className={`timeline-header ${view === "week" ? "week-timeline" : ""}`}
            style={{
              gridTemplateColumns: `65px repeat(${view === "day" ? Math.max(1, professionals.length) : 7}, minmax(135px, 1fr))`,
            }}
          >
            <div className="timeline-head text-muted-foreground">
              <CalendarDays className="mx-auto size-4" />
            </div>
            {view === "day" ? (
              professionals.length ? (
                professionals.map((p) => (
                  <div key={p.id} className="timeline-head">
                    <div className="flex items-center justify-center gap-2">
                      <Avatar name={p.name} color={p.color} />
                      <span className="text-xs">{p.name.split(" ")[0]}</span>
                    </div>
                    <p className="mt-2 text-[10px] text-muted-foreground">{p.specialty}</p>
                  </div>
                ))
              ) : (
                <div className="timeline-head text-xs text-muted-foreground">
                  Nenhuma profissional
                </div>
              )
            ) : (
              weekDays.map((d) => (
                <div key={d} className="timeline-head">
                  <Button
                    variant={d === today ? "secondary" : "ghost"}
                    className="h-auto flex-col gap-1 px-2 py-1"
                    onClick={() => {
                      setSelected(d);
                      setView("day");
                    }}
                  >
                    <span className="text-[10px] capitalize text-muted-foreground">
                      {dateLabel(d, { weekday: "short" })}
                    </span>
                    <span className="text-xl">{parseDay(d).getDate()}</span>
                  </Button>
                </div>
              ))
            )}
          </div>
          <div
            className={`timeline-body ${view === "week" ? "week-timeline" : ""}`}
            style={{
              gridTemplateColumns: `65px repeat(${view === "day" ? Math.max(1, professionals.length) : 7}, minmax(135px, 1fr))`,
            }}
          >
            <div className="time-axis">
              {halfHourSlots.map((slot) => (
                <div key={slot.time} className="time-label">
                  {slot.time}
                </div>
              ))}
            </div>
            {view === "day" ? (
              professionals.length ? (
                professionals.map((p) => {
                  const appointments = dayAppointments.filter((a) => a.professionalId === p.id);
                  const layout = layoutAppointments(appointments);
                  return (
                    <div
                      key={p.id}
                      className="timeline-column"
                      style={{ height: (endHour - startHour) * 80 }}
                      aria-label={`Agenda de ${p.name}`}
                    >
                      {halfHourSlots.map(({ index, time }) => (
                        <button
                          key={time}
                          type="button"
                          className="time-slot"
                          style={{ top: index * 40 }}
                          aria-label={`Agendar com ${p.name} às ${time}`}
                          onClick={() =>
                            openEditor({
                              kind: "appointment",
                              date: day,
                              time,
                              professionalId: p.id,
                            })
                          }
                        >
                          <span className="time-slot-label">{time}</span>
                        </button>
                      ))}
                      {appointments.map((a) => {
                        const position = layout.get(a.id);
                        return (
                          <AppointmentBlock
                            key={a.id}
                            appointment={a}
                            startHour={startHour}
                            lane={position?.lane ?? 0}
                            lanes={position?.lanes ?? 1}
                          />
                        );
                      })}
                    </div>
                  );
                })
              ) : (
                <div className="timeline-column" style={{ height: (endHour - startHour) * 80 }} />
              )
            ) : (
              weekDays.map((d) => {
                const appointments = filtered.filter((a) => a.date === d);
                const layout = layoutAppointments(appointments);
                return (
                  <div
                    key={d}
                    className="timeline-column"
                    style={{ height: (endHour - startHour) * 80 }}
                  >
                    {halfHourSlots.map(({ index, time }) => (
                      <button
                        key={time}
                        type="button"
                        className="time-slot"
                        style={{ top: index * 40 }}
                        aria-label={`Agendar em ${dateLabel(d)} às ${time}`}
                        onClick={() =>
                          openEditor({
                            kind: "appointment",
                            date: d,
                            time,
                          })
                        }
                      >
                        <span className="time-slot-label">{time}</span>
                      </button>
                    ))}
                    {appointments.map((a) => {
                      const position = layout.get(a.id);
                      return (
                        <AppointmentBlock
                          key={a.id}
                          appointment={a}
                          startHour={startHour}
                          lane={position?.lane ?? 0}
                          lanes={position?.lanes ?? 1}
                        />
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </Panel>
      )}
      <div className={`mt-4 ${view === "day" ? "desktop-day-summary" : ""}`}>
        <Panel title="Agendamentos do dia" subtitle={dateLabel(day)}>
          {isProfessional && !assignedProfessionalId && (
            <p className="p-4 text-sm text-muted-foreground">
              Peça à gerência para vincular seu usuário ao cadastro profissional em Usuários e permissões. Depois disso, sua agenda aparecerá aqui.
            </p>
          )}
          <AppointmentTable appointments={dayAppointments} />
        </Panel>
      </div>
      <Panel
        title="Lembretes próximos"
        subtitle={`${upcomingReminders.length} atendimentos nos próximos 7 dias. Abra uma mensagem pronta no WhatsApp ou confirme a presença.`}
      >
        {upcomingReminders.length ? (
          <div className="reminder-list">
            {upcomingReminders.slice(0, 8).map((item) => {
              const client = data.clients.find((c) => c.id === item.clientId);
              const link = client
                ? appointmentReminderHref(
                    client.phone,
                    client.name,
                    data.salon.name,
                    item.date,
                    item.time,
                  )
                : "";
              return (
                <div className="reminder-row" key={item.id}>
                  <div className="reminder-date">
                    <strong>{item.time}</strong>
                    <span>
                      {dateLabel(item.date, { weekday: "short", day: "2-digit", month: "short" })}
                    </span>
                  </div>
                  <div className="reminder-client">
                    <strong>{client?.name ?? "Cliente"}</strong>
                    <span>
                      {appointmentServiceNames(item, data.services)} ·{" "}
                      {data.professionals.find((p) => p.id === item.professionalId)?.name ??
                        "Equipe"}
                    </span>
                  </div>
                  <span className={`status status-${item.status}`}>
                    {statusLabels[item.status]}
                  </span>
                  <div className="reminder-actions">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditor({ kind: "appointment", id: item.id })}
                    >
                      <ClipboardList /> Abrir comanda
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        openEditor({ kind: "appointment", id: item.id, focusField: "date" })
                      }
                    >
                      <CalendarClock /> Remarcar
                    </Button>
                    {link && (
                      <a href={link} target="_blank" rel="noreferrer" className="reminder-whatsapp">
                        <MessageCircle /> Lembrar
                      </a>
                    )}
                    {item.status === "pendente" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => changeStatus(item.id, "confirmado")}
                      >
                        <Check /> Confirmar
                      </Button>
                    )}
                    {link && (
                      <a
                        className="reminder-whatsapp reminder-call"
                        href={`tel:+55${client?.phone.replace(/\D/g, "").replace(/^55/, "")}`}
                      >
                        Ligar
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="p-4 text-xs text-muted-foreground">
            Não há horários pendentes de confirmação nesta semana.
          </p>
        )}
      </Panel>
      {!isProfessional && (
        <Panel
          title="Lista de espera"
          subtitle="Anote clientes que aguardam um horário e transforme uma abertura na agenda em atendimento."
        >
          <form
            className="waiting-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!waitClient || !waitService || !waitDate) return;
              update(
                (current) => ({
                  ...current,
                  waitingList: [
                    {
                      id: crypto.randomUUID(),
                      clientId: waitClient,
                      serviceId: waitService,
                      preferredDate: waitDate,
                      notes: "",
                      createdAt: today,
                    },
                    ...(current.waitingList ?? []),
                  ],
                }),
                "Cliente adicionada à lista de espera.",
              );
              setWaitClient("");
            }}
          >
            <select
              className="form-select"
              aria-label="Cliente da lista de espera"
              value={waitClient}
              onChange={(e) => setWaitClient(e.target.value)}
              required
            >
              <option value="">Selecione a cliente</option>
              {data.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
            <select
              className="form-select"
              aria-label="Serviço desejado"
              value={waitService}
              onChange={(e) => setWaitService(e.target.value)}
              required
            >
              <option value="">Serviço desejado</option>
              {data.services
                .filter((service) => service.active)
                .map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
            </select>
            <input
              className="form-input"
              type="date"
              aria-label="Data preferida"
              value={waitDate}
              onChange={(e) => setWaitDate(e.target.value)}
              required
            />
            <Button
              type="submit"
              disabled={!data.clients.length || !data.services.some((service) => service.active)}
            >
              <UserRoundPlus /> Adicionar
            </Button>
          </form>
          {(data.waitingList ?? []).length ? (
            <div className="waiting-list">
              {data.waitingList.map((item) => {
                const client = data.clients.find((entry) => entry.id === item.clientId);
                const service = data.services.find((entry) => entry.id === item.serviceId);
                const suggestedSlots =
                  service && item.preferredDate >= today
                    ? availableAppointmentSlots(
                        item.preferredDate,
                        service.duration,
                        data.professionals,
                        data.appointments,
                      ).slice(0, 3)
                    : [];
                const contactHref = client
                  ? waitingListContactHref(
                      client.phone,
                      client.name,
                      data.salon.name,
                      service?.name ?? "serviço",
                    )
                  : "";
                return (
                  <div className="waiting-row" key={item.id}>
                    <div>
                      <strong>{client?.name ?? "Cliente removida"}</strong>
                      <span>
                        {service?.name ?? "Serviço removido"} · prefere{" "}
                        {dateLabel(item.preferredDate)}
                      </span>
                    </div>
                    {suggestedSlots.length ? (
                      <div
                        className="waitlist-slot-list"
                        aria-label="Horários compatíveis disponíveis"
                      >
                        {suggestedSlots.map(({ professional, time }) => (
                          <Button
                            key={`${professional.id}-${time}`}
                            size="sm"
                            variant="outline"
                            disabled={!client}
                            onClick={() =>
                              openEditor({
                                kind: "appointment",
                                clientId: item.clientId,
                                serviceId: item.serviceId,
                                professionalId: professional.id,
                                date: item.preferredDate,
                                time,
                              })
                            }
                          >
                            <CalendarDays /> {time} · {professional.name.split(" ")[0]}
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <div className="waitlist-no-slot">
                        <span>Sem sugestão livre para essa data.</span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!client}
                          onClick={() =>
                            openEditor({
                              kind: "appointment",
                              clientId: item.clientId,
                              serviceId: item.serviceId,
                              date: item.preferredDate,
                            })
                          }
                        >
                          <CalendarDays /> Escolher horário
                        </Button>
                      </div>
                    )}
                    {contactHref && (
                      <a
                        className="reminder-whatsapp"
                        href={contactHref}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MessageCircle /> Contatar
                      </a>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remover ${client?.name ?? "cliente"} da lista`}
                      onClick={() =>
                        update((current) => ({
                          ...current,
                          waitingList: current.waitingList.filter((entry) => entry.id !== item.id),
                        }))
                      }
                    >
                      <Trash2 />
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-4 text-xs text-muted-foreground">
              Ainda não há clientes aguardando horário. Cadastre uma cliente acima para começar.
            </p>
          )}
        </Panel>
      )}
    </>
  );
}
function layoutAppointments(appointments: Appointment[]) {
  const positions = new Map<string, { lane: number; lanes: number }>();
  let group: Appointment[] = [];
  let groupEnd = -1;

  const flush = () => {
    const laneEnds: number[] = [];
    const assigned: Array<{ appointment: Appointment; lane: number }> = [];
    for (const appointment of group) {
      const start = minutes(appointment.time);
      let lane = laneEnds.findIndex((end) => end <= start);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = start + appointment.duration;
      assigned.push({ appointment, lane });
    }
    for (const item of assigned) {
      positions.set(item.appointment.id, { lane: item.lane, lanes: laneEnds.length });
    }
    group = [];
    groupEnd = -1;
  };

  for (const appointment of [...appointments].sort((a, b) => minutes(a.time) - minutes(b.time))) {
    const start = minutes(appointment.time);
    if (group.length && start >= groupEnd) flush();
    group.push(appointment);
    groupEnd = Math.max(groupEnd, start + appointment.duration);
  }
  if (group.length) flush();
  return positions;
}
function AppointmentBlock({
  appointment: a,
  lane = 0,
  lanes = 1,
  startHour = 8,
}: {
  appointment: Appointment;
  lane?: number;
  lanes?: number;
  startHour?: number;
}) {
  const { data, openEditor } = useCharm();
  const client = data.clients.find((c) => c.id === a.clientId);
  const serviceNames = appointmentServiceNames(a, data.services);
  const sameDayAppointments = data.appointments.filter((item) => item.clientId === a.clientId && item.date === a.date && !["cancelado", "faltou"].includes(item.status));
  const hasSameDayGroup = new Set(sameDayAppointments.map((item) => item.professionalId)).size > 1;
  const professional = data.professionals.find((p) => p.id === a.professionalId);
  return (
    <Button
      variant="ghost"
      className={`appointment-block color-${professional?.color ?? "sage"}${hasSameDayGroup ? " appointment-group" : ""}`}
      style={{
        top: ((minutes(a.time) - startHour * 60) * 80) / 60,
        height: Math.max(30, (a.duration * 80) / 60 - 4),
        left: `calc(${(lane / lanes) * 100}% + 5px)`,
        width: `calc(${100 / lanes}% - 10px)`,
        ...(hasSameDayGroup ? { backgroundColor: "#eab308", color: "#1f2937" } : {}),
      }}
      title={`${a.time} · ${client?.name} · ${serviceNames} · ${statusLabels[a.status]}`}
      aria-label={`Abrir comanda de ${client?.name} às ${a.time}`}
      onClick={() => openEditor({ kind: "appointment", id: a.id })}
    >
      <span className="block text-[9px]">
        {a.time} · {a.duration} min
      </span>
      <span className="appt-name mt-1">{client?.name}</span>
      {a.duration >= 45 && <span className="mt-1 block truncate text-[10px]">{serviceNames}</span>}
      {a.duration >= 60 && <span className="mt-2 block text-[9px]">{statusLabels[a.status]}</span>}
    </Button>
  );
}
