import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "@/components/charm/overview";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Visão geral",
      "Acompanhe a rotina do seu salão no Charm: próximos atendimentos, faturamento e momentos de cuidado.",
    ),
  component: OverviewPage,
});
