import { createFileRoute } from "@tanstack/react-router";
import { UserManagementPage } from "@/components/charm/user-management";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/usuarios")({
  head: () => pageHead("Usuários e permissões", "Gerencie os acessos individuais da equipe."),
  component: UserManagementPage,
});
