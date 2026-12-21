import { createFileRoute } from "@tanstack/react-router";
import { BusinessHistoryPage } from "@/components/charm/business-history";
import { pageHead } from "@/features/charm/metadata";
export const Route = createFileRoute("/historico")({
  head: () => pageHead("Histórico de alterações", "Consulte as alterações registradas no salão."),
  component: BusinessHistoryPage,
});
