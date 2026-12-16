import { afterEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage, CharmAuthError, charmAuth } from "./supabase-client";

const rateLimited =
  "Muitos e-mails foram enviados em sequência. Aguarde cerca de 1 minuto e tente de novo.";

afterEach(() => vi.unstubAllGlobals());

describe("authErrorMessage", () => {
  it("traduz o limite de envio de e-mails do Supabase", () => {
    expect(authErrorMessage("email rate limit exceeded", 429)).toBe(rateLimited);
    expect(authErrorMessage("429: email rate limit exceeded", 429)).toBe(rateLimited);
  });

  it("avisa para esperar em qualquer resposta 429", () => {
    expect(authErrorMessage("something unexpected", 429)).toBe(rateLimited);
  });

  it("traduz credenciais inválidas", () => {
    expect(authErrorMessage("Invalid login credentials", 400)).toBe("E-mail ou senha incorretos.");
  });

  it("mantém mensagens que já estão em português", () => {
    expect(authErrorMessage("Salon and valid email are required", 400)).toBe(
      "Salon and valid email are required",
    );
  });

  it("preserva o status e o código do erro", () => {
    const error = new CharmAuthError(rateLimited, 429, "over_email_send_rate_limit");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(429);
    expect(error.code).toBe("over_email_send_rate_limit");
  });
});

describe("charmAuth.inviteMember", () => {
  it("converte o 429 da função de convite em aviso amigável", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: rateLimited,
            code: "email_rate_limited",
            retry_after_seconds: 60,
          }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const error = await charmAuth
      .inviteMember("token", { salonId: "salon-1", email: "pessoa@exemplo.com" })
      .catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(CharmAuthError);
    expect((error as CharmAuthError).message).toBe(rateLimited);
    expect((error as CharmAuthError).status).toBe(429);
    expect((error as CharmAuthError).code).toBe("email_rate_limited");
  });
});
