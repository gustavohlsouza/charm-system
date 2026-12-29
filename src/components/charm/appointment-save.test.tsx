import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyWorkspace } from "@/features/charm/demo";
import { EntityEditor } from "./editor";

const mocks = vi.hoisted(() => ({
  charm: vi.fn(),
  navigate: vi.fn(),
  save: vi.fn(),
  close: vi.fn(),
  membership: { current: null as null | { role: string; professional_id: string } },
}));
vi.mock("@/features/charm/store", () => ({ useCharm: mocks.charm }));
vi.mock("@/features/charm/auth-context", () => ({ useAuth: () => ({ currentMembership: mocks.membership.current }) }));
vi.mock("@tanstack/react-router", async (original) => ({
  ...await original<typeof import("@tanstack/react-router")>(),
  useNavigate: () => mocks.navigate,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.membership.current = null;
  const data = createEmptyWorkspace();
  data.clients = [{ id: "c1", name: "Ana Silva", phone: "11999999999", email: "", birthday: "", notes: "" }];
  data.professionals = [{ id: "p1", name: "Carla", specialty: "Unhas", phone: "", color: "sage", commission: 30, active: true }];
  mocks.charm.mockReturnValue({
    data, today: "2026-12-19", editor: { kind: "appointment", date: "2026-12-19" },
    closeEditor: mocks.close, saveAppointment: mocks.save, update: vi.fn(), openEditor: vi.fn(),
    waitForSync: vi.fn().mockResolvedValue(true), can: () => true,
  });
});

function selectClient() {
  fireEvent.change(screen.getByPlaceholderText("Buscar pelo nome"), { target: { value: "Ana" } });
  fireEvent.click(screen.getByRole("option", { name: "Ana Silva" }));
  const service = screen.getByRole("combobox", { name: "Serviço 1" }) as HTMLSelectElement;
  fireEvent.change(service, { target: { value: service.options[1]!.value } });
}

it("mostra sugestões pelo nome parcial e permite selecionar pelo teclado", () => {
  render(<EntityEditor />);
  const input = screen.getByRole("combobox", { name: "Cliente" });
  fireEvent.change(input, { target: { value: "silv" } });
  expect(screen.getByRole("option", { name: "Ana Silva" })).toBeVisible();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByText("Cliente selecionada")).toBeVisible();
  expect(input).toHaveValue("Ana Silva");
});

it("informa quando não há clientes correspondentes", () => {
  render(<EntityEditor />);
  fireEvent.change(screen.getByRole("combobox", { name: "Cliente" }), { target: { value: "Inexistente" } });
  expect(screen.getByRole("status")).toHaveTextContent("Nenhuma cliente encontrada");
});

it("permite à profissional selecionar uma cliente disponível sem correspondência exata", () => {
  mocks.membership.current = { role: "professional", professional_id: "p1" };
  render(<EntityEditor />);
  fireEvent.change(screen.getByRole("combobox", { name: "Cliente" }), { target: { value: "silva" } });
  fireEvent.click(screen.getByRole("option", { name: "Ana Silva" }));
  expect(screen.getByText("Cliente selecionada")).toBeVisible();
});

it("prepara um pedido para a recepção quando a cliente não está disponível", () => {
  mocks.membership.current = { role: "professional", professional_id: "p1" };
  const state = mocks.charm();
  mocks.charm.mockReturnValue({ ...state, can: () => false });
  render(<EntityEditor />);
  fireEvent.change(screen.getByRole("combobox", { name: "Cliente" }), { target: { value: "Maria Nova" } });
  fireEvent.click(screen.getByRole("button", { name: "Preparar pedido à recepção" }));
  const request = screen.getByRole("textbox", { name: "Pedido para a recepção" }) as HTMLTextAreaElement;
  expect(request.value).toContain("Cliente: Maria Nova");
  expect(request.value).toContain("Horário:");
});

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

describe("chegada da cliente", () => {
  it("encaminha o cancelamento para uma única confirmação", () => {
    const data = createEmptyWorkspace();
    data.clients = [{ id: "c1", name: "Ana Silva", phone: "", email: "", birthday: "", notes: "" }];
    data.appointments = [{ id: "a1", clientId: "c1", serviceId: data.services[0]!.id,
      professionalId: "p1", date: "2026-12-19", time: "09:00", duration: 30,
      price: 45, status: "pendente", notes: "" }];
    const changeStatus = vi.fn();
    const confirm = vi.fn();
    mocks.charm.mockReturnValue({ data, editor: { kind: "appointment", id: "a1" },
      can: () => true, changeStatus, confirm });
    render(<EntityEditor />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar horário" }));
    expect(changeStatus).toHaveBeenCalledTimes(1);
    expect(changeStatus).toHaveBeenCalledWith("a1", "cancelado");
    expect(confirm).not.toHaveBeenCalled();
  });
  it("agrupa horários do mesmo dia antes de abrir a comanda", async () => {
    const data = createEmptyWorkspace();
    data.clients = [{ id: "c1", name: "Ana Silva", phone: "", email: "", birthday: "", notes: "" }];
    const base = { clientId: "c1", serviceId: data.services[0]!.id, professionalId: "p1",
      date: "2026-12-19", time: "09:00", duration: 30, price: 45, status: "pendente" as const, notes: "" };
    data.appointments = [{ ...base, id: "a1" }, { ...base, id: "a2", time: "11:00", professionalId: "p2" },
      { ...base, id: "a3", date: "2026-12-20" }];
    const openEditor = vi.fn();
    let changed = data;
    const update = vi.fn((fn: (d: typeof data) => typeof data) => { changed = fn(data); return true; });
    mocks.charm.mockReturnValue({ data, editor: { kind: "appointment", id: "a1" },
      can: () => true, update, waitForSync: async () => true, openEditor });
    render(<EntityEditor />);
    expect(screen.queryByText("Pagamento")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Registrar chegada e abrir comanda/ }));
    await waitFor(() => expect(openEditor).toHaveBeenCalledWith({
      kind: "appointment", id: "a1", appointmentView: "command",
    }));
    expect(changed.appointments.map((a) => a.visitStage)).toEqual(["atendimento", "atendimento", undefined]);
  });
});
