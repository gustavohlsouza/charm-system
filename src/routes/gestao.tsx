import { createFileRoute } from "@tanstack/react-router";
import { ManagementPage } from "@/components/charm/management";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/gestao")({
  head: () => pageHead("Central de gestão", "Indicadores, metas e fechamento do salão."),
  component: ManagementPage,
});
