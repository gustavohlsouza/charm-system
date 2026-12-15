import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowUpRight, CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeading, Panel, StatCard } from "@/components/charm/shared";
import { useCharm } from "@/features/charm/store";
import { inspectData, type DataIssue } from "@/features/charm/quality";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/conferencia")({
  head: () => pageHead("Conferência de dados", "Revise agenda, cadastros, estoque e financeiro."),
  component: DataQualityPage,
});

type Filter = "all" | DataIssue["severity"];

function DataQualityPage() {
  const { data, today, openEditor } = useCharm();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const issues = useMemo(() => inspectData(data, today), [data, today]);
  const critical = issues.filter((item) => item.severity === "critical").length;
  const warnings = issues.filter((item) => item.severity === "warning").length;
  const suggestions = issues.filter((item) => item.severity === "info").length;
  const filtered = filter === "all" ? issues : issues.filter((item) => item.severity === filter);
  const review = (issue: DataIssue) => {
    if (issue.target) {
      openEditor({ kind: issue.target.kind, id: issue.target.id });
      return;
    }
    if (issue.productId) {
      const product = data.products.find((item) => item.id === issue.productId);
      void navigate({ to: "/estoque", search: { query: product?.name ?? "" } });
      return;
    }
    if (issue.area === "Caixa") void navigate({ to: "/financeiro" });
  };
  return (
    <>
      <PageHeading
        title="Conferência de dados"
        subtitle="Encontre registros que merecem atenção antes que virem retrabalho."
        action={
          filter !== "all" ? (
            <Button variant="outline" onClick={() => setFilter("all")}>
              Ver todos os itens
            </Button>
          ) : undefined
        }
      />
      <div className="stats-grid">
        <StatCard
          label="Pontos para revisar"
          value={critical + warnings}
          note="Erros e avisos encontrados"
          icon={TriangleAlert}
          color="terracotta"
        />
        <StatCard
          label="Críticos"
          value={critical}
          note="Vínculos ou valores inválidos"
          icon={TriangleAlert}
          color="rose"
        />
        <StatCard
          label="Sugestões"
          value={suggestions}
          note="Ações preventivas de rotina"
          icon={CircleCheck}
          color="sage"
        />
      </div>
      <Panel
        title="Registros encontrados"
        subtitle="A conferência é somente leitura. Revise cada item no cadastro antes de fazer alterações."
        action={
          <div className="quality-filters" role="group" aria-label="Filtrar conferência">
            {(
              [
                ["all", `Tudo (${issues.length})`],
                ["critical", `Críticos (${critical})`],
                ["warning", `Avisos (${warnings})`],
                ["info", `Sugestões (${suggestions})`],
              ] as [Filter, string][]
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                variant={filter === value ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        }
      >
        {filtered.length ? (
          <div className="quality-list">
            {filtered.map((issue) => (
              <article className={`quality-issue severity-${issue.severity}`} key={issue.id}>
                <span className="quality-issue-icon" aria-hidden="true">
                  {issue.severity === "critical" ? <TriangleAlert /> : <CircleCheck />}
                </span>
                <div className="quality-issue-copy">
                  <div className="quality-issue-title">
                    <strong>{issue.title}</strong>
                    <span>{issue.area}</span>
                  </div>
                  <p>{issue.detail}</p>
                </div>
                {(issue.target || issue.productId || issue.area === "Caixa") && (
                  <Button type="button" variant="outline" size="sm" onClick={() => review(issue)}>
                    Revisar <ArrowUpRight />
                  </Button>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="quality-empty">
            <CircleCheck />
            <strong>{issues.length ? "Nenhum item neste filtro" : "Tudo em ordem por aqui"}</strong>
            <p>
              {issues.length
                ? "Escolha outra categoria para ver os demais registros."
                : "Não encontramos inconsistências nos dados atuais do salão."}
            </p>
          </div>
        )}
      </Panel>
      <p className="quality-note">
        Esta conferência aponta situações comuns para revisão. Ela não altera dados nem substitui a
        validação da equipe.
      </p>
    </>
  );
}
