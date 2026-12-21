import { createFileRoute } from "@tanstack/react-router";
import { CommissionDetails } from "@/components/charm/commission-details";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/comissoes")({
  head: () => pageHead("Comissões", "Comissões por atendimento e serviço no Charm."),
  component: CommissionDetails,
});
