import { useState } from "react";
import { Plus, ArrowDownLeft, ArrowUpRight, Wallet, Percent, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "./date-input";
import { useCharm } from "@/features/charm/store";
import { money, dateLabel, monthRange, periodTotals } from "@/features/charm/logic";
import { PageHeading, StatCard, Panel, EmptyState, Field, IconButton } from "./shared";
export function FinancePage() {
  const { data, today, openEditor, update, confirm } = useCharm();
  const defaults = monthRange(today);
  const [startValue, setStart] = useState<string | null>(null);
  const [endValue, setEnd] = useState<string | null>(null);
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const start = startValue ?? defaults.start;
  const end = endValue ?? defaults.end;
  const totals = periodTotals(data, start, end);
  const transactions = data.transactions
    .filter(
      (t) =>
        t.date >= start &&
        t.date <= end &&
        (type === "all" || t.type === type) &&
        (category === "all" || t.category === category),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const categories = [...new Set(data.transactions.map((t) => t.category))].sort();
  return (
    <>
      <PageHeading
        title="Financeiro"
        subtitle="Clareza nos números. Tranquilidade para seguir crescendo."
        action={
          <Button onClick={() => openEditor({ kind: "transaction" })}>
            <Plus />
            Novo lançamento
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
        <div className="ml-auto pt-5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setStart(null);
              setEnd(null);
              setType("all");
              setCategory("all");
            }}
          >
            Este mês
          </Button>
        </div>
      </div>
      {start > end && (
        <div role="alert" className="form-error mb-5">
          A data inicial deve ser anterior ou igual à data final.
        </div>
      )}
      <div className="stat-grid">
        <StatCard
          label="Entradas do período"
          value={money(totals.income)}
          icon={ArrowDownLeft}
          color="sage"
          note="Valores registrados no financeiro"
        />
        <StatCard
          label="Despesas do período"
          value={money(totals.expenses)}
          icon={ArrowUpRight}
          color="terracotta"
          note="Investimentos e custos do salão"
        />
        <StatCard
          label="Resultado do período"
          value={money(totals.balance)}
          icon={Wallet}
          color="blue"
          note="Entradas menos despesas"
        />
        <StatCard
          label="Comissões estimadas"
          value={money(totals.commissions)}
          icon={Percent}
          color="gold"
          note="Sobre atendimentos concluídos"
        />
      </div>
      <Panel
        title="Lançamentos"
        subtitle={`${transactions.length} registros no período selecionado`}
        action={
          <div className="flex flex-wrap gap-2">
            <select
              className="form-select h-8"
              aria-label="Tipo de lançamento"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="all">Entradas e despesas</option>
              <option value="entrada">Entradas</option>
              <option value="despesa">Despesas</option>
            </select>
            <select
              className="form-select h-8"
              aria-label="Categoria financeira"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        }
      >
        {transactions.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Data</th>
                  <th>Pagamento</th>
                  <th className="text-right">Valor</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span
                          className={`stat-icon color-${t.type === "entrada" ? "sage" : "terracotta"}`}
                        >
                          {t.type === "entrada" ? <ArrowDownLeft /> : <ArrowUpRight />}
                        </span>
                        <div>
                          {t.description}
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {t.type === "entrada" ? "Entrada" : "Despesa"}
                            {t.appointmentId ? " · Atendimento" : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="text-muted-foreground">{t.category}</td>
                    <td>{dateLabel(t.date)}</td>
                    <td className="text-muted-foreground">{t.payment}</td>
                    <td
                      className={`text-right font-medium ${t.type === "entrada" ? "text-sage" : "text-primary"}`}
                    >
                      {t.type === "entrada" ? "+" : "−"} {money(t.amount)}
                    </td>
                    <td>
                      <div className="flex">
                        <IconButton
                          label={`Editar lançamento ${t.description}`}
                          onClick={() => openEditor({ kind: "transaction", id: t.id })}
                        >
                          <Pencil />
                        </IconButton>
                        <IconButton
                          label={`Excluir lançamento ${t.description}`}
                          onClick={() =>
                            confirm({
                              title: "Excluir lançamento?",
                              description: `O registro “${t.description}” será removido do financeiro. Esta ação não pode ser desfeita.`,
                              action: "Excluir lançamento",
                              destructive: true,
                              onConfirm: () => {
                                update(
                                  (current) => ({
                                    ...current,
                                    transactions: current.transactions.filter(
                                      (item) => item.id !== t.id,
                                    ),
                                  }),
                                  "Lançamento excluído.",
                                );
                              },
                            })
                          }
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Sem lançamentos neste período"
            message="Escolha outras datas ou registre uma entrada ou despesa."
          />
        )}
      </Panel>
      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        As comissões são estimativas e não são descontadas automaticamente do resultado. Registre o
        pagamento à equipe como despesa.
      </p>
    </>
  );
}
