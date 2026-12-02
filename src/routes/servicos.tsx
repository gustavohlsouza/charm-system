import { createFileRoute } from "@tanstack/react-router";
import { ServicesPage } from "@/components/charm/entities";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/servicos")({
  head: () =>
    pageHead(
      "Serviços",
      "Organize seu menu de cuidados, preços e durações com os serviços do Charm.",
    ),
  component: ServicesPage,
});
