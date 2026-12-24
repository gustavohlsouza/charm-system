import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Users,
  Wallet,
  TrendingUp,
  Check,
  Sparkles,
  UserPlus,
  CircleDollarSign,
  Sprout,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import {
  dateLabel,
  localDay,
  parseDay,
  money,
  periodTotals,
  monthRange,
  appointmentServiceIds,
  professionalCommissionRate,
} from "@/features/charm/logic";
import { PageHeading, StatCard, Panel, AppointmentTable, EmptyState } from "./shared";
import type { Professional, Service } from "@/features/charm/types";
import { RevenueChart } from "./charts";
import { FrontDesk } from "./front-desk";
import { LiveAttendance } from "./live-attendance";
import { QuickAccess } from "./display-preferences";
export function OverviewPage() {
  const { data, today, openEditor, can } = useCharm();
  const { currentMembership } = useAuth();
  const isProfessional = currentMembership?.role === "professional";
  const roleTitle = currentMembership?.role === "manager" ? "Visão da gerência"
    : currentMembership?.role === "supervisor" ? "Visão da supervisão"
      : currentMembership?.role === "receptionist" ? "Central da recepção"
        : isProfessional ? "Meu dia de atendimento" : "Visão geral";
  const professionalId = currentMembership?.professional_id ?? "";
  const scopedAppointments = isProfessional
    ? data.appointments.filter((item) => professionalId && item.professionalId === professionalId)
    : data.appointments;
  const scopedClientIds = new Set(scopedAppointments.map((item) => item.clientId));
  const overviewData = isProfessional
    ? {
        ...data,
        appointments: scopedAppointments,
        clients: data.clients.filter((client) => scopedClientIds.has(client.id)),
        professionals: data.professionals.filter((professional) => professional.id === professionalId),
        transactions: data.transactions.filter((transaction) => transaction.professionalId === professionalId),
        commissionPayments: (data.commissionPayments ?? []).filter((payment) => payment.professionalId === professionalId),
      }
    : data;
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const [period, setPeriod] = useState("week");
  const selectedDay = selected ?? today;
  const range = monthRange(today);
  const monthly = periodTotals(overviewData, range.start, range.end);
  const daily = periodTotals(overviewData, today, today);
  const allToday = overviewData.appointments.filter((a) => a.date === today && a.status !== "cancelado");
  const appointments = overviewData.appointments
    .filter((a) => a.date === selectedDay && ["pendente", "confirmado"].includes(a.status))
    .sort((a, b) => a.time.localeCompare(b.time));
  const chartData = Array.from({ length: period === "week" ? 7 : 14 }, (_, i) => {
    const date = parseDay(today);
    date.setDate(date.getDate() - (period === "week" ? 6 : 13) + i);
    const day = localDay(date);
    const totals = periodTotals(overviewData, day, day);
    return {
      label: dateLabel(day, { day: "2-digit", month: "2-digit" }),
      income: totals.income,
      expenses: totals.expenses,
    };
  });
  const popular = overviewData.services
    .map((service) => ({
      ...service,
      count: overviewData.appointments.filter(
        (a) => appointmentServiceIds(a).includes(service.id) && a.status === "concluido",
      ).length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  const bookedValue = allToday.reduce((sum, a) => sum + a.price, 0);
  const completedCount = allToday.filter((a) => a.status === "concluido").length;
  return (
    <>
      <PageHeading
        title={roleTitle}
        subtitle={`Confira o que espera por você nesta ${dateLabel(today, { weekday: "long" })}.`}
        action={
          <Button className="h-10" disabled={isProfessional && !professionalId} onClick={() => openEditor({ kind: "appointment" })}>
            <Plus />
            Novo agendamento
          </Button>
        }
      />
      {currentMembership?.role === "manager" && <div className="mb-4">
        <Button variant="outline" onClick={() => void navigate({ to: "/gestao" })}>
          <TrendingUp /> Abrir central de gestão <ArrowRight />
        </Button>
      </div>}
      <QuickAccess />
      {currentMembership?.role === "receptionist" && <FrontDesk />}
      {can("agenda") && <LiveAttendance />}
      {isProfessional && !professionalId && (
        <Panel title="Perfil profissional não vinculado">
          <p className="p-4 text-sm text-muted-foreground">
            Peça à gerência para vincular seu usuário ao seu cadastro em Usuários e permissões. Depois disso, seu resumo e seus horários aparecerão aqui.
          </p>
        </Panel>
      )}
      <div className="stat-grid" aria-label="Resumo de hoje">
        <StatCard
          label={isProfessional ? "Comissões hoje" : can("finance") ? "Recebido hoje" : "Concluídos hoje"}
          value={isProfessional ? money(daily.commissions) : can("finance") ? money(daily.income) : String(daily.completed.length).padStart(2, "0")}
          icon={Wallet}
          color="sage"
          note={
            <>
              <TrendingUp className="size-3 text-sage" />
              <span>{daily.completed.length} atendimentos concluídos</span>
            </>
          }
        />
        <StatCard
          label="Na agenda"
          value={String(appointments.length).padStart(2, "0")}
          icon={CalendarDays}
          color="terracotta"
          note={
            <>
              <span className="text-sage">{completedCount} concluídos hoje</span>
              <span>{appointments.length} horários por atender</span>
            </>
          }
        />
        <StatCard
          label={isProfessional ? "Clientes na sua agenda" : "Clientes"}
          value={String(overviewData.clients.length).padStart(2, "0")}
          icon={Users}
          color="rose"
          note="Na sua base de atendimento"
        />
        <StatCard
          label={isProfessional ? "Comissões neste mês" : can("finance") ? "Saldo neste mês" : "Concluídos no mês"}
          value={isProfessional ? money(monthly.commissions) : can("finance") ? money(monthly.balance) : String(monthly.completed.length).padStart(2, "0")}
          icon={TrendingUp}
          color="gold"
          note={isProfessional || !can("finance") ? `${monthly.completed.length} atendimentos concluídos no mês` : `Entradas e despesas de ${dateLabel(today, { month: "long" })}`}
        />
      </div>
      <div className="dashboard-grid">
        <div className="dashboard-primary">
          <Panel
            title="Próximos atendimentos"
            subtitle={
              selectedDay === today
                ? "Horários pendentes e confirmados para hoje."
                : dateLabel(selectedDay, { day: "numeric", month: "long" })
            }
            action={
              <span className="rounded bg-muted px-2 py-1 text-[10px] text-muted-foreground">
                {appointments.length} agendados
              </span>
            }
          >
            <AppointmentTable appointments={appointments.slice(0, 5)} compact />
            <div className="panel-footer">
              <span>{selectedDay === today ? "Sua agenda de hoje" : dateLabel(selectedDay)}</span>
              <Button
                variant="link"
                className="h-auto p-0 text-[11px]"
                onClick={() => navigate({ to: "/agenda", search: { date: selectedDay } })}
              >
                Ver agenda completa
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </Panel>
          {!isProfessional && can("finance") && (
            <Panel
              title="Faturamento"
              subtitle="Acompanhe o movimento do seu salão."
              action={
                <select
                  className="form-select h-8 text-[10px]"
                  aria-label="Período do gráfico"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                >
                  <option value="week">Últimos 7 dias</option>
                  <option value="fortnight">Últimos 14 dias</option>
                </select>
              }
            >
              <div className="mb-2 flex gap-5 px-6 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-sage" />
                  Entradas
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-primary" />
                  Despesas
                </span>
              </div>
              <RevenueChart data={chartData} />
              <div className="panel-footer">
                <span>Um olhar para os seus resultados</span>
                <Button
                  variant="link"
                  className="h-auto p-0 text-[11px]"
                  onClick={() => navigate({ to: "/financeiro" })}
                >
                  Ir para financeiro
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </Panel>
            )}
          <Panel
            title="Serviços mais procurados"
            subtitle="Os favoritos das suas clientes."
            action={<Sparkles className="size-4 text-gold" />}
          >
            {popular.some((s) => s.count > 0) ? (
              <div className="pb-5">
                {popular.map((s) => (
                  <div className="popular-service" key={s.id}>
                    <div className="mb-2 flex justify-between text-[11px]">
                      <span>{s.name}</span>
                      <span className="text-muted-foreground">{s.count} atendimentos</span>
                    </div>
                    <progress
                      aria-label={s.name}
                      className="service-progress"
                      value={s.count}
                      max={popular[0]?.count || 1}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="Os serviços concluídos aparecerão aqui." />
            )}
          </Panel>
        </div>
        <div className="dashboard-secondary">
          <MiniCalendar today={today} selected={selectedDay} onSelect={setSelected} appointments={overviewData.appointments} />
          <Panel title="Um novo começo" subtitle="Pequenas ações, uma rotina mais leve.">
            <div className="px-3 pb-4">
              <Button
                variant="ghost"
                className="quick-action"
                onClick={() => openEditor({ kind: "appointment" })}
              >
                <span className="stat-icon color-terracotta">
                  <CalendarDays />
                </span>
                Novo agendamento
                <ChevronRight />
              </Button>
              {!isProfessional && can("clients") && (
                <Button
                  variant="ghost"
                  className="quick-action"
                  onClick={() => openEditor({ kind: "client" })}
                >
                  <span className="stat-icon color-sage">
                    <UserPlus />
                  </span>
                  Nova cliente
                  <ChevronRight />
                </Button>
              )}
              {!isProfessional && can("finance") && (
                <Button
                  variant="ghost"
                  className="quick-action"
                  onClick={() => openEditor({ kind: "transaction" })}
                >
                  <span className="stat-icon color-gold">
                    <CircleDollarSign />
                  </span>
                  Novo lançamento
                  <ChevronRight />
                </Button>
              )}
            </div>
          </Panel>
          <div className="day-summary">
            <Sprout className="day-summary-icon size-6" />
            <h2 className="text-sm font-medium text-sage">Seu dia, em equilíbrio</h2>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              {allToday.length
                ? `${allToday.length} momentos de cuidado reservados para hoje. Que cada um seja especial.`
                : "Sua agenda está livre para novos momentos de cuidado."}
            </p>
            {(isProfessional || can("finance")) && (
              <div className="mt-5 flex justify-between border-t border-sage/15 pt-4 text-[10px]">
                <span className="text-muted-foreground">Valor previsto do dia</span>
                <span className="font-medium text-sage">{money(bookedValue)}</span>
              </div>
              )}
            <div className="mt-3 flex items-center gap-1.5 text-[10px] text-sage">
              <Check className="size-3" />
              {completedCount} cuidados finalizados
            </div>
          </div>
        </div>
      </div>
      {isProfessional && overviewData.professionals[0] && (
        <ProfessionalCommissionPanel
          professional={overviewData.professionals[0]}
          services={data.services}
        />
      )}
    </>
  );
}

function ProfessionalCommissionPanel({
  professional,
  services,
}: {
  professional: Professional;
  services: Service[];
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const normalizedSearch = search
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
  const categories = ["unhas", "cabelo", "estética", "maquiagem", "outros"];
  const categoryLabels: Record<string, string> = {
    unhas: "Unhas · manicure e pedicure",
    cabelo: "Cabelo",
    estética: "Estética",
    maquiagem: "Maquiagem",
    outros: "Outros",
  };
  const filteredServices = services.filter((service) => {
    const serviceName = service.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR");
    return (
      service.active &&
      (category === "all" || service.category === category) &&
      (!normalizedSearch || serviceName.includes(normalizedSearch))
    );
  });
  const personalizedServices = filteredServices.filter(
    (service) => (professional.commissionByService?.[service.id] ?? 0) > 0,
  );
  const visibleServices =
    showAll || normalizedSearch ? filteredServices : personalizedServices;
  const visibleCategories = categories.filter((item) =>
    visibleServices.some((service) => service.category === item),
  );

  return (
    <Panel
      title="Minha comissão por serviço"
      subtitle="Consulte a porcentagem aplicada nos seus atendimentos."
    >
      <div className="space-y-4 px-4 pb-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/15 bg-primary/[0.04] p-4">
          <div>
            <p className="text-xs text-muted-foreground">Comissão padrão</p>
            <p className="mt-1 font-display text-3xl font-semibold text-primary">
              {professional.commission.toLocaleString("pt-BR")}%
            </p>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
            Serviços personalizados usam uma taxa própria. Os demais seguem a comissão padrão.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Pesquisar serviço..."
              aria-label="Pesquisar serviço na comissão"
              className="pl-9"
            />
          </label>
          <select
            className="form-select"
            aria-label="Filtrar comissões por categoria"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="all">Todas as categorias</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {categoryLabels[item]}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowAll((value) => !value)}
            aria-pressed={showAll}
          >
            {showAll ? "Mostrar personalizadas" : "Ver todos os serviços"}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground" aria-live="polite">
          {normalizedSearch
            ? `${filteredServices.length} serviço(s) encontrados.`
            : showAll
              ? `${filteredServices.length} serviço(s) · ${personalizedServices.length} com taxa personalizada.`
              : `${personalizedServices.length} serviço(s) com taxa personalizada.`}
          {!showAll && !normalizedSearch && " Os demais usam a taxa padrão."}
        </p>

        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {visibleCategories.map((itemCategory) => {
            const rows = visibleServices.filter((service) => service.category === itemCategory);
            const customCount = rows.filter(
              (service) => (professional.commissionByService?.[service.id] ?? 0) > 0,
            ).length;
            return (
              <details
                key={itemCategory}
                className="group rounded-lg border border-border/70 bg-background"
                open={!showAll && !normalizedSearch}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-sm font-medium marker:hidden hover:bg-muted/30">
                  <span>{categoryLabels[itemCategory]}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {showAll || normalizedSearch
                      ? `${customCount} personalizadas · ${rows.length} serviços`
                      : `${rows.length} personalizadas`}
                  </span>
                </summary>
                <div className="border-t border-border/70 px-2">
                  {rows.map((service) => {
                    const hasCustomRate =
                      (professional.commissionByService?.[service.id] ?? 0) > 0;
                    const rate = professionalCommissionRate(professional, service.id);
                    return (
                      <div
                        key={service.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-2 py-3 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium" title={service.name}>
                            {service.name}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {hasCustomRate ? "Taxa personalizada" : "Comissão padrão"}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold tabular-nums ${hasCustomRate ? "bg-primary/10 text-primary" : "bg-muted text-foreground"}`}
                        >
                          {rate.toLocaleString("pt-BR")}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
          {!visibleServices.length && (
            <EmptyState
              message={
                normalizedSearch
                  ? "Nenhum serviço corresponde à busca."
                  : showAll
                    ? "Nenhum serviço ativo encontrado."
                    : "Nenhum serviço tem taxa personalizada. A comissão padrão se aplica a todos."
              }
            />
          )}
        </div>
      </div>
    </Panel>
  );
}

function MiniCalendar({
  today,
  selected,
  onSelect,
  appointments,
}: {
  today: string;
  selected: string;
  onSelect: (day: string) => void;
  appointments: import("@/features/charm/types").Appointment[];
}) {
  const [month, setMonth] = useState<string | null>(null);
  const current = parseDay(month ?? today);
  const first = new Date(current.getFullYear(), current.getMonth(), 1);
  const last = new Date(current.getFullYear(), current.getMonth() + 1, 0);
  const move = (n: number) =>
    setMonth(localDay(new Date(current.getFullYear(), current.getMonth() + n, 1)));
  return (
    <Panel
      title={dateLabel(localDay(current), { month: "long", year: "numeric" }).replace(/^./, (c) =>
        c.toUpperCase(),
      )}
      action={
        <div className="flex">
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Mês anterior"
            onClick={() => move(-1)}
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Próximo mês"
            onClick={() => move(1)}
          >
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      }
    >
      <div className="calendar-widget">
        <div className="calendar-week">
          {["D", "S", "T", "Q", "Q", "S", "S"].map((day, i) => (
            <span key={i}>{day}</span>
          ))}
          {Array.from({ length: first.getDay() }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: last.getDate() }, (_, i) => {
            const day = localDay(new Date(current.getFullYear(), current.getMonth(), i + 1));
            const hasEvents = appointments.some(
              (a) => a.date === day && a.status !== "cancelado",
            );
            return (
              <Button
                key={day}
                variant="ghost"
                className={`calendar-day ${day === selected ? "selected" : ""} ${hasEvents ? "has-events" : ""}`}
                aria-label={dateLabel(day)}
                aria-pressed={day === selected}
                onClick={() => onSelect(day)}
              >
                {i + 1}
              </Button>
            );
          })}
        </div>
        <div className="mt-4 flex justify-center gap-4 border-t pt-4 text-[9px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-primary" />
            Dia selecionado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1 rounded-full bg-primary" />
            Agendamentos
          </span>
        </div>
      </div>
    </Panel>
  );
}
