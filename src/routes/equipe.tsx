import { createFileRoute } from "@tanstack/react-router";
import { TeamPage } from "@/components/charm/entities";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/equipe")({
  head: () =>
    pageHead(
      "Equipe",
      "Gerencie profissionais, especialidades, comissões e próximos atendimentos no Charm.",
    ),
  component: TeamPage,
});
