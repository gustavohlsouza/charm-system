import { useState } from "react";
import {
  Plus,
  Pencil,
  Phone,
  Mail,
  CalendarDays,
  Scissors,
  Clock,
  ArrowRight,
  UserRound,
  Power,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { ClientImportControl } from "./client-import";
import { money, dateLabel, normalized, appointmentServiceNames, professionalCommissionRate, offersService } from "@/features/charm/logic";
import {
  PageHeading,
  Panel,
  Avatar,
  SearchField,
  EmptyState,
  IconButton,
  StatusBadge,
} from "./shared";
export function ClientsPage() {
  const { data, openEditor } = useCharm();
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState<string | null>(null);
  const clients = data.clients.filter(
    (c) =>
      normalized(`${c.name} ${c.phone} ${c.email}`).includes(normalized(query)) ||
      (query.replace(/\D/g, "").length > 0 &&
        c.phone.replace(/\D/g, "").includes(query.replace(/\D/g, ""))),
  );
  const selected = data.clients.find((c) => c.id === profile);
  const history = data.appointments
    .filter((a) => a.clientId === profile)
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const historyDays = [...new Set(history.map((appointment) => appointment.date))].map((date) => ({
    date,
    appointments: history.filter((appointment) => appointment.date === date),
  }));
  const completedHistory = history.filter((appointment) => appointment.status === "concluido");
  const visitDayCount = new Set(completedHistory.map((appointment) => appointment.date)).size;
  const lastVisit = completedHistory[0]?.date;
  const spent = completedHistory.reduce((sum, appointment) => sum + appointment.price, 0);
  const favoriteServices = new Map<string, number>();
  for (const appointment of completedHistory) {
    for (const id of new Set(appointment.serviceIds ?? [appointment.serviceId]))
      favoriteServices.set(id, (favoriteServices.get(id) ?? 0) + 1);
  }
  const favorites = [...favoriteServices].sort((a,b) => b[1]-a[1]).slice(0,3);
  return (
    <>
      <PageHeading
        title="Clientes"
        subtitle="Conhecer cada história é o primeiro passo para cuidar bem."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ClientImportControl />
            <Button onClick={() => openEditor({ kind: "client" })}>
              <Plus />
              Nova cliente
            </Button>
          </div>
        }
      />
      <div className="filter-bar">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nome, telefone ou e-mail"
        />
        <span className="ml-auto text-xs text-muted-foreground">{clients.length} clientes</span>
      </div>
      <Panel>
        {clients.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Telefone</th>
                  <th>E-mail</th>
                  <th>Último atendimento</th>
                  <th>Total gasto</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {clients.map((c, i) => {
                  const visits = data.appointments
                    .filter((a) => a.clientId === c.id && a.status === "concluido")
                    .sort((a, b) => b.date.localeCompare(a.date));
                  return (
                    <tr key={c.id}>
                      <td>
                        <div className="person">
                          <Avatar
                            name={c.name}
                            color={i % 3 === 0 ? "terracotta" : i % 3 === 1 ? "sage" : "rose"}
                          />
                          <Button
                            variant="link"
                            className="h-auto p-0 text-xs text-foreground"
                            onClick={() => setProfile(c.id)}
                          >
                            {c.name}
                          </Button>
                        </div>
                      </td>
                      <td className="text-muted-foreground">{c.phone}</td>
                      <td className="text-muted-foreground">{c.email || "—"}</td>
                      <td>{visits[0] ? dateLabel(visits[0].date) : "Primeiro cuidado em breve"}</td>
                      <td>{money(visits.reduce((sum, a) => sum + a.price, 0))}</td>
                      <td>
                        <div className="flex">
                          <IconButton
                            label={`Editar ${c.name}`}
                            onClick={() => openEditor({ kind: "client", id: c.id })}
                          >
                            <Pencil />
                          </IconButton>
                          <IconButton
                            label={`Ver perfil de ${c.name}`}
                            onClick={() => setProfile(c.id)}
                          >
                            <ArrowRight />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Nenhuma cliente encontrada"
            message={
              query
                ? "Tente buscar por outro nome ou telefone."
                : "Cadastre a primeira cliente do seu salão."
            }
          />
        )}
      </Panel>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setProfile(null);
        }}
      >
        <DialogContent className="dialog-scroll max-w-[700px]">
          {selected && (
            <>
              <DialogHeader>
                <div className="mb-3 flex items-center gap-4">
                  <Avatar name={selected.name} large color="sage" />
                  <div>
                    <DialogTitle className="font-display text-3xl">{selected.name}</DialogTitle>
                    <DialogDescription className="mt-1">
                      Uma história de cuidado no seu salão.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <p className="flex items-center gap-2">
                  <Phone className="size-4 text-muted-foreground" />
                  {selected.phone}
                </p>
                <p className="flex items-center gap-2">
                  <Mail className="size-4 text-muted-foreground" />
                  {selected.email || "E-mail não informado"}
                </p>
                <p className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-muted-foreground" />
                  {selected.birthday
                    ? dateLabel(selected.birthday, { day: "numeric", month: "long" })
                    : "Aniversário não informado"}
                </p>
                <p className="font-medium text-sage">Total gasto: {money(spent)}</p>
                <p>{visitDayCount} dia(s) de atendimento</p>
                {lastVisit && <p>Última visita · {dateLabel(lastVisit)}</p>}
              </div>
              {!!favorites.length && <section className="rounded-md border p-3 text-xs">
                <h3 className="mb-2 font-medium">Serviços mais frequentes</h3>
                {favorites.map(([id,count]) => <p key={id}>{data.services.find((s) => s.id === id)?.name ?? "Serviço"} · {count} vez(es)</p>)}
              </section>}
              {selected.notes && (
                <p className="rounded-md bg-muted p-3 text-xs leading-relaxed">{selected.notes}</p>
              )}
              {(selected.allergies || selected.preferences || selected.colorFormula) && (
                <section className="grid gap-3 rounded-md border p-4 text-sm">
                  <h3 className="font-medium">Ficha de atendimento</h3>
                  {selected.allergies && (
                    <p>
                      <strong>Sensibilidades:</strong> {selected.allergies}
                    </p>
                  )}
                  {selected.preferences && (
                    <p>
                      <strong>Preferências:</strong> {selected.preferences}
                    </p>
                  )}
                  {selected.colorFormula && (
                    <p className="whitespace-pre-wrap">
                      <strong>Fórmula / histórico técnico:</strong> {selected.colorFormula}
                    </p>
                  )}
                </section>
              )}
              {selected.photoConsent && selected.photoUrl && /^https?:\/\//i.test(selected.photoUrl) && (
                <section className="rounded-md border p-3 text-xs">
                  <h3 className="mb-2 font-medium">Foto de referência autorizada</h3>
                  <img src={selected.photoUrl} alt="Referência de atendimento autorizada" loading="lazy"
                    className="max-h-64 max-w-full rounded-md object-contain" />
                </section>
              )}
              <div className="mt-3 flex items-center justify-between">
                <h3 className="text-sm font-medium">Histórico de atendimentos</h3>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProfile(null);
                    openEditor({ kind: "appointment", clientId: selected.id });
                  }}
                >
                  <Plus />
                  Agendar
                </Button>
              </div>
              {history.length ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border bg-card p-3">
                      <span className="text-xs text-muted-foreground">Dias com visita</span>
                      <strong className="mt-1 block text-lg">{visitDayCount}</strong>
                    </div>
                    <div className="rounded-xl border bg-card p-3">
                      <span className="text-xs text-muted-foreground">Última visita</span>
                      <strong className="mt-1 block text-lg">{lastVisit ? dateLabel(lastVisit) : "—"}</strong>
                    </div>
                    <div className="rounded-xl border bg-card p-3">
                      <span className="text-xs text-muted-foreground">Total gasto em serviços concluídos</span>
                      <strong className="mt-1 block text-lg">{money(spent)}</strong>
                    </div>
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Dia</th>
                          <th>Atendimentos, serviços e profissionais</th>
                          <th>Situação</th>
                          <th>Gasto concluído no dia</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyDays.map(({ date, appointments }) => {
                          const completed = appointments.filter((appointment) => appointment.status === "concluido");
                          const dayTotal = completed.reduce((sum, appointment) => sum + appointment.price, 0);
                          return (
                            <tr key={date}>
                              <td className="align-top font-medium">{dateLabel(date)}</td>
                              <td>
                                <div className="space-y-2">
                                  {appointments.map((appointment) => (
                                    <div key={appointment.id} className="border-b border-border/60 pb-2 last:border-0 last:pb-0">
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-medium">{appointment.time}</span>
                                        <span>{appointmentServiceNames(appointment, data.services)}</span>
                                        <span className="text-muted-foreground">· {data.professionals.find((person) => person.id === appointment.professionalId)?.name ?? "Profissional"}</span>
                                        <span className="ml-auto">{money(appointment.price)}</span>
                                      </div>
                                      <div className="mt-1"><StatusBadge status={appointment.status} /></div>
                                      {(appointment.payments ?? []).map((payment,i) => <p key={i} className="text-xs text-muted-foreground">
                                        {payment.method.startsWith("Crédito pré-pago") ? "Crédito pré-pago" : payment.method} · {money(payment.amount)}
                                      </p>)}
                                    </div>
                                  ))}
                                </div>
                              </td>
                              <td>{completed.length ? `${completed.length} concluídos` : "Sem conclusão"}</td>
                              <td className="font-medium">{money(dayTotal)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <EmptyState
                  title="Uma nova história"
                  message="Os atendimentos desta cliente aparecerão aqui."
                />
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setProfile(null);
                  openEditor({ kind: "client", id: selected.id });
                }}
              >
                <Pencil />
                Editar cliente
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
export function TeamPage() {
  const { data, today, openEditor, update, confirm } = useCharm();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("all");
  const professionals = data.professionals.filter(
    (p) =>
      normalized(`${p.name} ${p.specialty}`).includes(normalized(query)) &&
      (active === "all" || p.active === (active === "active")),
  );
  const toggle = (id: string) => {
    const professional = data.professionals.find((p) => p.id === id);
    if (!professional) return;
    const apply = () => {
      update(
        (current) => ({
          ...current,
          professionals: current.professionals.map((p) =>
            p.id === id ? { ...p, active: !p.active } : p,
          ),
        }),
        professional.active
          ? "Profissional desativada. O histórico foi preservado."
          : "Profissional ativada.",
      );
    };
    if (professional.active)
      confirm({
        title: `Desativar ${professional.name.split(" ")[0]}?`,
        description:
          "O histórico e os agendamentos existentes serão preservados. Este perfil não ficará disponível para novos agendamentos.",
        action: "Desativar profissional",
        destructive: true,
        onConfirm: apply,
      });
    else apply();
  };
  return (
    <>
      <PageHeading
        title="Equipe"
        subtitle="Talentos que transformam cada atendimento em uma experiência."
        action={
          <Button onClick={() => openEditor({ kind: "professional" })}>
            <Plus />
            Nova profissional
          </Button>
        }
      />
      <div className="filter-bar">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Buscar profissional ou especialidade"
        />
        <select
          className="form-select"
          value={active}
          onChange={(e) => setActive(e.target.value)}
          aria-label="Situação da profissional"
        >
          <option value="all">Todas as profissionais</option>
          <option value="active">Ativas</option>
          <option value="inactive">Inativas</option>
        </select>
      </div>
      <div className="entity-grid">
        {professionals.map((p) => {
          const next = data.appointments
            .filter(
              (a) =>
                a.professionalId === p.id &&
                a.date >= today &&
                ["pendente", "confirmado"].includes(a.status),
            )
            .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
            .slice(0, 2);
          return (
            <article className={`panel entity-card ${p.active ? "" : "inactive"}`} key={p.id}>
              <div className="flex items-start justify-between">
                <Avatar name={p.name} color={p.color} large />
                <div className="flex">
                  <IconButton
                    label={`Editar ${p.name}`}
                    onClick={() => openEditor({ kind: "professional", id: p.id })}
                  >
                    <Pencil />
                  </IconButton>
                  <IconButton
                    label={`${p.active ? "Desativar" : "Ativar"} ${p.name}`}
                    onClick={() => toggle(p.id)}
                  >
                    <Power />
                  </IconButton>
                </div>
              </div>
              <h2 className="mt-4 text-base font-medium">{p.name}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{p.specialty}</p>
              <div className="mt-4 flex items-center justify-between text-[11px]">
                <span className={p.active ? "text-sage" : "text-muted-foreground"}>
                  {p.active ? "● Ativa" : "○ Inativa"}
                </span>
                <span className="text-muted-foreground">Comissão: {p.commission}%</span>
              </div>
              <p className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                <Phone className="size-3.5" />
                {p.phone}
              </p>
              <div className="mt-5 border-t pt-4">
                <h3 className="eyebrow mb-3">Próximos atendimentos</h3>
                {next.length ? (
                  next.map((a) => (
                    <Button
                      key={a.id}
                      variant="ghost"
                      className="mb-1 h-auto w-full justify-between px-0 py-2 text-[11px] font-normal"
                      onClick={() => openEditor({ kind: "appointment", id: a.id })}
                    >
                      <span className="text-left">
                        {data.clients.find((c) => c.id === a.clientId)?.name}
                        <span className="mt-1 block text-[10px] text-muted-foreground">
                          {appointmentServiceNames(a, data.services)}
                        </span>
                      </span>
                      <span className="text-right text-[10px] text-muted-foreground">
                        {a.date === today
                          ? "Hoje"
                          : dateLabel(a.date, { day: "2-digit", month: "2-digit" })}
                        <br />
                        {a.time}
                      </span>
                    </Button>
                  ))
                ) : (
                  <p className="py-3 text-[11px] text-muted-foreground">
                    Sem próximos atendimentos.
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!professionals.length && (
        <EmptyState
          title="Nenhuma profissional encontrada"
          message="Tente outro filtro ou cadastre uma profissional."
        />
      )}
    </>
  );
}
export function ServicesPage() {
  const { data, openEditor, update, confirm } = useCharm();
  const { currentMembership } = useAuth();
  const isProfessional = currentMembership?.role === "professional";
  const currentProfessional = data.professionals.find((person) => person.id === currentMembership?.professional_id);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [active, setActive] = useState("all");
  const services = data.services.filter(
    (s) =>
      (!isProfessional || Boolean(currentProfessional && offersService(currentProfessional, s.id) && s.active)) &&
      normalized(s.name).includes(normalized(query)) &&
      (category === "all" || category === s.category) &&
      (active === "all" || s.active === (active === "active")),
  );
  const toggle = (id: string) => {
    const service = data.services.find((s) => s.id === id);
    if (!service) return;
    const apply = () => {
      update(
        (current) => ({
          ...current,
          services: current.services.map((s) => (s.id === id ? { ...s, active: !s.active } : s)),
        }),
        service.active ? "Serviço desativado. O histórico foi preservado." : "Serviço ativado.",
      );
    };
    if (service.active)
      confirm({
        title: `Desativar ${service.name}?`,
        description: "Os registros antigos e os agendamentos existentes serão preservados.",
        action: "Desativar serviço",
        destructive: true,
        onConfirm: apply,
      });
    else apply();
  };
  return (
    <>
      <PageHeading
        title="Serviços"
        subtitle="Seu menu de cuidados, pensado para cada necessidade."
        action={!isProfessional && (
          <Button onClick={() => openEditor({ kind: "service" })}>
            <Plus />
            Novo serviço
          </Button>
        )}
      />
      <div className="filter-bar">
        <SearchField value={query} onChange={setQuery} placeholder="Buscar serviço" />
        <select
          className="form-select capitalize"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Categoria do serviço"
        >
          <option value="all">Todas as categorias</option>
          {["cabelo", "unhas", "estética", "maquiagem", "outros"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          className="form-select"
          value={active}
          onChange={(e) => setActive(e.target.value)}
          aria-label="Situação do serviço"
        >
          <option value="all">Todos os serviços</option>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
        </select>
      </div>
      <div className="entity-grid">
        {services.map((s) => (
          <article key={s.id} className={`panel entity-card ${s.active ? "" : "inactive"}`}>
            <div className="flex items-center justify-between">
              <span className={`stat-icon color-${s.color}`}>
                <Scissors />
              </span>
              {!isProfessional && <div className="flex">
                <IconButton
                  label={`Editar ${s.name}`}
                  onClick={() => openEditor({ kind: "service", id: s.id })}
                >
                  <Pencil />
                </IconButton>
                <IconButton
                  label={`${s.active ? "Desativar" : "Ativar"} ${s.name}`}
                  onClick={() => toggle(s.id)}
                >
                  <Power />
                </IconButton>
              </div>}
            </div>
            <p className="eyebrow mt-5">{s.category}</p>
            <h2 className="mt-2 text-base font-medium">{s.name}</h2>
            {isProfessional && <p className="mt-2 text-sm font-medium text-primary">
              {currentProfessional
                ? `Sua comissão · ${professionalCommissionRate(currentProfessional, s.id)}%`
                : "Perfil profissional não vinculado"}
            </p>}
            <div className="mt-5 flex items-center justify-between border-t pt-4">
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Clock className="size-3.5" />
                {s.duration} min
              </span>
              <span className="text-base font-medium">{money(s.price)}</span>
            </div>
            {!s.active && <p className="mt-3 text-[10px] text-muted-foreground">Serviço inativo</p>}
          </article>
        ))}
      </div>
      {!services.length && (
        <EmptyState
          title="Nenhum serviço encontrado"
          message="Tente outro filtro ou crie um novo cuidado."
        />
      )}
    </>
  );
}
