import { createFileRoute } from "@tanstack/react-router";
import { ClientsPage } from "@/components/charm/entities";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/clientes")({
  head: () =>
    pageHead(
      "Clientes",
      "Conheça suas clientes, preferências e histórico de atendimentos com o Charm.",
    ),
  component: ClientsPage,
});
