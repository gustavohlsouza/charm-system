import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyWorkspace } from "@/features/charm/demo";
import { EntityEditor } from "./editor";

const mocks = vi.hoisted(() => ({
  charm: vi.fn(),
  navigate: vi.fn(),
  save: vi.fn(),
  close: vi.fn(),
}));
vi.mock("@/features/charm/store", () => ({ useCharm: mocks.charm }));
vi.mock("@/features/charm/auth-context", () => ({ useAuth: () => ({ currentMembership: null }) }));
vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  useNavigate: () => mocks.navigate,
}));

beforeEach(() => {
  vi.clearAllMocks();
  const data = createEmptyWorkspace();
  data.clients = [{ id: "c1", name: "Ana Silva", phone: "11999999999", email: "", birthday: "", notes: "" }];
  data.professionals = [{ id: "p1", name: "Carla", specialty: "Unhas", phone: "", color: "sage", commission: 30, active: true }];
  mocks.charm.mockReturnValue({
    data, today: "2026-12-19", editor: { kind: "appointment", date: "2026-12-19" },
    closeEditor: mocks.close, saveAppointment: mocks.save, update: vi.fn(), openEditor: vi.fn(),
  });
});

function selectClient() {
  fireEvent.change(screen.getByPlaceholderText("Digite para buscar uma cliente cadastrada"), { target: { value: "Ana" } });
  fireEvent.click(screen.getByRole("button", { name: /Ana Silva/ }));
}

describe("salvar agendamento", () => {
  it("aguarda a confirmação antes de fechar e abrir o dia escolhido", async () => {
    let finish: (value: null) => void = () => {};
    mocks.save.mockReturnValue(new Promise<null>((resolve) => { finish = resolve; }));
    render(<EntityEditor />);
    selectClient();
    fireEvent.click(screen.getByRole("button", { name: /Salvar agendamento/ }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0]?.[0]).toMatchObject({ clientId: "c1", professionalId: "p1", date: "2026-12-19" });
    expect(mocks.close).not.toHaveBeenCalled();
    finish(null);
    await waitFor(() => expect(mocks.close).toHaveBeenCalled());
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/agenda", search: { date: "2026-12-19" } });
  });
  it("mantém o formulário aberto quando o servidor não confirma", async () => {
    mocks.save.mockResolvedValue({ kind: "error", message: "Não foi possível confirmar." });
    render(<EntityEditor />);
    selectClient();
    fireEvent.click(screen.getByRole("button", { name: /Salvar agendamento/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível confirmar.");
    expect(mocks.close).not.toHaveBeenCalled();
  });
});
