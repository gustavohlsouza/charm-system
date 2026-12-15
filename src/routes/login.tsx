import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/login")({
  head: () => pageHead("Entrar", "Acesse o Charm com seu e-mail."),
  component: () => null,
});
