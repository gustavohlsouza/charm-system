import { createFileRoute } from "@tanstack/react-router";
import { FinancePage } from "@/components/charm/finance";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/financeiro")({
  head: () =>
    pageHead(
      "Financeiro",
      "Acompanhe entradas, despesas, resultado e comissões estimadas do salão no Charm.",
    ),
  component: FinancePage,
});
