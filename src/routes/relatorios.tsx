import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/charm/reports";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/relatorios")({
  head: () =>
    pageHead(
      "Relatórios",
      "Veja os resultados do seu salão, serviços favoritos e profissionais em destaque no Charm.",
    ),
  component: ReportsPage,
});
