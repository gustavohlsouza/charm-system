import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useAuth } from "./auth-context";
import { createEmptyWorkspace } from "./demo";
import { nailServiceAdditions, otherSystemServiceAdditions, SERVICE_CATALOG_VERSION } from "./service-catalog";
import {
  completeAppointment,
  conflictingAppointment,
  localDay,
  money,
  appointmentCommission,
  appointmentCommissionBreakdown,
  reconcileAppointmentEdit,
  serviceProductUsage,
} from "./logic";
import { localRepository } from "./storage";
import { parseCharmData } from "./storage";
import { charmAuth } from "./supabase-client";
import { watchWorkspace } from "./workspace-live";
import { mergeWorkspace } from "./workspace-merge";
import { buildHistory } from "./business-history";
import { resourceConflict } from "./daily-operations";
import { buildPushEvents } from "../../../supabase/functions/_shared/notification-events";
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
  permissions: Record<string, boolean>;
  can: (permission: string) => boolean;
  today: string;
  ready: boolean;
  syncStatus: "local" | "syncing" | "synced" | "error";
  createRemoteWorkspace: () => Promise<void>;
  editor: EditorState | null;
  openEditor: (editor: EditorState) => void;
  closeEditor: () => void;
  update: (updater: (data: CharmData) => CharmData, message?: string) => boolean;
  waitForSync: () => Promise<boolean>;
  saveAppointment: (appointment: Appointment, allowConflict?: boolean) => Promise<AppointmentSaveResult>;
  changeStatus: (id: string, status: Status) => void;
  confirmation: Confirmation | null;
  confirm: (value: Confirmation) => void;
  closeConfirmation: () => void;
  clearWorkspace: () => void;
}
const CharmContext = createContext<CharmContextValue | null>(null);
function migrateDefaultServiceCatalog(data: CharmData, actor: string): CharmData {
  if ((data.salon.serviceCatalogVersion ?? 0) >= SERVICE_CATALOG_VERSION) return data;
  const existingIds = new Set(data.services.map((service) => service.id));
  const additions = [...nailServiceAdditions, ...otherSystemServiceAdditions].filter((service) => !existingIds.has(service.id));
  return {
    ...data,
    services: [...data.services, ...additions],
    salon: { ...data.salon, serviceCatalogVersion: SERVICE_CATALOG_VERSION },
    auditLog: [
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        actor,
        action: `Catálogo atualizado: ${additions.length} novos serviços de unhas adicionados`,
        areas: ["Serviços"],
      },
      ...(data.auditLog ?? []),
    ].slice(0, 2000),
  };
}
export function CharmProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [data, setData] = useState<CharmData>(() => createEmptyWorkspace());
  const dataRef = useRef(data);
  const [today, setToday] = useState("2026-12-02");
  const [ready, setReady] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [syncStatus, setSyncStatus] = useState<"local" | "syncing" | "synced" | "error">("local");
  const versionRef = useRef<number | null>(null);
  const serverSnapshotRef = useRef<CharmData | null>(null);
  const remoteQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const writeFailureRef = useRef(0);
  const salonIdRef = useRef<string | null>(null);
  const syncEpochRef = useRef(0);
  const permissions = auth.currentMembership?.permissions ?? {};
  const can = (permission: string) => Boolean(permissions[permission]);
  const canChargeCommands =
    auth.currentMembership?.role === "receptionist" && can("charge");
  useEffect(() => {
    if (document.documentElement.dataset["nativeApp"] !== "android") return;
    const reconnect = () => setReconnectAttempt((attempt) => attempt + 1);
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, []);
  useEffect(() => {
    const day = localDay();
    setToday(day);
    try {
      const native = document.documentElement.dataset["nativeApp"] === "android";
      const scope = auth.session && auth.currentMembership
        ? `${auth.session.user.id}:${auth.currentMembership.salon_id}` : "";
      const cachedScope = localStorage.getItem("charm-workspace-scope-v1");
      const cacheAllowed = !native || Boolean(scope && scope === cachedScope);
      const stored = cacheAllowed
        ? (localRepository.read() ?? createEmptyWorkspace()) : createEmptyWorkspace();
      const loaded = migrateDefaultServiceCatalog(
        stored,
        auth.session?.user.email ?? "Sistema",
      );
      if (cacheAllowed && loaded !== stored) localRepository.write(loaded);
      dataRef.current = loaded;
      setData(loaded);
    } catch {
      toast.error("Não foi possível ler os dados salvos. Um espaço vazio foi carregado.");
      const loaded = createEmptyWorkspace();
      dataRef.current = loaded;
      setData(loaded);
    }
    if (!auth.session || !auth.currentMembership) {
      versionRef.current = null;
      serverSnapshotRef.current = null;
      salonIdRef.current = null;
      setSyncStatus("local");
      setReady(true);
      return;
    }
    const membership = auth.currentMembership;
    salonIdRef.current = membership.salon_id;
    syncEpochRef.current += 1;
    versionRef.current = null;
    serverSnapshotRef.current = null;
    setReady(false);
    setSyncStatus("syncing");
    void charmAuth
      .rpc<{ version: number; data: unknown }>(
        "get_salon_workspace",
        { p_salon_id: membership.salon_id },
        auth.session.access_token,
      )
      .then(async (workspace) => {
        if (salonIdRef.current !== membership.salon_id) return;
        let remoteData = parseCharmData(workspace.data);
        let remoteVersion = workspace.version;
        const migratedData = migrateDefaultServiceCatalog(
          remoteData,
          auth.session?.user.email ?? "Sistema",
        );
        if (migratedData !== remoteData) {
          try {
            remoteVersion = await charmAuth.rpc<number>(
              "save_salon_workspace",
              {
                p_salon_id: membership.salon_id,
                p_expected_version: workspace.version,
                p_payload: migratedData,
              },
              auth.session!.access_token,
            );
            remoteData = migratedData;
          } catch {
            const latest = await charmAuth.rpc<{ version: number; data: unknown }>(
              "get_salon_workspace",
              { p_salon_id: membership.salon_id },
              auth.session!.access_token,
            );
            const latestData = parseCharmData(latest.data);
            if ((latestData.salon.serviceCatalogVersion ?? 0) >= SERVICE_CATALOG_VERSION) {
              remoteData = latestData;
              remoteVersion = latest.version;
            } else {
              const retryData = migrateDefaultServiceCatalog(
                latestData,
                auth.session?.user.email ?? "Sistema",
              );
              remoteVersion = await charmAuth.rpc<number>(
                "save_salon_workspace",
                {
                  p_salon_id: membership.salon_id,
                  p_expected_version: latest.version,
                  p_payload: retryData,
                },
                auth.session!.access_token,
              );
              remoteData = retryData;
            }
          }
        }
        versionRef.current = remoteVersion;
        serverSnapshotRef.current = remoteData;
        dataRef.current = remoteData;
        localRepository.write(remoteData);
        if (auth.session) localStorage.setItem("charm-workspace-scope-v1", `${auth.session.user.id}:${membership.salon_id}`);
        setData(remoteData);
        setSyncStatus("synced");
      })
      .catch((error: unknown) => {
        if (salonIdRef.current !== membership.salon_id) return;
        const message = error instanceof Error ? error.message : "Falha ao carregar o salão.";
        setSyncStatus("error");
        toast.error(`Não foi possível carregar os dados do Supabase: ${message}`);
      })
      .finally(() => {
        if (salonIdRef.current === membership.salon_id) setReady(true);
      });
  }, [auth.session, auth.currentMembership, reconnectAttempt]);
  useEffect(() => {
    if (document.documentElement.dataset["nativeApp"] !== "android" || syncStatus !== "error") return;
    const retry = window.setInterval(() => {
      if (navigator.onLine) setReconnectAttempt((attempt) => attempt + 1);
    }, 15_000);
    return () => window.clearInterval(retry);
  }, [syncStatus]);
  useEffect(() => {
    if (!auth.session || !auth.currentMembership || syncStatus !== "synced") return;
    const membership = auth.currentMembership;
    const token = auth.session.access_token;
    let stopped = false;
    let loading = false;
    let requested = false;
    const refresh = async () => {
      if (stopped || !navigator.onLine || document.hidden || pendingWritesRef.current) return;
      if (loading) { requested = true; return; }
      const version = versionRef.current;
      const snapshot = dataRef.current;
      if (version === null) return;
      loading = true;
      try {
        const workspace = await charmAuth.rpc<{ version: number; data: unknown }>(
          "get_salon_workspace", { p_salon_id: membership.salon_id }, token,
        );
        if (
          stopped || salonIdRef.current !== membership.salon_id || pendingWritesRef.current ||
          versionRef.current !== version || dataRef.current !== snapshot || workspace.version <= version
        ) return;
        const next = parseCharmData(workspace.data);
        versionRef.current = workspace.version;
        serverSnapshotRef.current = next;
        dataRef.current = next;
        setData(next);
        try { localRepository.write(next); } catch { /* Storage may be unavailable. */ }
      } catch {
        // Retry on the next signal or periodic refresh.
      } finally {
        loading = false;
        if (requested && !stopped) { requested = false; void refresh(); }
      }
    };
    let unwatch = () => {};
    try { unwatch = watchWorkspace(membership.salon_id, token, () => void refresh()); } catch { /* Polling remains available. */ }
    const resume = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(resume, 8_000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      stopped = true;
      unwatch();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
    };
  }, [auth.session, auth.currentMembership, syncStatus]);
  const createRemoteWorkspace = async () => {
    if (!auth.session) throw new Error("Entre com seu e-mail para criar o salão.");
    const local = localRepository.read() ?? dataRef.current;
    await charmAuth.rpc<string>(
      "create_salon_workspace",
      { p_payload: local },
      auth.session.access_token,
    );
    await auth.reloadMemberships();
  };
  const waitForSync = async () => {
    const failures = writeFailureRef.current;
    try {
      await remoteQueue.current;
      return failures === writeFailureRef.current;
    } catch {
      return false;
    }
  };
  const update = (updater: (current: CharmData) => CharmData, message?: string) => {
    if (typeof document !== "undefined" && document.documentElement.dataset["nativeApp"] === "android" && !navigator.onLine) {
      toast.error("Conecte-se à internet para salvar alterações.");
      return false;
    }
    const previous = dataRef.current;
    const updated = updater(previous);
    const areas = (Object.keys({ ...previous, ...updated }) as (keyof CharmData)[]).filter(
      (key) => key !== "auditLog" && JSON.stringify(previous[key]) !== JSON.stringify(updated[key]),
    );
    const areaNames: Partial<Record<keyof CharmData, string>> = {
      clients: "Clientes",
      professionals: "Equipe",
      services: "Serviços",
      appointments: "Agenda e comandas",
      transactions: "Financeiro",
      products: "Estoque",
      stockMovements: "Movimentações de estoque",
      cashSessions: "Caixa",
      suppliers: "Fornecedores",
      purchases: "Compras",
      commissionPayments: "Comissões",
      professionalBonuses: "Bônus de funcionário",
      waitingList: "Lista de espera",
      salon: "Configurações do salão",
      management: "Gestão",
    };
    const entries = buildHistory(previous, updated, auth.session?.user.email ?? "Sessão local",
      auth.currentMembership?.role ?? "local", new Date().toISOString(), () => crypto.randomUUID());
    const next: CharmData = {
      ...updated,
      auditLog: [...entries, ...(updated.auditLog ?? previous.auditLog ?? [])].slice(0, 2000),
    };
    const permissionByKey: Partial<Record<keyof CharmData, string>> = {
      clients: "clients",
      professionals: "team",
      services: "services",
      appointments: "agenda",
      transactions: "finance",
      products: "inventory",
      stockMovements: "inventory",
      cashSessions: "finance",
      suppliers: "inventory",
      purchases: "inventory",
      commissionPayments: "finance",
      professionalBonuses: "settings",
      waitingList: "agenda",
      salon: "settings",
      management: "settings",
    };
    if (auth.session && auth.currentMembership) {
      if (syncStatus === "error" || versionRef.current === null) {
        toast.error("Aguarde a sincronização do salão antes de salvar.");
        return false;
      }
      const denied = areas.find((key) => {
        const permission = permissionByKey[key];
        const chargeArea =
          canChargeCommands &&
          ["transactions", "cashSessions", "products", "stockMovements"].includes(String(key));
        return permission && !can(permission) && !chargeArea;
      });
      if (denied) {
        toast.error(`Seu acesso não permite alterar ${areaNames[denied] ?? String(denied)}.`);
        return false;
      }
    }
    try {
      localRepository.write(next);
      dataRef.current = next;
      setData(next);
      if (auth.session && auth.currentMembership) {
        const membership = auth.currentMembership;
        const token = auth.session.access_token;
        const queuedEpoch = syncEpochRef.current;
        pendingWritesRef.current += 1;
        setSyncStatus("syncing");
        remoteQueue.current = remoteQueue.current
          .catch(() => undefined)
          .then(async () => {
            if (salonIdRef.current !== membership.salon_id || queuedEpoch !== syncEpochRef.current)
              return;
            let currentVersion = versionRef.current;
            let snapshot = serverSnapshotRef.current;
            if (currentVersion === null || !snapshot) throw new Error("Versão do salão indisponível.");
            let candidate = mergeWorkspace(previous, next, snapshot);
            let nextVersion: number;
            for (let attempt = 0; ; attempt += 1) {
              try {
                nextVersion = await charmAuth.rpc<number>(
                  "save_salon_workspace",
                  { p_salon_id: membership.salon_id, p_expected_version: currentVersion, p_payload: candidate },
                  token,
                );
                break;
              } catch (error) {
                const conflict = error instanceof Error &&
                  (/workspace version conflict/i.test(error.message) ||
                    ("code" in error && error.code === "40001"));
                if (!conflict || attempt >= 2) throw error;
                const latest = await charmAuth.rpc<{ version: number; data: unknown }>(
                  "get_salon_workspace", { p_salon_id: membership.salon_id }, token,
                );
                if (salonIdRef.current !== membership.salon_id || queuedEpoch !== syncEpochRef.current) return;
                snapshot = parseCharmData(latest.data);
                currentVersion = latest.version;
                candidate = mergeWorkspace(previous, next, snapshot);
              }
            }
            if (salonIdRef.current !== membership.salon_id) return;
            versionRef.current = nextVersion;
            serverSnapshotRef.current = candidate;
            const events = buildPushEvents(
              snapshot as unknown as Parameters<typeof buildPushEvents>[0],
              candidate as unknown as Parameters<typeof buildPushEvents>[1], nextVersion,
            );
            if (events.length) void charmAuth.sendPushEvents(token, membership.salon_id, events).catch(() => undefined);
            const visible = dataRef.current;
            try {
              const rebased = visible === next ? candidate : mergeWorkspace(next, visible, candidate);
              dataRef.current = rebased;
              setData(rebased);
              try { localRepository.write(rebased); } catch { /* Storage may be unavailable. */ }
            } catch {
              // A later queued edit will resolve or report its own conflict.
            }
            if (pendingWritesRef.current <= 1) setSyncStatus("synced");
            if (message) toast.success(`${message} Sincronizado.`);
          })
          .catch(async (error: unknown) => {
            if (salonIdRef.current !== membership.salon_id) return;
            writeFailureRef.current += 1;
            syncEpochRef.current += 1;
            const messageText = error instanceof Error ? error.message : "Falha de sincronização.";
            try {
              const workspace = await charmAuth.rpc<{ version: number; data: unknown }>(
                "get_salon_workspace",
                { p_salon_id: membership.salon_id },
                token,
              );
              const remoteData = parseCharmData(workspace.data);
              versionRef.current = workspace.version;
              serverSnapshotRef.current = remoteData;
              dataRef.current = remoteData;
              localRepository.write(remoteData);
              setData(remoteData);
              setSyncStatus("synced");
            } catch {
              if (dataRef.current === next) {
                dataRef.current = previous;
                setData(previous);
                try { localRepository.write(previous); } catch { /* Storage may be unavailable. */ }
              }
              setSyncStatus("error");
            }
            toast.error(
              `A alteração não foi sincronizada. Tente novamente após a conexão voltar. ${messageText}`,
            );
          })
          .finally(() => { pendingWritesRef.current -= 1; });
      } else if (message) toast.success(message);
      return true;
    } catch {
      toast.error(
        "Não foi possível salvar. Verifique se o navegador permite o armazenamento local.",
      );
      return false;
    }
  };
  const saveAppointment = async (
    appointment: Appointment,
    allowConflict = false,
  ): Promise<AppointmentSaveResult> => {
    const previous = dataRef.current.appointments.find((item) => item.id === appointment.id);
    if (previous) appointment = { ...appointment,
      ...(previous.resourceIds && !appointment.resourceIds ? { resourceIds: previous.resourceIds } : {}),
      ...(previous.seriesId ? { seriesId: previous.seriesId } : {}),
      ...(previous.startedAt ? { startedAt: previous.startedAt } : {}),
      ...(previous.endedAt ? { endedAt: previous.endedAt } : {}),
    };
    if (resourceConflict(appointment,dataRef.current.appointments))
      return { kind: "error", message: "Uma sala ou equipamento selecionado já está reservado nesse horário." };
    const commissionInputsChanged = Boolean(
      previous &&
      (previous.professionalId !== appointment.professionalId ||
        JSON.stringify(previous.serviceIds ?? [previous.serviceId]) !==
          JSON.stringify(appointment.serviceIds ?? [appointment.serviceId]) ||
        JSON.stringify(previous.servicePrices ?? []) !==
          JSON.stringify(appointment.servicePrices ?? []) ||
        previous.price !== appointment.price ||
        (previous.surcharge ?? 0) !== (appointment.surcharge ?? 0) ||
        (previous.discount ?? 0) !== (appointment.discount ?? 0) ||
        JSON.stringify(previous.products ?? []) !== JSON.stringify(appointment.products ?? [])),
    );
    if (appointment.status === "concluido") {
      const oldUnits = new Map<string, number>();
      if (previous?.stockProcessed)
        for (const line of [...(previous.products ?? []), ...(previous.serviceUsage ?? [])])
          oldUnits.set(line.productId, (oldUnits.get(line.productId) ?? 0) + line.quantity);
      const needed = new Map<string, number>();
      for (const line of [
        ...(appointment.products ?? []),
        ...(appointment.serviceUsage ??
          serviceProductUsage(appointment.serviceIds ?? [appointment.serviceId], dataRef.current)),
      ])
        needed.set(line.productId, (needed.get(line.productId) ?? 0) + line.quantity);
      const insufficient = [...needed].find(
        ([productId, amount]) =>
          amount >
          (dataRef.current.products.find((item) => item.id === productId)?.quantity ?? 0) +
            (oldUnits.get(productId) ?? 0),
      );
      if (insufficient)
        return {
          kind: "error",
          message: `Estoque insuficiente para ${dataRef.current.products.find((item) => item.id === insufficient[0])?.name ?? "um produto"}.`,
        };
    }
    const conflict = conflictingAppointment(
      appointment,
      dataRef.current.appointments,
      dataRef.current.professionals,
    );
    if (conflict?.id === "outside-availability") {
      return {
        kind: "error",
        message: "Este dia não está marcado como disponível para a profissional.",
      };
    }
    if (conflict && !allowConflict) {
      return {
        kind: "conflict",
        appointment: conflict,
        clientName:
          dataRef.current.clients.find((client) => client.id === conflict.clientId)?.name ??
          "outra cliente",
      };
    }
    const failuresBeforeSave = writeFailureRef.current;
    const success = update(
      (current) => {
        const { commissionAmount: _commissionAmount, commissionLines: _commissionLines, ...commissionBase } = appointment;
        const savedAppointment = previous?.status === "concluido" && appointment.status === "concluido"
          ? commissionInputsChanged
            ? { ...commissionBase, commissionAmount: appointmentCommission(commissionBase, current),
                commissionLines: appointmentCommissionBreakdown(commissionBase, current) }
            : { ...appointment, ...(previous.commissionLines ? { commissionLines: previous.commissionLines } : {}) }
          : appointment;
        const changes: string[] = [];
        if (!previous) changes.push("Comanda criada");
        else {
          if (previous.price !== appointment.price)
            changes.push(`Total: ${money(previous.price)} → ${money(appointment.price)}`);
          if ((previous.discount ?? 0) !== (appointment.discount ?? 0))
            changes.push(
              `Desconto: ${money(previous.discount ?? 0)} → ${money(appointment.discount ?? 0)}`,
            );
          if ((previous.surcharge ?? 0) !== (appointment.surcharge ?? 0))
            changes.push(
              `Acréscimo: ${money(previous.surcharge ?? 0)} → ${money(appointment.surcharge ?? 0)}`,
            );
          if (
            JSON.stringify(previous.payments ?? []) !== JSON.stringify(appointment.payments ?? [])
          )
            changes.push(
              `Pagamentos: ${(previous.payments ?? []).map((p) => `${p.method} ${money(p.amount)}`).join(" + ") || "sem pagamento"} → ${(appointment.payments ?? []).map((p) => `${p.method} ${money(p.amount)}`).join(" + ") || "sem pagamento"}`,
            );
          if (
            JSON.stringify(previous.products ?? []) !== JSON.stringify(appointment.products ?? [])
          )
            changes.push(
              `Produtos: ${(previous.products ?? []).map((p) => `${current.products.find((item) => item.id === p.productId)?.name ?? "Produto"} ×${p.quantity} ${money(p.unitPrice * p.quantity)}`).join(", ") || "nenhum"} → ${(appointment.products ?? []).map((p) => `${current.products.find((item) => item.id === p.productId)?.name ?? "Produto"} ×${p.quantity} ${money(p.unitPrice * p.quantity)}`).join(", ") || "nenhum"}`,
            );
          if (
            JSON.stringify(previous.servicePrices ?? []) !==
            JSON.stringify(appointment.servicePrices ?? [])
          )
            changes.push(
              `Preços dos serviços: ${(previous.servicePrices ?? []).map(money).join(" + ") || "padrão"} → ${(appointment.servicePrices ?? []).map(money).join(" + ") || "padrão"}`,
            );
          if (previous.status !== appointment.status)
            changes.push(`Situação alterada para ${appointment.status}`);
          if (previous.date !== appointment.date || previous.time !== appointment.time)
            changes.push(
              `Horário: ${previous.date} ${previous.time} → ${appointment.date} ${appointment.time}`,
            );
          if (previous.professionalId !== appointment.professionalId)
            changes.push(
              `Profissional: ${current.professionals.find((item) => item.id === previous.professionalId)?.name ?? "—"} → ${current.professionals.find((item) => item.id === appointment.professionalId)?.name ?? "—"}`,
            );
          if (
            JSON.stringify(previous.serviceIds ?? [previous.serviceId]) !==
            JSON.stringify(appointment.serviceIds ?? [appointment.serviceId])
          )
            changes.push(
              `Serviços: ${(previous.serviceIds ?? [previous.serviceId]).map((serviceId) => current.services.find((item) => item.id === serviceId)?.name ?? "Serviço").join(" + ")} → ${(appointment.serviceIds ?? [appointment.serviceId]).map((serviceId) => current.services.find((item) => item.id === serviceId)?.name ?? "Serviço").join(" + ")}`,
            );
        }
        if (
          savedAppointment.commissionAmount !== undefined &&
          savedAppointment.commissionAmount !== previous?.commissionAmount
        )
          changes.push(
            `Comissão: ${money(previous?.commissionAmount ?? 0)} → ${money(savedAppointment.commissionAmount)}`,
          );
        const loggedAppointment = changes.length
          ? {
              ...savedAppointment,
              history: [
                ...(previous?.history ?? appointment.history ?? []),
                {
                  id: crypto.randomUUID(),
                  date: `${localDay()} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
                  description: changes.join(" · "),
                },
              ],
            }
          : savedAppointment;
        const saved = {
          ...current,
          appointments: current.appointments.some((a) => a.id === savedAppointment.id)
            ? current.appointments.map((a) =>
                a.id === savedAppointment.id ? loggedAppointment : a,
              )
            : [...current.appointments, loggedAppointment],
        };
        return reconcileAppointmentEdit(saved, previous, loggedAppointment);
      },
      allowConflict ? "Encaixe salvo no mesmo horário." : "Agendamento salvo com sucesso.",
    );
    if (!success) return { kind: "error", message: "Não foi possível salvar o agendamento. Confira a conexão e tente novamente." };
    await remoteQueue.current;
    if (writeFailureRef.current !== failuresBeforeSave) {
      return { kind: "error", message: "O agendamento não foi confirmado pelo servidor. Confira a conexão e tente salvar novamente." };
    }
    return null;
  };
  const changeStatus = (id: string, status: Status) => {
    const apply = () => {
      const saved = update(
        (current) => {
          const previous = current.appointments.find((item) => item.id === id);
          if (!previous) return current;
          const next = {
            ...previous,
            status,
            history: [
              ...(previous.history ?? []),
              {
                id: crypto.randomUUID(),
                date: `${localDay()} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
                description: `Situação: ${previous.status} → ${status}`,
              },
            ],
          };
          return reconcileAppointmentEdit(
            {
              ...current,
              appointments: current.appointments.map((item) => (item.id === id ? next : item)),
            },
            previous,
            next,
          );
        },
        status === "cancelado"
          ? "Agendamento cancelado."
          : status === "faltou"
            ? "Não comparecimento registrado no histórico."
            : "Agendamento confirmado.",
      );
      if (saved && status === "cancelado") {
        void waitForSync().then((confirmed) => {
          if (confirmed) setEditor((current) =>
            current?.kind === "appointment" && current.id === id ? null : current);
        });
      }
    };
    if (status === "cancelado") {
      const completed =
        dataRef.current.appointments.find((item) => item.id === id)?.status === "concluido";
      setConfirmation({
        title: "Cancelar agendamento?",
        description: completed
          ? "A comanda será cancelada. Os produtos voltarão ao estoque e o financeiro registrará o estorno. O histórico será preservado."
          : "O atendimento será cancelado, mas continuará no histórico da cliente.",
        action: "Cancelar agendamento",
        destructive: true,
        onConfirm: apply,
      });
    } else if (status === "concluido") {
      const target = dataRef.current.appointments.find((item) => item.id === id);
      if (target && !target.stockProcessed) {
        const requiredStock = [
          ...(target.products ?? []),
          ...(target.serviceUsage ??
            serviceProductUsage(target.serviceIds ?? [target.serviceId], dataRef.current)),
        ];
        const requiredByProduct = new Map<string, number>();
        for (const line of requiredStock)
          requiredByProduct.set(
            line.productId,
            (requiredByProduct.get(line.productId) ?? 0) + line.quantity,
          );
        const unavailable = [...requiredByProduct].find(
          ([productId, quantity]) =>
            quantity >
            (dataRef.current.products.find((product) => product.id === productId)?.quantity ?? 0),
        );
        if (unavailable) {
          toast.error(
            `Estoque insuficiente para ${dataRef.current.products.find((item) => item.id === unavailable[0])?.name ?? "um produto"}.`,
          );
          return;
        }
      }
      const netIncome = dataRef.current.transactions
        .filter((t) => t.appointmentId === id)
        .reduce((sum, t) => sum + (t.type === "entrada" ? t.amount : -t.amount), 0);
      const hasIncome = netIncome > 0;
      const paidNow = Math.min(
        target?.price ?? 0,
        (target?.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0),
      );
      const dueNow = Math.max(0, (target?.price ?? 0) - paidNow);
      setConfirmation({
        title: "Concluir atendimento",
        description: hasIncome
          ? "A entrada deste atendimento já está registrada. Se os itens ou valores mudaram, o sistema registrará os ajustes necessários."
          : dueNow > 0
            ? `O pagamento recebido será lançado no financeiro. A cliente ficará com saldo pendente de ${money(dueNow)}.`
            : "O pagamento recebido será lançado no financeiro.",
        action: hasIncome ? "Concluir atendimento" : "Concluir e registrar pagamento",
        onConfirm: () => {
          update((current) => completeAppointment(current, id, true, auth.session?.user.id), "Atendimento concluído.");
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
        permissions,
        can,
        today,
        ready,
        syncStatus,
        createRemoteWorkspace,
        editor,
        openEditor: setEditor,
        closeEditor: () => setEditor(null),
        update,
        waitForSync,
        saveAppointment,
        changeStatus,
        confirmation,
        confirm: setConfirmation,
        closeConfirmation: () => setConfirmation(null),
        clearWorkspace: () => {
          update(
            (current) => ({
              ...current,
              appointments: [],
              waitingList: [],
            }),
            "Agenda e lista de espera limpas. Clientes e equipe foram preservados.",
          );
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
