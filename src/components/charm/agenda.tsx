import { useState, useEffect } from "react";
import { Plus, CalendarDays, MessageCircle, Check, UserRoundPlus, Trash2, ClipboardList, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { parseDay, localDay, dateLabel, statusLabels, appointmentServiceNames, appointmentReminderHref, waitingListContactHref, availableAppointmentSlots } from "@/features/charm/logic";
import { PageHeading, Panel } from "./shared";
import { ProfessionalAgenda } from "./professional-agenda";
import { BookingCalendar } from "./booking-calendar";
import { AgendaSuggestions } from "./agenda-suggestions";
import { MultiServicePlanner } from "./multi-service-planner";
import { AgendaRoutines } from "./agenda-routines";

export function AgendaPage({ initialDate }: { initialDate?: string | undefined }) {
  const { currentMembership } = useAuth();
  return currentMembership?.role === "professional"
    ? <ProfessionalAgenda initialDate={initialDate} />
    : <SalonAgendaPage initialDate={initialDate} />;
}

function SalonAgendaPage({ initialDate }: { initialDate?: string | undefined }) {
  const { data, today, openEditor, changeStatus, update } = useCharm();
  const { currentMembership } = useAuth();
  const isProfessional = currentMembership?.role === "professional";
  const isNativeApp = typeof window !== "undefined" && (
    (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true ||
    document.documentElement.dataset["nativeApp"] === "android"
  );
  const showAllProfessionals = !isNativeApp && !isProfessional;
  const assignedProfessionalId = currentMembership?.professional_id ?? "";
  const [selected, setSelected] = useState<string | null>(null);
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
  const filtered = data.appointments.filter(
    (a) =>
      (!isProfessional || Boolean(assignedProfessionalId && a.professionalId === assignedProfessionalId)) &&
      (showAllProfessionals || Boolean(activeProfessionalId && a.professionalId === activeProfessionalId)) &&
      (status === "all" ? a.status !== "cancelado" : a.status === status),
  );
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
      {!isProfessional && isNativeApp && <div className="agenda-professional-picker agenda-professional-picker-mobile">
        <label htmlFor="agenda-professional">Ver agenda de</label>
        <select id="agenda-professional" className="form-select" value={activeProfessionalId}
          disabled={!selectableProfessionals.length} onChange={(event) => setProfessionalId(event.target.value)}>
          {!selectableProfessionals.length && <option value="">Nenhum funcionário cadastrado</option>}
          {selectableProfessionals.map((person) => <option key={person.id} value={person.id}>
            {person.name}{!person.active ? " (inativo)" : ""}
          </option>)}
        </select>
      </div>}
      <div className="filter-bar">
        <select className="form-select" aria-label="Filtrar por situação" value={status}
          onChange={(event) => setStatus(event.target.value)}>
          <option value="all">Todas as situações (exceto cancelados)</option>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <BookingCalendar day={day} onDayChange={setSelected} appointments={filtered}
        professionalId={showAllProfessionals ? null : activeProfessionalId}
        {...(showAllProfessionals ? { professionals: selectableProfessionals } : {})} />
      {!isProfessional && <AgendaSuggestions day={day} />}
      {!isProfessional && <MultiServicePlanner day={day} />}
      {!isProfessional && <details className="settings-section"><summary>Recorrências, recursos e espera</summary><AgendaRoutines day={day} /></details>}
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
