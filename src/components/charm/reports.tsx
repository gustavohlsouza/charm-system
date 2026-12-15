import { useState } from "react";
import { Wallet, TrendingUp, CalendarDays, ArrowUpRight, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "./date-input";
import { useCharm } from "@/features/charm/store";
import {
  money,
  monthRange,
  periodTotals,
  parseDay,
  localDay,
  dateLabel,
  appointmentServiceIds,
  minutes,
} from "@/features/charm/logic";
import { PageHeading, Panel, StatCard, Field, EmptyState, Avatar } from "./shared";
import { RevenueChart, RankingChart } from "./charts";
export function ReportsPage() {
  const { data, today } = useCharm();
  const defaults = monthRange(today);
  const [startValue, setStart] = useState<string | null>(null);
  const [endValue, setEnd] = useState<string | null>(null);
  const start = startValue ?? defaults.start;
  const end = endValue ?? defaults.end;
  const totals = periodTotals(data, start, end);
  const periodAppointments = data.appointments.filter((a) => a.date >= start && a.date <= end);
  const missed = periodAppointments.filter((a) => a.status === "faltou").length;
  const cancelled = periodAppointments.filter((a) => a.status === "cancelado").length;
  const returning = data.clients
    .map((client) => {
      const visits = data.appointments.filter(
        (a) => a.clientId === client.id && a.status === "concluido",
      );
      const last = visits
        .map((a) => a.date)
        .sort()
        .at(-1);
      const daysAway = last
        ? Math.floor((parseDay(today).getTime() - parseDay(last).getTime()) / 86400000)
        : -1;
      return { client, last, daysAway, count: visits.length };
    })
    .filter((item) => item.last && item.daysAway >= 60)
    .sort((a, b) => b.daysAway - a.daysAway)
    .slice(0, 8);
  const ranking = (
    items: { id: string; name: string }[],
    key: "serviceId" | "professionalId" | "clientId",
  ) =>
    items
      .map((item) => ({
        ...item,
        count: totals.completed.filter((a) =>
          key === "serviceId" ? appointmentServiceIds(a).includes(item.id) : a[key] === item.id,
        ).length,
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  const services = ranking(data.services, "serviceId");
  const professionals = ranking(data.professionals, "professionalId");
  const occupancy = data.professionals
    .filter((item) => item.active)
    .map((professional) => {
      const hasConfiguredAvailability = Boolean(professional.availability);
      const schedule = professional.availability ?? {
        days: [1, 2, 3, 4, 5],
        start: "09:00",
        end: "18:00",
        blockedDates: [],
      };
      const firstDay = parseDay(start);
      const lastDay = parseDay(end);
      const periodDays = Math.max(
        0,
        Math.floor((lastDay.getTime() - firstDay.getTime()) / 86400000) + 1,
      );
      const fullWeeks = Math.floor(periodDays / 7);
      const remainder = periodDays % 7;
      let workingDays = fullWeeks * schedule.days.length;
      for (let offset = 0; offset < remainder; offset++)
        if (schedule.days.includes((firstDay.getDay() + offset) % 7)) workingDays++;
      const blocked = new Set(schedule.blockedDates);
      const blockedWorkingDays = [...blocked].filter((day) => {
        const blockedDate = parseDay(day);
        return (
          blockedDate >= firstDay &&
          blockedDate <= lastDay &&
          schedule.days.includes(blockedDate.getDay())
        );
      }).length;
      const availableMinutes =
        Math.max(0, workingDays - blockedWorkingDays) *
        Math.max(0, minutes(schedule.end) - minutes(schedule.start));
      const bookedMinutes = periodAppointments
        .filter(
          (item) =>
            item.professionalId === professional.id &&
            !["cancelado", "faltou"].includes(item.status),
        )
        .reduce((sum, item) => sum + item.duration, 0);
      return {
        professional,
        bookedMinutes,
        availableMinutes,
        rate: availableMinutes ? Math.min(100, (bookedMinutes / availableMinutes) * 100) : 0,
        hasConfiguredAvailability,
      };
    });
  const clients = ranking(data.clients, "clientId");
  const days = Math.floor((parseDay(end).getTime() - parseDay(start).getTime()) / 86400000) + 1;
  const buckets = Math.min(Math.max(days, 0), 14);
  const step = Math.max(1, Math.ceil(days / 14));
  const chart = Array.from({ length: Math.min(buckets, Math.ceil(days / step)) }, (_, i) => {
    const date = parseDay(start);
    date.setDate(date.getDate() + i * step);
    const bucketStart = localDay(date);
    const bucketEnd = new Date(date);
    bucketEnd.setDate(bucketEnd.getDate() + step - 1);
    const sum = periodTotals(
      data,
      bucketStart,
      localDay(bucketEnd) < end ? localDay(bucketEnd) : end,
    );
    return {
      label: dateLabel(bucketStart, { day: "2-digit", month: "2-digit" }),
      income: sum.income,
      expenses: sum.expenses,
    };
  });
  return (
    <>
      <PageHeading
        title="Relatórios"
        subtitle="Transforme os resultados do seu salão em novos caminhos."
      />
      <div className="filter-bar">
        <Field label="De">
          <DateInput
            aria-label="Data inicial"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="Até">
          <DateInput aria-label="Data final" value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Button
          variant="outline"
          className="mt-5"
          onClick={() => {
            const d = parseDay(today);
            d.setDate(d.getDate() - 29);
            setStart(localDay(d));
            setEnd(today);
          }}
        >
          Últimos 30 dias
        </Button>
        <Button
          variant="ghost"
          className="mt-5"
          onClick={() => {
            setStart(null);
            setEnd(null);
          }}
        >
          Este mês
        </Button>
      </div>
      {start > end && (
        <p role="alert" className="form-error mb-5">
          A data inicial deve ser anterior ou igual à data final.
        </p>
      )}
      <div className="stat-grid">
        <StatCard
          label="Faturamento"
          value={money(totals.income)}
          icon={Wallet}
          color="sage"
          note="Entradas registradas no período"
        />
        <StatCard
          label="Despesas"
          value={money(totals.expenses)}
          icon={ArrowUpRight}
          color="terracotta"
          note="Saídas registradas no período"
        />
        <StatCard
          label="Atendimentos"
          value={totals.completed.length}
          icon={CalendarDays}
          color="rose"
          note="Cuidados concluídos no período"
        />
        <StatCard
          label="Ticket médio"
          value={money(
            totals.completed.length
              ? totals.completed.reduce((sum, a) => sum + a.price, 0) / totals.completed.length
              : 0,
          )}
          icon={TrendingUp}
          color="gold"
          note="Valor médio dos atendimentos"
        />
      </div>
      <div className="report-grid">
        <Panel title="Entradas e despesas" subtitle="O ritmo dos seus resultados.">
          {chart.length && (totals.income || totals.expenses) ? (
            <RevenueChart data={chart} />
          ) : (
            <EmptyState message="Nenhum lançamento no período selecionado." />
          )}
        </Panel>
        <Panel title="Serviços mais realizados" subtitle="Cuidados que conquistam suas clientes.">
          {services.length ? (
            <RankingChart data={services} />
          ) : (
            <EmptyState message="Conclua atendimentos para ver os serviços mais realizados." />
          )}
        </Panel>
        <Panel
          title="Profissionais em destaque"
          subtitle="Atendimentos concluídos por profissional."
        >
          {professionals.length ? (
            <RankingChart
              data={professionals.map((p) => ({ ...p, name: p.name.split(" ")[0] ?? p.name }))}
            />
          ) : (
            <EmptyState message="Nenhum atendimento concluído neste período." />
          )}
        </Panel>
        <Panel title="Clientes frequentes" subtitle="Histórias que continuam por aqui.">
          {clients.length ? (
            <div className="px-6 pb-6">
              {clients.map((c, i) => (
                <div key={c.id} className="flex items-center gap-3 border-b py-3 last:border-0">
                  <span className="w-3 text-[11px] text-muted-foreground">{i + 1}</span>
                  <Avatar name={c.name} color={i % 2 ? "terracotta" : "sage"} />
                  <span className="flex-1 text-xs">{c.name}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {c.count} {c.count === 1 ? "visita" : "visitas"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="As clientes com atendimentos concluídos aparecerão aqui." />
          )}
        </Panel>
        <Panel title="Presença no período" subtitle="Cancelamentos e faltas registrados na agenda.">
          <div className="attendance-summary">
            <div>
              <strong>{totals.completed.length}</strong>
              <span>concluídos</span>
            </div>
            <div>
              <strong>{missed}</strong>
              <span>não compareceram</span>
            </div>
            <div>
              <strong>{cancelled}</strong>
              <span>cancelados</span>
            </div>
            <p>
              Baseado nos agendamentos entre {dateLabel(start)} e {dateLabel(end)}.
            </p>
          </div>
        </Panel>
        <Panel
          title="Ocupação da equipe"
          subtitle="Tempo agendado em relação aos horários disponíveis cadastrados."
        >
          <div className="grid gap-4 p-5">
            {occupancy.map(
              ({
                professional,
                bookedMinutes,
                availableMinutes,
                rate,
                hasConfiguredAvailability,
              }) => (
                <div key={professional.id} className="grid gap-2">
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{professional.name}</span>
                    <strong>
                      {rate.toFixed(0)}% {!hasConfiguredAvailability && <small>estimado</small>}
                    </strong>
                  </div>
                  <progress
                    className="h-2 w-full accent-primary"
                    max="100"
                    value={rate}
                    aria-label={`Ocupação de ${professional.name}`}
                  />
                  <p className="text-xs text-muted-foreground">
                    {Math.floor(bookedMinutes / 60)}h agendadas ·{" "}
                    {Math.floor(availableMinutes / 60)}h disponíveis
                    {!hasConfiguredAvailability && " · referência seg–sex, 9h–18h"}
                  </p>
                </div>
              ),
            )}
            {!occupancy.length && (
              <EmptyState message="Cadastre profissionais para acompanhar a ocupação." />
            )}
          </div>
        </Panel>
        <Panel title="Clientes para reconectar" subtitle="Último atendimento há 60 dias ou mais.">
          {returning.length ? (
            <div className="px-6 pb-6">
              {returning.map(({ client, last, daysAway }) => (
                <div
                  key={client.id}
                  className="flex items-center gap-3 border-b py-3 last:border-0"
                >
                  <Avatar name={client.name} color="rose" />
                  <span className="min-w-0 flex-1 text-xs">
                    {client.name}
                    <span className="mt-1 block text-[10px] text-muted-foreground">
                      Última visita: {dateLabel(last ?? "")}
                    </span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">{daysAway} dias</span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="Nenhuma cliente está há 60 dias sem atendimento." />
          )}
        </Panel>
      </div>
    </>
  );
}
