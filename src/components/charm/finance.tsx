import { useState } from "react";
import { Plus, ArrowDownLeft, ArrowUpRight, Wallet, Percent, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "./date-input";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { money, dateLabel, monthRange, periodTotals } from "@/features/charm/logic";
import { PageHeading, StatCard, Panel, EmptyState, Field, IconButton } from "./shared";
export function FinancePage() {
  const { data, today, openEditor, update, confirm } = useCharm();
  const { session, currentMembership } = useAuth();
  const operatorId = session?.user.id ?? "local";
  const defaults = monthRange(today);
  const [startValue, setStart] = useState<string | null>(null);
  const [endValue, setEnd] = useState<string | null>(null);
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const [openingCash, setOpeningCash] = useState("0");
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [cashType, setCashType] = useState<"entrada" | "saida">("saida");
  const [countedCash, setCountedCash] = useState("");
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
  const activeCash = [...(data.cashSessions ?? [])]
    .reverse()
    .find((session) => session.status === "aberto" && (session.operatorId === operatorId || (!session.operatorId && operatorId === "local")));
  const expectedCash = activeCash
    ? activeCash.openingBalance +
      activeCash.movements.reduce(
        (sum, item) => sum + (item.type === "entrada" ? item.amount : -item.amount),
        0,
      )
    : 0;
  const receivables = data.appointments
    .filter((item) => item.status === "concluido")
    .map((item) => ({
      item,
      paid: Math.min(
        item.price,
        (item.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0),
      ),
    }))
    .filter((row) => row.item.price - row.paid > 0);
  const receivableTotal = receivables.reduce((sum, row) => sum + row.item.price - row.paid, 0);
  const todayTransactions = data.transactions.filter((item) => item.date === today);
  const todayIncome = todayTransactions
    .filter((item) => item.type === "entrada")
    .reduce((sum, item) => sum + item.amount, 0);
  const todayExpenses = todayTransactions
    .filter((item) => item.type === "despesa")
    .reduce((sum, item) => sum + item.amount, 0);
  const todayReceivable = receivables
    .filter((row) => row.item.date === today)
    .reduce((sum, row) => sum + row.item.price - row.paid, 0);
  const todayCommissions = periodTotals(data, today, today).commissions;
  const openCash = (event: React.FormEvent) => {
    event.preventDefault();
    if (activeCash || !Number.isFinite(Number(openingCash)) || Number(openingCash) < 0) return;
    update(
      (current) => ({
        ...current,
        cashSessions: [
          ...(current.cashSessions ?? []),
          {
            id: crypto.randomUUID(),
            openedAt: new Date().toISOString(),
            openingBalance: Math.max(0, Number(openingCash)),
            status: "aberto",
            operatorId,
            operatorName: session?.user.email ?? "Sessão local",
            movements: [],
          },
        ],
      }),
      "Caixa aberto.",
    );
  };
  const addCashMovement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeCash || Number(cashAmount) <= 0 || !cashNote.trim()) return;
    update(
      (current) => ({
        ...current,
        cashSessions: current.cashSessions.map((session) =>
          session.id === activeCash.id
            ? {
                ...session,
                movements: [
                  ...session.movements,
                  {
                    id: crypto.randomUUID(),
                    type: cashType,
                    amount: Number(cashAmount),
                    note: cashNote.trim(),
                    time: new Date().toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  },
                ],
              }
            : session,
        ),
      }),
      cashType === "entrada" ? "Entrada de caixa registrada." : "Saída de caixa registrada.",
    );
    setCashAmount("");
    setCashNote("");
  };
  const closeCash = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeCash) return;
    const counted = Math.max(0, Number(countedCash));
    const difference = counted - expectedCash;
    confirm({
      title: "Fechar o caixa?",
      description: `Saldo esperado: ${money(expectedCash)}. Valor contado: ${money(counted)}. Diferença: ${money(difference)}. Após fechar, esta sessão não poderá receber novos movimentos.`,
      action: "Fechar caixa",
      onConfirm: () =>
        update(
          (current) => ({
            ...current,
            cashSessions: current.cashSessions.map((session) =>
              session.id === activeCash.id
                ? {
                    ...session,
                    status: "fechado",
                    closedAt: new Date().toISOString(),
                    closingBalance: counted,
                  }
                : session,
            ),
          }),
          `Caixa fechado. Diferença: ${money(difference)}.`,
        ),
    });
  };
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
      <section className="daily-finance-grid" aria-label="Resumo financeiro de hoje">
        <StatCard
          label="Entradas hoje"
          value={money(todayIncome)}
          icon={ArrowDownLeft}
          color="sage"
          note="Recebimentos lançados hoje"
        />
        <StatCard
          label="Despesas hoje"
          value={money(todayExpenses)}
          icon={ArrowUpRight}
          color="terracotta"
          note="Saídas registradas hoje"
        />
        <StatCard
          label="A receber hoje"
          value={money(todayReceivable)}
          icon={Wallet}
          color="blue"
          note="Saldo pendente das comandas de hoje"
        />
        <StatCard
          label="Comissões hoje"
          value={money(todayCommissions)}
          icon={Percent}
          color="gold"
          note="Estimativa sobre serviços concluídos"
        />
      </section>
      <Panel
        title="Caixa"
        subtitle={
          activeCash
            ? `Aberto desde ${new Date(activeCash.openedAt).toLocaleString("pt-BR")}`
            : "Abra o caixa para acompanhar o dinheiro recebido e as movimentações."
        }
      >
        {activeCash ? (
          <>
            <div className="cash-session-summary">
              <span>Saldo esperado</span>
              <strong>{money(expectedCash)}</strong>
              <span>Entradas e saídas de dinheiro durante o expediente</span>
            </div>
            <div className="cash-movements">
              {activeCash.movements
                .slice()
                .reverse()
                .slice(0, 5)
                .map((movement) => (
                  <div key={movement.id}>
                    <span>
                      {movement.time} · {movement.note}
                    </span>
                    <b className={movement.type === "entrada" ? "cash-match" : "cash-difference"}>
                      {movement.type === "entrada" ? "+" : "−"} {money(movement.amount)}
                    </b>
                  </div>
                ))}
              {activeCash.movements.length === 0 && (
                <p>Nenhuma movimentação registrada neste caixa ainda.</p>
              )}
            </div>
            <form className="cash-session-actions" onSubmit={addCashMovement}>
              <Field label="Movimento">
                <select
                  className="form-select"
                  value={cashType}
                  onChange={(event) => setCashType(event.target.value as "entrada" | "saida")}
                >
                  <option value="entrada">Entrada</option>
                  <option value="saida">Saída</option>
                </select>
              </Field>
              <Field label="Valor (R$)">
                <input
                  className="form-select"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={cashAmount}
                  onChange={(event) => setCashAmount(event.target.value)}
                />
              </Field>
              <Field label="Descrição">
                <input
                  className="form-select"
                  required
                  value={cashNote}
                  onChange={(event) => setCashNote(event.target.value)}
                  placeholder="Sangria, suprimento…"
                />
              </Field>
              <Button type="submit">Registrar movimento</Button>
            </form>
            <form className="cash-session-close" onSubmit={closeCash}>
              <Field label="Dinheiro contado no fechamento">
                <input
                  className="form-select"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={countedCash}
                  onChange={(event) => setCountedCash(event.target.value)}
                  placeholder={expectedCash.toFixed(2)}
                />
              </Field>
              <Button type="submit" variant="destructive">
                Fechar caixa
              </Button>
            </form>
          </>
        ) : (
          <form className="cash-session-open" onSubmit={openCash}>
            <Field label="Fundo inicial (R$)">
              <input
                className="form-select"
                type="number"
                min="0"
                step="0.01"
                value={openingCash}
                onChange={(event) => setOpeningCash(event.target.value)}
              />
            </Field>
            <Button type="submit">
              <Wallet /> Abrir caixa
            </Button>
          </form>
        )}
        {(data.cashSessions ?? []).some((session) => session.status === "fechado") && (
          <div className="cash-closures">
            <strong>Fechamentos recentes</strong>
            {[...(data.cashSessions ?? [])]
              .filter((session) => session.status === "fechado" && (currentMembership?.role === "manager" || session.operatorId === operatorId || (!session.operatorId && operatorId === "local")))
              .reverse()
              .slice(0, 5)
              .map((session) => {
                const expected =
                  session.openingBalance +
                  session.movements.reduce(
                    (sum, item) => sum + (item.type === "entrada" ? item.amount : -item.amount),
                    0,
                  );
                return (
                  <div key={session.id}>
                    <span>
                      {new Date(session.openedAt).toLocaleDateString("pt-BR")} · {session.operatorName ?? "Caixa anterior"} · contado{" "}
                      {money(session.closingBalance ?? 0)}
                    </span>
                    <span>Esperado {money(expected)}</span>
                    <b
                      className={
                        Math.abs((session.closingBalance ?? 0) - expected) < 0.01
                          ? "cash-match"
                          : "cash-difference"
                      }
                    >
                      {Math.abs((session.closingBalance ?? 0) - expected) < 0.01
                        ? "Conferido"
                        : `Diferença ${money((session.closingBalance ?? 0) - expected)}`}
                    </b>
                  </div>
                );
              })}
          </div>
        )}
      </Panel>
      <Panel
        title="Valores a receber"
        subtitle={`${receivables.length} comandas com saldo pendente`}
      >
        {receivables.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Data</th>
                  <th>Total</th>
                  <th>Recebido</th>
                  <th>Em aberto</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {receivables.map(({ item, paid }) => (
                  <tr key={item.id}>
                    <td>
                      {data.clients.find((client) => client.id === item.clientId)?.name ??
                        "Cliente"}
                    </td>
                    <td>{dateLabel(item.date)}</td>
                    <td>{money(item.price)}</td>
                    <td>{money(paid)}</td>
                    <td className="text-rose">{money(item.price - paid)}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditor({ kind: "appointment", id: item.id })}
                      >
                        Abrir comanda
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="Nenhum saldo pendente"
            message="Comandas finalizadas com pagamento parcial aparecerão aqui."
          />
        )}
        {receivableTotal > 0 && (
          <div className="receivable-total">
            Total a receber <strong>{money(receivableTotal)}</strong>
          </div>
        )}
      </Panel>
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
