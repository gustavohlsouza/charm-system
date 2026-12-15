import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
describe("Charm navigation", () => {
  it.each([
    "/",
    "/agenda",
    "/clientes",
    "/equipe",
    "/servicos",
    "/estoque",
    "/financeiro",
    "/relatorios",
    "/conferencia",
    "/configuracoes",
    "/login",
    "/usuarios",
  ])("matches a page for %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const leaf = router.matchRoutes(path).at(-1);
    expect(leaf?.routeId).not.toBe(rootRouteId);
    expect(leaf?.pathname).toBe(path);
  });
});
