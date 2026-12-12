import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createDemo } from "./demo";
import { completeAppointment, conflictingAppointment, localDay } from "./logic";
import { localRepository } from "./storage";
import type { Appointment, AppointmentSaveResult, CharmData, EditorState, Status } from "./types";
interface Confirmation {
  title: string;
  description: string;
  action: string;
  destructive?: boolean;
  onConfirm: () => void;
  alternative?: { label: string; action: () => void };
}
interface CharmContextValue {
  data: CharmData;
  today: string;
  ready: boolean;
  editor: EditorState | null;
  openEditor: (editor: EditorState) => void;
  closeEditor: () => void;
  update: (updater: (data: CharmData) => CharmData, message?: string) => boolean;
  saveAppointment: (appointment: Appointment, allowConflict?: boolean) => AppointmentSaveResult;
  changeStatus: (id: string, status: Status) => void;
  confirmation: Confirmation | null;
  confirm: (value: Confirmation) => void;
  closeConfirmation: () => void;
  reset: () => void;
}
const CharmContext = createContext<CharmContextValue | null>(null);
export function CharmProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CharmData>(() => createDemo());
  const dataRef = useRef(data);
  const [today, setToday] = useState("2026-12-02");
  const [ready, setReady] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  useEffect(() => {
    const day = localDay();
    setToday(day);
    try {
      const loaded = localRepository.read() ?? createDemo(day);
      dataRef.current = loaded;
      setData(loaded);
    } catch {
      toast.error(
        "Não foi possível ler os dados salvos. Os dados de demonstração foram carregados.",
      );
      const loaded = createDemo(day);
      dataRef.current = loaded;
      setData(loaded);
    }
    setReady(true);
  }, []);
  const update = (updater: (current: CharmData) => CharmData, message?: string) => {
    const next = updater(dataRef.current);
    try {
      localRepository.write(next);
      dataRef.current = next;
      setData(next);
      if (message) toast.success(message);
      return true;
    } catch {
      toast.error(
        "Não foi possível salvar. Verifique se o navegador permite o armazenamento local.",
      );
      return false;
    }
  };
  const saveAppointment = (
    appointment: Appointment,
    allowConflict = false,
  ): AppointmentSaveResult => {
    const conflict = conflictingAppointment(appointment, dataRef.current.appointments);
    if (conflict && !allowConflict) {
      return {
        kind: "conflict",
        appointment: conflict,
        clientName:
          dataRef.current.clients.find((client) => client.id === conflict.clientId)?.name ??
          "outra cliente",
      };
    }
    const success = update(
      (current) => {
        const previous = current.appointments.find((item) => item.id === appointment.id);
        const changes: string[] = [];
        if (!previous) changes.push("Comanda criada");
        else {
          if (previous.price !== appointment.price)
            changes.push(`Total alterado para R$ ${appointment.price.toFixed(2)}`);
          if ((previous.discount ?? 0) !== (appointment.discount ?? 0))
            changes.push(`Desconto alterado para R$ ${(appointment.discount ?? 0).toFixed(2)}`);
          if ((previous.surcharge ?? 0) !== (appointment.surcharge ?? 0))
            changes.push(`Acréscimo alterado para R$ ${(appointment.surcharge ?? 0).toFixed(2)}`);
          if (
            JSON.stringify(previous.payments ?? []) !== JSON.stringify(appointment.payments ?? [])
          )
            changes.push("Formas de pagamento atualizadas");
          if (
            JSON.stringify(previous.products ?? []) !== JSON.stringify(appointment.products ?? [])
          )
            changes.push("Produtos da comanda atualizados");
          if (
            JSON.stringify(previous.servicePrices ?? []) !==
            JSON.stringify(appointment.servicePrices ?? [])
          )
            changes.push("Preços dos serviços atualizados");
          if (previous.status !== appointment.status)
            changes.push(`Situação alterada para ${appointment.status}`);
        }
        const loggedAppointment = changes.length
          ? {
              ...appointment,
              history: [
                ...(previous?.history ?? appointment.history ?? []),
                {
                  id: crypto.randomUUID(),
                  date: `${localDay()} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
                  description: changes.join(" · "),
                },
              ],
            }
          : appointment;
        return {
          ...current,
          appointments: current.appointments.some((a) => a.id === appointment.id)
            ? current.appointments.map((a) => (a.id === appointment.id ? loggedAppointment : a))
            : [...current.appointments, loggedAppointment],
        };
      },
      allowConflict ? "Encaixe salvo no mesmo horário." : "Agendamento salvo com sucesso.",
    );
    return success ? null : { kind: "error", message: "Não foi possível salvar o agendamento." };
  };
  const changeStatus = (id: string, status: Status) => {
    const apply = () =>
      update(
        (current) => ({
          ...current,
          appointments: current.appointments.map((a) => (a.id === id ? { ...a, status } : a)),
        }),
        status === "cancelado" ? "Agendamento cancelado." : "Agendamento confirmado.",
      );
    if (status === "cancelado")
      setConfirmation({
        title: "Cancelar agendamento?",
        description: "O atendimento será cancelado, mas continuará no histórico da cliente.",
        action: "Cancelar agendamento",
        destructive: true,
        onConfirm: apply,
      });
    else if (status === "concluido") {
      const hasIncome = dataRef.current.transactions.some((t) => t.appointmentId === id);
      setConfirmation({
        title: "Concluir atendimento",
        description: hasIncome
          ? "A entrada deste atendimento já está registrada. Nenhum lançamento será duplicado."
          : "Deseja registrar também a entrada deste atendimento no financeiro?",
        action: hasIncome ? "Concluir atendimento" : "Concluir e registrar entrada",
        onConfirm: () => {
          update((current) => completeAppointment(current, id, true), "Atendimento concluído.");
        },
        ...(!hasIncome
          ? {
              alternative: {
                label: "Concluir sem lançamento",
                action: () => {
                  update(
                    (current) => completeAppointment(current, id, false),
                    "Atendimento concluído sem lançamento.",
                  );
                },
              },
            }
          : {}),
      });
    } else apply();
  };
  return (
    <CharmContext.Provider
      value={{
        data,
        today,
        ready,
        editor,
        openEditor: setEditor,
        closeEditor: () => setEditor(null),
        update,
        saveAppointment,
        changeStatus,
        confirmation,
        confirm: setConfirmation,
        closeConfirmation: () => setConfirmation(null),
        reset: () => {
          update(() => createDemo(today), "Dados de demonstração restaurados.");
        },
      }}
    >
      {children}
    </CharmContext.Provider>
  );
}
export function useCharm() {
  const context = useContext(CharmContext);
  if (!context) throw new Error("CharmProvider is required");
  return context;
}
