import { useState } from "react";
import {
  Wallet,
  TrendingUp,
  CalendarDays,
  ArrowUpRight,
  Download,
  Printer,
  MessageCircle,
} from "lucide-react";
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
  appointmentCommission,
  appointmentCommissionBreakdown,
  professionalCommissionRate,
  commissionLedger,
  serviceProductUsage,
  clientFollowupHref,
  professionalAvailableMinutes,
} from "@/features/charm/logic";
import { PageHeading, Panel, StatCard, Field, EmptyState, Avatar } from "./shared";
import { RevenueChart, RankingChart } from "./charts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
export function ReportsPage() {
  const { data, today, update, confirm } = useCharm();
  const defaults = monthRange(today);
  const [startValue, setStart] = useState<string | null>(null);
  const [endValue, setEnd] = useState<string | null>(null);
  const [payoutAmounts, setPayoutAmounts] = useState<Record<string, string>>({});
  const [reportTab, setReportTab] = useState("overview");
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
      const firstDay = parseDay(start);
      const lastDay = parseDay(end);
      let availableMinutes = 0;
      for (
        const cursor = new Date(firstDay);
        cursor <= lastDay;
        cursor.setDate(cursor.getDate() + 1)
      )
        availableMinutes += professionalAvailableMinutes(professional, localDay(cursor));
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
  const serviceMargins = new Map<
    string,
    { revenue: number; materials: number; commission: number }
  >();
  for (const appointment of periodAppointments.filter((item) => item.status === "concluido")) {
    const serviceIds = appointmentServiceIds(appointment);
    const serviceValues =
      appointment.servicePrices ??
      serviceIds.map((id) => data.services.find((service) => service.id === id)?.price ?? 0);
    const servicesGross = serviceValues.reduce((sum, value) => sum + value, 0);
    const retailGross = (appointment.products ?? []).reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );
    const gross = servicesGross + retailGross;
    const discount = Math.min(appointment.discount ?? 0, gross);
    const adjustment =
      appointment.price - (Math.max(0, gross - discount) + (appointment.surcharge ?? 0));
    const netLines = serviceValues.map((value) =>
      gross > 0 ? Math.max(0, value + ((adjustment - discount) * value) / gross) : 0,
    );
    const netTotal = netLines.reduce((sum, value) => sum + value, 0);
    const usage = appointment.serviceUsage ?? serviceProductUsage(serviceIds, data);
    const materialCost = usage.reduce((sum, line) => {
      const cost =
        line.unitPrice || data.products.find((product) => product.id === line.productId)?.cost || 0;
      return sum + cost * line.quantity;
    }, 0);
    const commission = appointmentCommission(appointment, data);
    serviceIds.forEach((serviceId, index) => {
      const row = serviceMargins.get(serviceId) ?? { revenue: 0, materials: 0, commission: 0 };
      const share = netTotal > 0 ? (netLines[index] ?? 0) / netTotal : 0;
      row.revenue += netLines[index] ?? 0;
      row.materials += materialCost * share;
      row.commission += commission * share;
      serviceMargins.set(serviceId, row);
    });
  }
  const profitableServices = [...serviceMargins.entries()]
    .map(([id, values]) => ({
      id,
      name: data.services.find((item) => item.id === id)?.name ?? "Serviço removido",
      ...values,
      profit: values.revenue - values.materials - values.commission,
      margin:
        values.revenue > 0
          ? ((values.revenue - values.materials - values.commission) / values.revenue) * 100
          : 0,
    }))
    .sort((a, b) => b.profit - a.profit);
  const commissionRows = data.professionals.map((professional) => {
    const completedForProfessional = data.appointments.filter(
      (appointment) =>
        appointment.status === "concluido" &&
        appointment.professionalId === professional.id &&
        appointment.date >= start &&
        appointment.date <= end,
    );
    const rates = [
      ...new Set(
        completedForProfessional.flatMap((appointment) =>
          appointmentServiceIds(appointment).map((serviceId) =>
            professionalCommissionRate(professional, serviceId),
          ),
        ),
      ),
    ];
    const rateLabel = `${
      rates.length === 0
        ? `${professional.commission}% padrão`
        : rates.length === 1
          ? `${rates[0]}% aplicado`
          : "Variável por serviço"
    } · ${completedForProfessional.length} ${completedForProfessional.length === 1 ? "atendimento" : "atendimentos"}`;
    return {
      professional,
      rateLabel,
      appointments: completedForProfessional.map((appointment) => ({
        appointment,
        commission: appointmentCommission(appointment, data),
        breakdown: appointmentCommissionBreakdown(appointment, data),
      })),
      ...commissionLedger(data, professional.id, start, end),
    };
  });
  const commissionSummary = commissionRows.reduce(
    (summary, row) => ({
      earned: summary.earned + row.earned,
      paid: summary.paid + row.paid,
      balance: summary.balance + row.balance,
    }),
    { earned: 0, paid: 0, balance: 0 },
  );
  const exportCsv = () => {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = [
      ["Data", "Tipo", "Descrição", "Categoria", "Valor", "Pagamento", "Profissional", "Cliente"],
      ...data.transactions
        .filter((item) => item.date >= start && item.date <= end)
        .map((item) => [
          item.date,
          item.type,
          item.description,
          item.category,
          item.amount.toFixed(2),
          item.payment,
          data.professionals.find((person) => person.id === item.professionalId)?.name ?? "",
          data.appointments.find((appointment) => appointment.id === item.appointmentId)?.clientId
            ? (data.clients.find(
                (client) =>
                  client.id ===
                  data.appointments.find((appointment) => appointment.id === item.appointmentId)
                    ?.clientId,
              )?.name ?? "")
            : "",
        ]),
    ];
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + rows.map((row) => row.map(quote).join(";")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `charm-relatorio-${start}-${end}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const exportCommissionCsv = () => {
    const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = [
      ["Profissional", "Período inicial", "Período final", "Gerado", "Repassado", "Em aberto"],
      ...commissionRows.map(({ professional, earned, paid, balance }) => [
        professional.name,
        start,
        end,
        earned.toFixed(2),
        paid.toFixed(2),
        balance.toFixed(2),
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + rows.map((row) => row.map(quote).join(";")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `charm-comissoes-${start}-${end}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const clients = data.clients
    .map((client) => ({
      ...client,
      count: new Set(
        totals.completed
          .filter((appointment) => appointment.clientId === client.id)
          .map((appointment) => appointment.date),
      ).size,
    }))
    .filter((client) => client.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);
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
        action={
          <Button variant="outline" type="button" onClick={() => window.print()}>
            <Printer /> Imprimir
          </Button>
        }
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
      <Tabs value={reportTab} onValueChange={setReportTab} className="space-y-5">
        <TabsList className="h-auto rounded-none border-b border-border bg-transparent p-0">
          <TabsTrigger value="overview" className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none">
            Visão geral
          </TabsTrigger>
          <TabsTrigger value="commissions" className="rounded-none border-b-2 border-transparent px-4 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none">
            Comissões
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-0 space-y-5">
          <div className="flex justify-end">
            <Button variant="outline" type="button" onClick={exportCsv} disabled={start > end}>
              <Download /> Exportar CSV
            </Button>
          </div>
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
        <Panel title="Clientes frequentes" subtitle="Dias diferentes com atendimento concluído no período.">
          {clients.length ? (
            <div className="px-6 pb-6">
              {clients.map((c, i) => (
                <div key={c.id} className="flex items-center gap-3 border-b py-3 last:border-0">
                  <span className="w-3 text-[11px] text-muted-foreground">{i + 1}</span>
                  <Avatar name={c.name} color={i % 2 ? "terracotta" : "sage"} />
                  <span className="flex-1 text-xs">{c.name}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {c.count} {c.count === 1 ? "dia" : "dias"}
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
          subtitle="Tempo reservado em relação à jornada e às pausas cadastradas."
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
                  {clientFollowupHref(client.phone, client.name, data.salon.name, daysAway) && (
                    <a
                      className="reminder-whatsapp"
                      href={clientFollowupHref(
                        client.phone,
                        client.name,
                        data.salon.name,
                        daysAway,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Convidar ${client.name} para voltar pelo WhatsApp`}
                    >
                      <MessageCircle /> Convidar
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="Nenhuma cliente está há 60 dias sem atendimento." />
          )}
        </Panel>
        <Panel
          title="Rentabilidade por serviço"
          subtitle="Receita menos materiais consumidos e comissões estimadas no período."
        >
          {profitableServices.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Serviço</th>
                    <th>Receita</th>
                    <th>Materiais</th>
                    <th>Comissão</th>
                    <th>Contribuição</th>
                    <th>Margem</th>
                  </tr>
                </thead>
                <tbody>
                  {profitableServices.map((item) => (
                    <tr key={item.id}>
                      <td>{item.name}</td>
                      <td>{money(item.revenue)}</td>
                      <td>{money(item.materials)}</td>
                      <td>{money(item.commission)}</td>
                      <td className={item.profit < 0 ? "text-rose" : "text-sage"}>
                        {money(item.profit)}
                      </td>
                      <td>{item.margin.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message="Conclua atendimentos com serviços para estimar a rentabilidade." />
          )}
        </Panel>
          </div>
        </TabsContent>
        <TabsContent value="commissions" className="mt-0 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl">Comissões da equipe</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Período de {dateLabel(start)} a {dateLabel(end)} · valores dos atendimentos concluídos.
              </p>
            </div>
            <Button variant="outline" type="button" onClick={exportCommissionCsv} disabled={start > end}>
              <Download /> Exportar comissões
            </Button>
          </div>
          <section className="grid gap-4 border-y border-border py-4 sm:grid-cols-3">
            <div className="px-2">
              <span className="text-xs text-muted-foreground">Comissão gerada</span>
              <strong className="mt-1 block text-2xl">{money(commissionSummary.earned)}</strong>
            </div>
            <div className="border-border px-2 sm:border-l">
              <span className="text-xs text-muted-foreground">Repassado</span>
              <strong className="mt-1 block text-2xl text-sage">{money(commissionSummary.paid)}</strong>
            </div>
            <div className="border-border px-2 sm:border-l">
              <span className="text-xs text-muted-foreground">Em aberto</span>
              <strong className="mt-1 block text-2xl text-terracotta">{money(commissionSummary.balance)}</strong>
            </div>
          </section>
        <Panel
          title="Detalhamento por profissional"
          subtitle={`Comissões geradas, valores repassados e saldo em aberto de ${dateLabel(start)} a ${dateLabel(end)}.`}
        >
          <div className="table-wrap">
            <table className="data-table commission-table">
              <thead>
                <tr>
                  <th>Profissional / taxa aplicada</th>
                  <th>Comissão gerada</th>
                  <th>Repassado</th>
                  <th>Em aberto</th>
                  <th>Registrar repasse</th>
                </tr>
              </thead>
              <tbody>
                {commissionRows.map(({ professional, rateLabel, earned, paid, balance, appointments }) => {
                  const key = `${professional.id}:${start}:${end}`;
                  const amount = payoutAmounts[key] ?? balance.toFixed(2);
                  return (
                    <tr key={professional.id}>
                      <td>
                        <span>{professional.name}</span>
                        <p className="mt-1 text-[11px] text-muted-foreground">{rateLabel}</p>
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer text-primary hover:underline">
                            Ver cálculo por atendimento ({appointments.length})
                          </summary>
                          <div className="mt-2 max-h-56 space-y-2 overflow-auto rounded-lg bg-muted/40 p-2">
                            {appointments.length ? appointments.map(({ appointment, commission, breakdown }) => (
                              <div key={appointment.id} className="border-b border-border/70 pb-2 last:border-0">
                                <div className="flex justify-between gap-2 font-medium">
                                  <span>{dateLabel(appointment.date)} · {appointment.time} · {data.clients.find((item) => item.id === appointment.clientId)?.name ?? "Cliente"}</span>
                                  <span>{money(commission)}</span>
                                </div>
                                {breakdown.map((line, index) => (
                                  <p key={line.serviceId + index} className="mt-1 flex justify-between gap-2 text-muted-foreground">
                                    <span>{line.serviceName} · base {money(line.adjustedValue)} × {line.rate}%</span>
                                    <span>{money(line.commission)}</span>
                                  </p>
                                ))}
                                {(appointment.discount ?? 0) > 0 && <p className="text-muted-foreground">Desconto aplicado: {money(appointment.discount ?? 0)}</p>}
                                {appointment.commissionAmount !== undefined && appointment.commissionAmount > 0 && (
                                  <p className="mt-1 text-[10px] text-muted-foreground">Total preservado do fechamento original. Os valores por serviço usam as taxas atualmente configuradas.</p>
                                )}
                                {commission === 0 && (
                                  <p className="mt-1 text-[10px] text-amber-700">Comissão zerada: confira se a taxa do serviço ou a taxa padrão está configurada acima de 0%.</p>
                                )}
                              </div>
                            )) : <p className="text-muted-foreground">Nenhum atendimento concluído neste período.</p>}
                          </div>
                        </details>
                      </td>
                      <td>{money(earned)}</td>
                      <td>{money(paid)}</td>
                      <td>
                        <strong>{money(balance)}</strong>
                      </td>
                      <td>
                        <form
                          className="commission-payout-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            const value = Number(amount);
                            if (!Number.isFinite(value) || value <= 0 || value > balance) return;
                            const paymentId = crypto.randomUUID();
                            const note = `Repasse da comissão de ${dateLabel(start)} a ${dateLabel(end)}`;
                            confirm({
                              title: "Confirmar repasse de comissão?",
                              description: `Registrar ${money(value)} para ${professional.name} no período de ${dateLabel(start)} a ${dateLabel(end)}. O valor também será lançado como despesa no financeiro.`,
                              action: "Registrar repasse",
                              onConfirm: () => {
                                const saved = update(
                                  (current) => ({
                                    ...current,
                                    commissionPayments: [
                                      ...(current.commissionPayments ?? []),
                                      {
                                        id: paymentId,
                                        professionalId: professional.id,
                                        amount: value,
                                        date: today,
                                        periodStart: start,
                                        periodEnd: end,
                                        note,
                                      },
                                    ],
                                    transactions: [
                                      {
                                        id: paymentId,
                                        type: "despesa",
                                        description: `Repasse · ${professional.name}`,
                                        category: "Comissões",
                                        amount: value,
                                        date: today,
                                        payment: "Transferência",
                                        professionalId: professional.id,
                                        commissionPeriodStart: start,
                                        commissionPeriodEnd: end,
                                      },
                                      ...current.transactions,
                                    ],
                                  }),
                                  "Repasse de comissão registrado.",
                                );
                                if (saved)
                                  setPayoutAmounts((current) => ({ ...current, [key]: "" }));
                              },
                            });
                          }}
                        >
                          <input
                            className="form-input"
                            type="number"
                            min="0.01"
                            max={balance}
                            step="0.01"
                            value={amount}
                            onChange={(event) =>
                              setPayoutAmounts((current) => ({
                                ...current,
                                [key]: event.target.value,
                              }))
                            }
                            aria-label={`Valor do repasse para ${professional.name}`}
                            disabled={!balance}
                          />
                          <Button type="submit" size="sm" disabled={!balance || !amount}>
                            Pagar
                          </Button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!commissionRows.length && (
            <EmptyState message="Cadastre profissionais para acompanhar as comissões." />
          )}
        </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}
