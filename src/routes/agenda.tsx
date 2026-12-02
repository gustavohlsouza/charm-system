import { createFileRoute } from "@tanstack/react-router";
import { AgendaPage } from "@/components/charm/agenda";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/agenda")({
  head: () =>
    pageHead(
      "Agenda",
      "Organize os atendimentos do seu salão por dia, semana ou mês com a agenda Charm.",
    ),
  validateSearch: (search: Record<string, unknown>): { date?: string } =>
    typeof search["date"] === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(search["date"]) &&
    !Number.isNaN(new Date(`${search["date"]}T12:00:00`).getTime())
      ? { date: search["date"] }
      : {},
  component: AgendaRoute,
});
function AgendaRoute() {
  const search = Route.useSearch();
  return <AgendaPage {...(search.date ? { initialDate: search.date } : {})} />;
}
