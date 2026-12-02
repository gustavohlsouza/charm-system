import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/charm/settings";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/configuracoes")({
  head: () =>
    pageHead(
      "Configurações",
      "Personalize a identidade do seu salão e gerencie os dados locais da demonstração Charm.",
    ),
  component: SettingsPage,
});
