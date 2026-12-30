import { useEffect, useState, type FormEvent } from "react";
import {
  Save,
  Check,
  Plus,
  X,
  Scissors,
  CreditCard,
  NotebookText,
  Info,
  Package,
  Printer,
  Search,
  LockKeyhole,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DateInput } from "./date-input";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import {
  colorLabels,
  statusLabels,
  minutes,
  money,
  serviceProductUsage,
  appointmentServiceIds,
  dateLabel,
  localDay,
  completeAppointment,
} from "@/features/charm/logic";
import type {
  Appointment,
  AppointmentPayment,
  CommandProductItem,
  Client,
  Professional,
  Service,
  Transaction,
  Color,
  Status,
  ServiceCategory,
  EditorState,
} from "@/features/charm/types";
import { Field } from "./shared";
import { ClientCommandSummary } from "./client-command-summary";
import { needsDiscountApproval, servicePrice } from "@/features/charm/workflows";
import { CommandRequests, CommissionSplitEditor } from "./command-workflows";
import { BookingArrival, BookingForm } from "./booking-flow";
const titles = {
  appointment: "agendamento",
  client: "cliente",
  professional: "profissional",
  service: "serviço",
  transaction: "lançamento",
};
const categories: ServiceCategory[] = ["cabelo", "unhas", "estética", "maquiagem", "outros"];
const commissionCategoryLabels: Record<ServiceCategory, string> = {
  unhas: "Unhas · manicure e pedicure",
  cabelo: "Cabelo",
  estética: "Estética",
  maquiagem: "Maquiagem",
  outros: "Outros",
};
const normalizeCommissionSearch = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
const paymentMethods = [
  "Dinheiro",
  "Pix",
  "Cartão de crédito",
  "Cartão de débito",
  "Transferência",
];
export function EntityEditor() {
  const { editor, closeEditor, data } = useCharm();
  const selectedAppointment =
    editor?.kind === "appointment" && editor.id
      ? data.appointments.find((item) => item.id === editor.id)
      : undefined;
  const groupedAppointments =
    selectedAppointment && !editor?.forceSingle
      ? findClientDayAppointments(data.appointments, selectedAppointment)
      : [];
  const booking = editor?.kind === "appointment" && selectedAppointment?.status !== "concluido" && (
    !selectedAppointment || editor.appointmentView === "booking" || editor.focusField === "date"
  );
  const arrival = selectedAppointment && selectedAppointment.status !== "concluido" &&
    !editor?.appointmentView && !editor?.forceSingle &&
    (["cancelado", "faltou"].includes(selectedAppointment.status) ||
      ![selectedAppointment, ...groupedAppointments].some((a) => a.visitStage === "atendimento" || a.visitStage === "pagamento"));
  return (
    <Dialog
      open={!!editor}
      onOpenChange={(open) => {
        if (!open) closeEditor();
      }}
    >
      <DialogContent
        viewportLayout={Boolean(booking || arrival)}
        className={
          booking || arrival ? "booking-dialog" :
          editor?.kind === "appointment" ? "command-dialog" : "dialog-scroll max-w-[570px]"
        }
        onOpenAutoFocus={booking || arrival ? (event) => {
          event.preventDefault();
          (event.target as HTMLElement | null)?.focus();
        } : undefined}
      >
        {booking && editor ? <BookingForm key={`booking-${editor.id ?? "new"}`} editor={editor} /> :
        arrival && selectedAppointment ? <BookingArrival key={selectedAppointment.id} appointment={selectedAppointment} /> :
        editor?.kind === "appointment" &&
        selectedAppointment?.status === "concluido" &&
        (editor.forceSingle || groupedAppointments.length <= 1) ? (
          <CompletedAppointmentView appointment={selectedAppointment} />
        ) : editor?.kind === "appointment" && groupedAppointments.length > 1 ? (
          <GroupCommandForm key={`group-${editor.id}-${editor.appointmentView ?? "command"}`} appointments={groupedAppointments} initialPayment={editor.appointmentView === "payment"} />
        ) : (
          editor && <EditorForm key={`${editor.kind}-${editor.id ?? "new"}-${editor.appointmentView ?? ""}`} editor={editor} />
        )}
      </DialogContent>
    </Dialog>
  );
}
function findClientDayAppointments(appointments: Appointment[], selected: Appointment): Appointment[] {
  const result = appointments
    .filter(
      (item) =>
        item.clientId === selected.clientId &&
        item.date === selected.date &&
        !["cancelado", "faltou"].includes(item.status),
    )
    .sort((a, b) => a.time.localeCompare(b.time));
  return result;
}

function CompletedAppointmentView({ appointment }: { appointment: Appointment }) {
  const { data, closeEditor } = useCharm();
  const client = data.clients.find((item) => item.id === appointment.clientId);
  const professional = data.professionals.find((item) => item.id === appointment.professionalId);
  const services = appointmentServiceIds(appointment).map((serviceId, index) => ({
    name: data.services.find((item) => item.id === serviceId)?.name ?? "Serviço",
    price:
      appointment.servicePrices?.[index] ??
      data.services.find((item) => item.id === serviceId)?.price ??
      0,
  }));
  const products = (appointment.products ?? []).map((item) => ({
    name: data.products.find((product) => product.id === item.productId)?.name ?? "Produto",
    quantity: item.quantity,
    price: item.quantity * item.unitPrice,
  }));
  const totalPaid = (appointment.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Atendimento finalizado</DialogTitle>
        <DialogDescription>
          {client?.name ?? "Cliente"} · {dateLabel(appointment.date)} às {appointment.time}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4 p-4">
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3 text-sm"
        >
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="text-muted-foreground">
            Este atendimento já foi finalizado. Serviços, valores e horário estão bloqueados para edição.
          </p>
        </div>
        <div className="grid gap-3 rounded-lg border p-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Profissional</p>
            <p className="mt-1 font-medium">{professional?.name ?? "Profissional"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Horário</p>
            <p className="mt-1 font-medium">{appointment.time} · {appointment.duration} min</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Situação</p>
            <p className="mt-1 font-medium">{statusLabels[appointment.status]}</p>
          </div>
        </div>
        <div className="overflow-hidden rounded-lg border">
          <div className="border-b bg-muted/30 px-3 py-2 text-xs font-semibold">Itens da comanda</div>
          {[...services.map((item) => ({ ...item, quantity: 1 })), ...products].map((item, index) => (
            <div key={`${item.name}-${index}`} className="flex justify-between gap-3 border-b px-3 py-3 text-sm last:border-0">
              <span>{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ""}</span>
              <span className="shrink-0 tabular-nums">{money(item.price)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t bg-muted/20 px-3 py-3 text-sm font-semibold">
            <span>Total</span>
            <span>{money(appointment.price)}</span>
          </div>
          <div className="flex justify-between border-t px-3 py-2 text-xs text-muted-foreground">
            <span>Recebido</span>
            <span>{money(totalPaid)}</span>
          </div>
          <div className="flex justify-between px-3 pb-3 text-xs text-muted-foreground">
            <span>Saldo</span>
            <span>{money(Math.max(0, appointment.price - totalPaid))}</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={closeEditor}>Fechar</Button>
        </DialogFooter>
        <CommandRequests appointment={appointment} kind="estorno" />
      </div>
    </>
  );
}

function ClientProfileNotice({ client, onEdit }: { client?: Client | undefined; onEdit: () => void }) {
  if (!client) return null;
  const missing: string[] = [];
  if (client.name.trim().split(/\s+/).filter(Boolean).length < 2) missing.push("sobrenome");
  if ((client.phone ?? "").replace(/\D/g, "").length < 10) missing.push("telefone");
  if (!missing.length) return null;

  return (
    <section
      role="status"
      className="mx-4 my-3 flex flex-col gap-3 rounded-lg border border-amber-300/70 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 gap-3">
        <Info className="mt-0.5 size-4 shrink-0 text-amber-700" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Complete o cadastro da cliente</p>
          <p className="mt-0.5 text-xs leading-relaxed">
            Falta informar {missing.join(" e ")}. O telefone é necessário; e-mail e aniversário são opcionais.
          </p>
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" className="shrink-0 border-amber-300 bg-white" onClick={onEdit}>
        Atualizar cliente
      </Button>
    </section>
  );
}

function GroupCommandForm({ appointments, initialPayment = false }: { appointments: Appointment[]; initialPayment?: boolean }) {
  const { session: operatorSession } = useAuth();
  const { data, can, update, closeEditor, confirm, openEditor } = useCharm();
  const { currentMembership } = useAuth();
  const canCharge = can("finance") ||
    (currentMembership?.role === "receptionist" && can("charge"));
  const [tab, setTab] = useState(initialPayment ? "payment" : "items");
  const [newPayments, setNewPayments] = useState<AppointmentPayment[]>([{ method: "Dinheiro", amount: 0 }]);
  const [finalizing, setFinalizing] = useState(false);
  const client = data.clients.find((item) => item.id === appointments[0]?.clientId);
  const total = appointments.reduce((sum, item) => sum + item.price, 0);
  const existingPayments = appointments.flatMap((appointment) =>
    (appointment.payments ?? []).map((payment) => ({
      ...payment,
      appointmentId: appointment.id,
      professionalName:
        data.professionals.find((item) => item.id === appointment.professionalId)?.name ?? "Profissional",
    })),
  );
  const existingPaid = existingPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const addedPaid = newPayments.reduce((sum, payment) => sum + payment.amount, 0);
  const totalPaid = existingPaid + addedPaid;
  const balanceDue = Math.max(0, total - totalPaid);
  const changeDue = Math.max(0, totalPaid - total);
  const allCompleted = appointments.every((item) => item.status === "concluido");
  const hasCompleted = appointments.some((item) => item.status === "concluido");
  const stockRequirements = new Map<string, number>();
  for (const appointment of appointments) {
    if (appointment.status === "concluido" && appointment.stockProcessed) continue;
    const required = [
      ...(appointment.products ?? []),
      ...(appointment.serviceUsage ?? serviceProductUsage(appointmentServiceIds(appointment), data)),
    ];
    for (const item of required)
      stockRequirements.set(item.productId, (stockRequirements.get(item.productId) ?? 0) + item.quantity);
  }
  const unavailableStock = [...stockRequirements].find(
    ([productId, quantity]) => quantity > (data.products.find((item) => item.id === productId)?.quantity ?? 0),
  );
  const needsInventory = stockRequirements.size > 0;
  const canFinalize =
    canCharge && (!needsInventory || can("inventory") || (currentMembership?.role === "receptionist" && can("charge")));

  const paymentsForWorkspace = (current: typeof data) => {
    const pending = appointments
      .map((appointment) => current.appointments.find((item) => item.id === appointment.id))
      .filter((item): item is Appointment => Boolean(item && item.status !== "concluido"));
    const additions = new Map<string, AppointmentPayment[]>();
    const remaining = new Map(
      pending.map((item) => [
        item.id,
        Math.max(0, item.price - (item.payments ?? []).reduce((sum, payment) => sum + payment.amount, 0)),
      ]),
    );
    for (const payment of newPayments.filter((item) => item.amount > 0)) {
      let amountLeft = payment.amount;
      for (const appointment of pending) {
        const due = remaining.get(appointment.id) ?? 0;
        if (due <= 0 || amountLeft <= 0) continue;
        const amount = Math.min(due, amountLeft);
        additions.set(appointment.id, [
          ...(additions.get(appointment.id) ?? []),
          { method: payment.method, amount },
        ]);
        remaining.set(appointment.id, due - amount);
        amountLeft -= amount;
      }
      if (amountLeft > 0 && pending.length) {
        const lastId = pending[pending.length - 1]!.id;
        additions.set(lastId, [
          ...(additions.get(lastId) ?? []),
          { method: payment.method, amount: amountLeft },
        ]);
      }
    }
    return {
      ...current,
      appointments: current.appointments.map((item) => {
        const added = additions.get(item.id);
        if (!added) return item;
        const stamp = `${localDay()} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
        const summary = added.map((payment) => `${payment.method} ${money(payment.amount)}`).join(" + ");
        return {
          ...item,
          payments: [...(item.payments ?? []), ...added],
          history: [
            ...(item.history ?? []),
            { id: crypto.randomUUID(), date: stamp, description: `Pagamento registrado: ${summary}` },
          ],
        };
      }),
    };
  };

  const savePayments = () => {
    if (!canCharge) return;
    update(paymentsForWorkspace, "Pagamentos da comanda atualizados.");
    setNewPayments([]);
    closeEditor();
  };
  const printReceipt = () => {
    const popup = window.open("", "_blank", "width=480,height=720");
    if (!popup) {
      window.alert("Permita a abertura de janelas pop-up para imprimir o comprovante.");
      return;
    }
    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      })[character] ?? character);
    const rows = appointments.flatMap((appointment) => {
      const serviceRows = appointmentServiceIds(appointment).map((serviceId, index) => {
        const name = data.services.find((item) => item.id === serviceId)?.name ?? "Serviço";
        const value = appointment.servicePrices?.[index] ?? data.services.find((item) => item.id === serviceId)?.price ?? 0;
        return `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(data.professionals.find((item) => item.id === appointment.professionalId)?.name ?? "Profissional")}</td><td>${money(value)}</td></tr>`;
      });
      const productRows = (appointment.products ?? []).map((item) =>
        `<tr><td>${escapeHtml(data.products.find((product) => product.id === item.productId)?.name ?? "Produto")} × ${item.quantity}</td><td>${escapeHtml(data.professionals.find((person) => person.id === appointment.professionalId)?.name ?? "Profissional")}</td><td>${money(item.quantity * item.unitPrice)}</td></tr>`,
      );
      return [
        `<tr class="appointment"><td colspan="3">${dateLabel(appointment.date)} às ${escapeHtml(appointment.time)}</td></tr>`,
        ...serviceRows,
        ...productRows,
      ];
    }).join("");
    const payments = [...existingPayments, ...newPayments.filter((payment) => payment.amount > 0)]
      .map((payment) => `<li><span>${escapeHtml(payment.method)}</span><strong>${money(payment.amount)}</strong></li>`)
      .join("");
    popup.document.open();
    popup.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante · ${escapeHtml(client?.name ?? "Cliente")}</title><style>
      *{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#292622;margin:0 auto;padding:24px;max-width:560px}
      h1{font-size:20px;margin:0 0 4px}p{color:#68635d;margin:5px 0 16px}.brand{border-bottom:1px solid #ddd;padding-bottom:14px;margin-bottom:14px}
      table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;border-bottom:1px solid #e5e2dd;padding:8px 4px}th:last-child,td:last-child{text-align:right}
      .appointment td{background:#f5f2ed;font-weight:bold;padding-top:11px}.summary{border-top:1px solid #ccc;margin-top:14px;padding-top:12px}
      ul{list-style:none;padding:0;margin:8px 0}li,.total{display:flex;justify-content:space-between;padding:5px 0}.total{font-size:16px;font-weight:bold;border-top:1px solid #ddd;margin-top:10px;padding-top:12px}
      .foot{font-size:11px;margin-top:18px}@media print{body{padding:0}}
    </style></head><body><div class="brand"><h1>Comanda do dia</h1><p>${escapeHtml(client?.name ?? "Cliente")} · ${dateLabel(appointments[0]?.date ?? "")}</p></div>
      <table><thead><tr><th>Serviço / produto</th><th>Profissional</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="summary"><div class="total"><span>Total da comanda</span><span>${money(total)}</span></div><p>Pagamentos registrados nesta comanda:</p><ul>${payments || "<li>Nenhum pagamento registrado</li>"}</ul>
      <div class="total"><span>Falta receber</span><span>${money(balanceDue)}</span></div><p>Troco: ${money(changeDue)}</p></div>
      <p class="foot">Comprovante informativo · ${new Date().toLocaleString("pt-BR")}</p><script>window.onload=()=>{window.print();window.onafterprint=()=>window.close()}</script></body></html>`);
    popup.document.close();
  };
  const finalize = () => {
    if (!canFinalize || unavailableStock || allCompleted || finalizing) return;
    confirm({
      title: "Finalizar comanda conjunta?",
      description: `Serão finalizados ${appointments.length} atendimentos de ${client?.name ?? "esta cliente"}, totalizando ${money(total)}. Os pagamentos informados serão distribuídos entre os atendimentos e lançados no financeiro.`,
      action: "Finalizar todos",
      onConfirm: () => {
        if (finalizing) return;
        setFinalizing(true);
        const saved = update(
          (current) =>
            appointments.reduce(
              (next, appointment) =>
                appointment.status === "concluido"
                  ? next
                  : completeAppointment(next, appointment.id, true, operatorSession?.user.id),
              paymentsForWorkspace(current),
            ),
          "Todos os atendimentos da comanda foram finalizados.",
        );
        if (saved) closeEditor();
        else setFinalizing(false);
      },
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Comanda · {client?.name ?? "Cliente"}</DialogTitle>
        <DialogDescription>
          {appointments.length} atendimentos no dia · {appointments.map((item) => item.time).join(", ")}
        </DialogDescription>
      </DialogHeader>
      {hasCompleted && (
        <div
          role="status"
          className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground"
        >
          <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
          {allCompleted
            ? "Todos os atendimentos desta comanda foram finalizados; seus serviços, valores e horários não podem mais ser alterados."
            : "Atendimentos já finalizados ficam bloqueados para edição. Os demais ainda podem ser ajustados."}
        </div>
      )}
      {client && (
        <ClientCommandSummary client={client} appointments={appointments} />
      )}
      {client && (
        <ClientProfileNotice
          {...(client ? { client } : {})}
          onEdit={() => openEditor({ kind: "client", id: client.id })}
        />
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="items">Itens</TabsTrigger>
          {tab === "payment" && <TabsTrigger value="payment">Pagamento</TabsTrigger>}
        </TabsList>
        <TabsContent value="items" className="space-y-3">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Serviço / item</th><th>Profissional</th><th>Horário</th><th className="text-right">Valor (R$)</th><th /></tr>
              </thead>
              <tbody>
                {appointments.map((appointment) => {
                  const professional = data.professionals.find((item) => item.id === appointment.professionalId);
                  const serviceIds = appointmentServiceIds(appointment);
                  const services = serviceIds.map((serviceId, index) => ({
                    name: data.services.find((item) => item.id === serviceId)?.name ?? "Serviço",
                    price: appointment.servicePrices?.[index] ?? data.services.find((item) => item.id === serviceId)?.price ?? 0,
                  }));
                  const serviceTotal = services.reduce((sum, item) => sum + item.price, 0);
                  const productTotal = (appointment.products ?? []).reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
                  const adjustment = appointment.price - serviceTotal - productTotal;
                  return (
                    <tr key={appointment.id}>
                      <td>
                        <div className="space-y-1">
                          {services.map((item, index) => (
                            <div className="flex justify-between gap-3" key={`${item.name}-${index}`}>
                              <span>{item.name}</span><span>{money(item.price)}</span>
                            </div>
                          ))}
                          {(appointment.products ?? []).map((item, index) => (
                            <div className="flex justify-between gap-3" key={`${item.productId}-${index}`}>
                              <span>{data.products.find((product) => product.id === item.productId)?.name ?? "Produto"} × {item.quantity}</span>
                              <span>{money(item.unitPrice * item.quantity)}</span>
                            </div>
                          ))}
                          {Math.abs(adjustment) > 0.005 && <p className="text-[11px] text-muted-foreground">Desconto/acréscimo/ajuste: {money(adjustment)}</p>}
                          <span className={`status status-${appointment.status}`}>{statusLabels[appointment.status]}</span>
                        </div>
                      </td>
                      <td>{professional?.name ?? "Profissional"}</td>
                      <td>{appointment.time}</td>
                      <td className="text-right font-medium">{money(appointment.price)}</td>
                      <td>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={appointment.status === "concluido"}
                          onClick={() => openEditor({ kind: "appointment", id: appointment.id, forceSingle: true })}
                        >
                          {appointment.status === "concluido" ? "Finalizado" : "Individual"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><td colSpan={3} className="text-right font-semibold">Total da comanda</td><td className="text-right font-semibold">{money(total)}</td><td /></tr>
              </tfoot>
            </table>
          </div>
        </TabsContent>
        {appointments.filter((a) => a.status === "concluido").map((a) => <CommandRequests key={a.id} appointment={a} kind="estorno" />)}
        <TabsContent value="payment" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <span className="text-xs font-medium text-muted-foreground">Total da comanda</span>
              <strong className="mt-1 block text-xl">{money(total)}</strong>
            </div>
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <span className="text-xs font-medium text-muted-foreground">Já recebido</span>
              <strong className="mt-1 block text-xl text-blue-700">{money(totalPaid)}</strong>
            </div>
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <span className="text-xs font-medium text-muted-foreground">Falta receber</span>
              <strong className="mt-1 block text-xl text-emerald-700">{money(balanceDue)}</strong>
            </div>
            <div className="rounded-xl border bg-background p-4 shadow-sm">
              <span className="text-xs font-medium text-muted-foreground">Troco</span>
              <strong className="mt-1 block text-xl text-amber-700">{money(changeDue)}</strong>
            </div>
          </div>

          <section className="rounded-xl border bg-background p-4 shadow-sm">
            <div className="mb-3 flex items-start gap-3">
              <span className="rounded-lg bg-primary/10 p-2 text-primary"><CreditCard className="size-4" /></span>
              <div>
                <h3 className="font-semibold">Formas de pagamento</h3>
                <p className="text-xs text-muted-foreground">Informe como a cliente está pagando esta comanda.</p>
              </div>
            </div>
            {canCharge && !allCompleted ? (
              <div className="space-y-3">
                {newPayments.map((payment, index) => (
                  <div className="grid gap-2 rounded-lg bg-muted/30 p-3 sm:grid-cols-[minmax(0,1fr)_180px_40px] sm:items-end" key={index}>
                    <label className="space-y-1 text-xs font-medium">
                      Forma de pagamento
                      <select
                        className="form-select w-full"
                        aria-label={`Forma de pagamento ${index + 1}`}
                        value={payment.method}
                        onChange={(event) => setNewPayments((items) => items.map((item, i) => i === index ? { ...item, method: event.target.value } : item))}
                      >
                        {paymentMethods.map((method) => <option key={method}>{method}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs font-medium">
                      Valor recebido (R$)
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0,00"
                        aria-label={`Valor do pagamento ${index + 1}`}
                        value={payment.amount || ""}
                        onChange={(event) => setNewPayments((items) => items.map((item, i) => i === index ? { ...item, amount: Number(event.target.value.replace(",", ".")) || 0 } : item))}
                      />
                    </label>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Remover forma de pagamento"
                      disabled={newPayments.length === 1}
                      onClick={() => setNewPayments((items) => items.filter((_, i) => i !== index))}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setNewPayments((items) => [...items, { method: "Pix", amount: 0 }])}
                >
                  <Plus /> Adicionar outra forma
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {allCompleted ? "Esta comanda já foi finalizada." : "Você pode consultar a comanda, mas não tem acesso para registrar pagamentos."}
              </p>
            )}
          </section>

          <section className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold">Pagamentos já registrados</h3>
              <p className="text-xs text-muted-foreground">Valores informados nos agendamentos que compõem esta comanda.</p>
            </div>
            {existingPayments.length ? (
              <div className="divide-y rounded-xl border bg-background">
                {existingPayments.map((payment, index) => (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm" key={`${payment.appointmentId}-${index}`}>
                    <div><strong>{payment.method}</strong><p className="text-xs text-muted-foreground">{payment.professionalName}</p></div>
                    <strong>{money(payment.amount)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nenhum pagamento foi registrado anteriormente.</p>
            )}
          </section>
        </TabsContent>
      </Tabs>
      {unavailableStock && <p className="text-sm text-destructive">Estoque insuficiente para {data.products.find((item) => item.id === unavailableStock[0])?.name ?? "um produto"}.</p>}
      {!canFinalize && !allCompleted && <p className="text-sm text-muted-foreground">Para finalizar todos os atendimentos, é necessário ter acesso ao financeiro{needsInventory ? " e ao estoque" : ""}.</p>}
      {allCompleted && <p className="text-sm text-muted-foreground">Todos os atendimentos já foram finalizados.</p>}
      <DialogFooter className="flex-wrap">
        <Button variant="outline" onClick={printReceipt}><Printer /> Imprimir comprovante</Button>
        <Button variant="outline" onClick={closeEditor}>Fechar</Button>
        {tab === "payment" && canCharge && newPayments.some((item) => item.amount > 0) && (
          <Button variant="secondary" onClick={savePayments}>Confirmar pagamentos</Button>
        )}
        {tab === "items" && canCharge && !allCompleted && <Button onClick={() => setTab("payment")}><CreditCard /> Cobrar comanda</Button>}
        {tab === "payment" && <Button onClick={finalize} disabled={!canFinalize || Boolean(unavailableStock) || allCompleted || finalizing}><Check /> {finalizing ? "Finalizando…" : "Finalizar todos"}</Button>}
      </DialogFooter>
    </>
  );
}
function EditorForm({ editor }: { editor: EditorState }) {
  const { currentMembership } = useAuth();
  const { waitForSync } = useCharm();
  const { data, today, update, closeEditor, saveAppointment, changeStatus, confirm, openEditor, can } = useCharm();
  const appointment = data.appointments.find((a) => a.id === editor.id);
  const client = data.clients.find((c) => c.id === editor.id);
  const professional = data.professionals.find((p) => p.id === editor.id);
  const service = data.services.find((s) => s.id === editor.id);
  const transaction = data.transactions.find((t) => t.id === editor.id);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [defaultCommission, setDefaultCommission] = useState(professional?.commission ?? 30);
  const [priceOverrides, setPriceOverrides] = useState<Record<string,string>>(() =>
    Object.fromEntries(Object.entries(professional?.priceByService ?? {}).map(([id, value]) => [id,String(value)])));
  const [offeredServices, setOfferedServices] = useState<string[]>(() => professional?.serviceIds ?? (professional ? data.services.filter((s) => s.active).map((s) => s.id) : []));
  const [offeredSearch, setOfferedSearch] = useState("");
  const [commissionSearch, setCommissionSearch] = useState("");
  const [commissionCategory, setCommissionCategory] = useState<ServiceCategory | "all">("all");
  const [commissionOverrides, setCommissionOverrides] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      data.services.map((item) => [
        item.id,
        String(professional?.commissionByService?.[item.id] ?? 0),
      ] as const),
    ),
  );
  const commissionServices = data.services.filter((item) => {
    const searchable = normalizeCommissionSearch(item.name);
    const query = normalizeCommissionSearch(commissionSearch.trim());
    const enabled = offeredServices.includes(item.id) && item.active;
    return enabled && (commissionCategory === "all" || item.category === commissionCategory) && (!query || searchable.includes(query));
  });
  const visibleCommissionCategories =
    commissionCategory === "all"
      ? categories.filter((category) => commissionServices.some((item) => item.category === category))
      : [commissionCategory];
  useEffect(() => {
    if (editor.focusField !== "date") return;
    const timer = window.setTimeout(
      () =>
        document
          .querySelector<HTMLInputElement>(".command-dialog [data-focus-field='date']")
          ?.focus(),
      120,
    );
    return () => window.clearTimeout(timer);
  }, [editor.focusField]);
  const [blockedDates, setBlockedDates] = useState<string[]>(
    professional?.availability?.blockedDates ?? [],
  );
  const [newBlockedRange, setNewBlockedRange] = useState({ start: "", end: "" });
  const [dateOverrides, setDateOverrides] = useState<
    { date: string; start: string; end: string }[]
  >(professional?.availability?.dateOverrides ?? []);
  const [newDateOverride, setNewDateOverride] = useState({
    date: "",
    start: "09:00",
    end: "18:00",
  });
  const [printing, setPrinting] = useState(false);
  const [conflict, setConflict] = useState<{ appointment: Appointment; clientName: string } | null>(
    null,
  );
  const initialClientId = appointment?.clientId ?? editor.clientId ?? "";
  const [selectedProfessionalId, setSelectedProfessionalId] = useState(
    appointment?.professionalId ?? editor.professionalId ?? "",
  );
  const [selectedClientId, setSelectedClientId] = useState(initialClientId);
  const selectedAppointmentClient = data.clients.find((item) => item.id === selectedClientId);
  const [clientName, setClientName] = useState(
    data.clients.find((item) => item.id === initialClientId)?.name ?? "",
  );
  const [inlineClientFormOpen, setInlineClientFormOpen] = useState(false);
  const [inlineClientName, setInlineClientName] = useState("");
  const [inlineClientPhone, setInlineClientPhone] = useState("");
  const [inlineClientEmail, setInlineClientEmail] = useState("");
  const [inlineClientBirthday, setInlineClientBirthday] = useState("");
  const [inlineClientError, setInlineClientError] = useState("");
  const registerInlineClient = () => {
    const name = inlineClientName.trim();
    const phone = inlineClientPhone.trim();
    if (!name) {
      setInlineClientError("Informe o nome da cliente.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 10) {
      setInlineClientError("Informe um telefone válido com DDD.");
      return;
    }
    const newClient: Client = {
      id: crypto.randomUUID(),
      name,
      phone,
      email: inlineClientEmail.trim(),
      birthday: inlineClientBirthday,
      notes: "",
    };
    const saved = update(
      (current) => ({ ...current, clients: [...current.clients, newClient] }),
      "Cliente cadastrada e adicionada ao agendamento.",
    );
    if (!saved) {
      setInlineClientError("Não foi possível salvar a cliente. Tente novamente.");
      return;
    }
    setSelectedClientId(newClient.id);
    setClientName(newClient.name);
    setInlineClientFormOpen(false);
    setInlineClientError("");
    setInlineClientName("");
    setInlineClientPhone("");
    setInlineClientEmail("");
    setInlineClientBirthday("");
  };
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    appointment?.serviceIds?.length
      ? appointment.serviceIds
      : [
          appointment?.serviceId ??
            editor.serviceId ??
            data.services.find((s) => s.active)?.id ??
            "",
        ],
  );
  const [servicePrices, setServicePrices] = useState<number[]>(() => {
    const ids = appointment?.serviceIds?.length
      ? appointment.serviceIds
      : [
          appointment?.serviceId ??
            editor.serviceId ??
            data.services.find((s) => s.active)?.id ??
            "",
        ];
    return ids.map(
      (serviceId, index) =>
        appointment?.servicePrices?.[index] ??
          servicePrice(data, selectedProfessionalId, serviceId),
    );
  });
  const [commandProducts, setCommandProducts] = useState<CommandProductItem[]>(
    appointment?.products ?? [],
  );
  const [discount, setDiscount] = useState(appointment?.discount ?? 0);
  const [commissionSplit, setCommissionSplit] = useState<NonNullable<Appointment["commissionSplit"]>>(appointment?.commissionSplit ?? []);
  const [discountReason, setDiscountReason] = useState(appointment?.discountReason ?? "");
  const [surcharge, setSurcharge] = useState(appointment?.surcharge ?? 0);
  const initialService = data.services.find((s) => s.id === selectedServiceIds[0]);
  const [duration, setDuration] = useState(appointment?.duration ?? initialService?.duration ?? 60);
  const [price, setPrice] = useState(appointment?.price ?? servicePrice(data, selectedProfessionalId, selectedServiceIds[0] ?? ""));
  const [payments, setPayments] = useState<AppointmentPayment[]>(
    appointment?.payments?.length ? appointment.payments : [{ method: "Dinheiro", amount: 0 }],
  );
  const [commandTab, setCommandTab] = useState(editor.appointmentView === "payment" ? "payment" : "items");
  const canCharge = can("finance") || (currentMembership?.role === "receptionist" && can("charge"));
  const [pendingCommandIntent, setPendingCommandIntent] = useState<string | null>(null);
  const totalPaid = payments.reduce((total, payment) => total + payment.amount, 0);
  const balanceDue = Math.max(0, price - totalPaid);
  const changeDue = Math.max(0, totalPaid - price);
  const [color, setColor] = useState<Color>(professional?.color ?? service?.color ?? "terracotta");
  const [type, setType] = useState<"entrada" | "despesa">(transaction?.type ?? "entrada");
  const [category, setCategory] = useState(transaction?.category ?? "Serviços");
  const originalStatus = appointment?.status;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError("");
    const submitIntent = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const forceOverlap = submitIntent === "force-overlap";
    const effectiveIntent = forceOverlap ? pendingCommandIntent : submitIntent;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const number = (name: string) => Number(text(name));
    const id = editor.id ?? crypto.randomUUID();
    if (editor.kind === "appointment") {
      if (
        !text("clientId") ||
        !text("professionalId") ||
        !selectedServiceIds.some(Boolean) ||
        !text("date") ||
        !text("time")
      ) {
        setError("Cadastre uma cliente, um serviço e uma profissional ativa antes de agendar.");
        return;
      }
      if (discount > 0 && discount !== (appointment?.discount ?? 0) && !discountReason.trim()) {
        setError("Informe o motivo do desconto antes de salvar.");
        setCommandTab("items");
        return;
      }
      if (currentMembership?.role !== "manager" && needsDiscountApproval(data,price+discount-surcharge,discount,appointment?.id)) {
        setError("Desconto acima de 15% exige aprovação. Salve a comanda sem esse desconto e solicite a aprovação.");
        setCommandTab("items"); return;
      }
      if (duration <= 0 || duration > 1440 || price < 0) {
        setError("Informe uma duração válida e um preço maior ou igual a zero.");
        return;
      }
      if (minutes(text("time")) + duration > 1440) {
        setError("O atendimento deve terminar no mesmo dia. Ajuste o horário ou a duração.");
        return;
      }
      const status =
        effectiveIntent === "finalize"
          ? "concluido"
          : effectiveIntent === "confirm"
            ? "confirmado"
            : (text("status") as Status);
      if (status === "concluido" && !appointment?.stockProcessed) {
        const requiredStock = [
          ...commandProducts,
          ...(appointment?.serviceUsage ?? serviceProductUsage(selectedServiceIds, data)),
        ];
        const requiredByProduct = new Map<string, number>();
        for (const line of requiredStock)
          requiredByProduct.set(
            line.productId,
            (requiredByProduct.get(line.productId) ?? 0) + line.quantity,
          );
        const unavailable = [...requiredByProduct].find(
          ([productId, quantity]) =>
            quantity > (data.products.find((product) => product.id === productId)?.quantity ?? 0),
        );
        if (unavailable) {
          setError(
            `Estoque insuficiente para ${data.products.find((product) => product.id === unavailable[0])?.name ?? "um produto"}. Ajuste a quantidade ou reponha o estoque.`,
          );
          setCommandTab("items");
          return;
        }
      }
      const next: Appointment = {
        id,
        clientId: text("clientId"),
        serviceId: selectedServiceIds[0] ?? "",
        serviceIds: selectedServiceIds,
        servicePrices,
        ...(commissionSplit.length && commissionSplit.some((s) => s.professionalId === selectedProfessionalId) ? { commissionSplit } : {}),
        ...(appointment?.requests ? { requests: appointment.requests } : {}),
        products: commandProducts,
        serviceUsage:
          appointment?.serviceUsage &&
          JSON.stringify(appointmentServiceIds(appointment)) === JSON.stringify(selectedServiceIds)
            ? appointment.serviceUsage
            : serviceProductUsage(selectedServiceIds, data),
        ...(appointment?.commissionAmount === undefined
          ? {}
          : { commissionAmount: appointment.commissionAmount }),
        discount,
        ...(discountReason.trim() ? { discountReason: discountReason.trim() } : {}),
        surcharge,
        payments: payments.filter((payment) => payment.amount > 0),
        professionalId: text("professionalId"),
        date: text("date"),
        time: text("time"),
        duration,
        price,
        status,
        notes: text("notes"),
        ...(appointment?.visitStage ? { visitStage: appointment.visitStage } : {}),
        ...(appointment?.visitStageAt ? { visitStageAt: appointment.visitStageAt } : {}),
      };
      if (status === "cancelado" && originalStatus !== "cancelado") {
        confirm({
          title: "Cancelar agendamento?",
          description:
            appointment?.status === "concluido"
              ? "A comanda será cancelada. Os produtos voltarão ao estoque e o financeiro registrará o estorno. O histórico será preservado."
              : "O atendimento ficará cancelado e será preservado no histórico.",
          action: "Salvar e cancelar agendamento",
          destructive: true,
          onConfirm: () => {
            const result = saveAppointment(next, forceOverlap);
            if (result?.kind === "conflict") {
              setPendingCommandIntent(forceOverlap ? (pendingCommandIntent ?? "save") : "save");
              setConflict(result);
            } else if (result?.kind === "error") setError(result.message);
            else closeEditor();
          },
        });
        return;
      }
      const result = saveAppointment(
        status === "concluido" && originalStatus !== "concluido"
          ? { ...next, status: originalStatus ?? "confirmado" }
          : next,
        forceOverlap,
      );
      if (result?.kind === "conflict") {
        setPendingCommandIntent(submitIntent ?? "save");
        setConflict(result);
        return;
      }
      if (result?.kind === "error") {
        setError(result.message);
        return;
      }
      setConflict(null);
      setPendingCommandIntent(null);
      if (submitIntent === "receipt") {
        const issuedAt = new Date().toISOString();
        update(
          (current) => ({
            ...current,
            appointments: current.appointments.map((item) =>
              item.id === id
                ? {
                    ...item,
                    receiptIssuedAt: issuedAt,
                    history: [
                      ...(item.history ?? []),
                      {
                        id: crypto.randomUUID(),
                        date: `${localDay()} ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`,
                        description: "Recibo impresso",
                      },
                    ],
                  }
                : item,
            ),
          }),
          "Recibo preparado para impressão.",
        );
        setPrinting(true);
        window.setTimeout(() => {
          window.print();
          setPrinting(false);
        }, 250);
        return;
      }
      if (submitIntent === "continue") {
        setSaving(true);
        const synced = await waitForSync();
        setSaving(false);
        if (!synced) setError("Não foi possível confirmar o salvamento. Tente novamente.");
        return;
      }
      closeEditor();
      if (status === "concluido" && originalStatus !== "concluido")
        setTimeout(() => changeStatus(id, "concluido"), 0);
      return;
    }
    if (!text("name") && ["client", "professional", "service"].includes(editor.kind)) {
      setError("Informe um nome válido.");
      return;
    }
    if (
      ["client", "professional"].includes(editor.kind) &&
      text("phone").replace(/\D/g, "").length < 10
    ) {
      setError("Informe um telefone com DDD e pelo menos 10 dígitos.");
      return;
    }
    let success = false;
    if (editor.kind === "client") {
      const next: Client = {
        id,
        name: text("name"),
        phone: text("phone"),
        email: text("email"),
        birthday: text("birthday"),
        notes: text("notes"),
        allergies: text("allergies"),
        preferences: text("preferences"),
        colorFormula: text("colorFormula"),
        ...(text("photoUrl") ? { photoUrl: text("photoUrl") } : {}),
        photoConsent: form.get("photoConsent") === "on",
        marketingConsent: form.get("marketingConsent") === "on",
      };
      success = update(
        (current) => ({
          ...current,
          clients: current.clients.some((c) => c.id === id)
            ? current.clients.map((c) => (c.id === id ? next : c))
            : [...current.clients, next],
        }),
        "Cliente salva com sucesso.",
      );
    } else if (editor.kind === "professional") {
      if (number("commission") < 0 || number("commission") > 100) {
        setError("A comissão deve estar entre 0% e 100%.");
        return;
      }
      for (const item of data.services) {
        const value = commissionOverrides[item.id] ?? "0";
        if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100) {
          setError(`A comissão de ${item.name} deve ficar entre 0% e 100%.`);
          return;
        }
      }
      if (
        text("workStart") &&
        text("workEnd") &&
        minutes(text("workEnd")) <= minutes(text("workStart"))
      ) {
        setError("O fim do expediente deve ser depois do início.");
        return;
      }
      const breakStart = text("breakStart");
      const breakEnd = text("breakEnd");
      if (Boolean(breakStart) !== Boolean(breakEnd)) {
        setError("Informe o início e o fim da pausa, ou deixe os dois campos vazios.");
        return;
      }
      if (
        breakStart &&
        breakEnd &&
        (minutes(breakEnd) <= minutes(breakStart) ||
          minutes(breakStart) < minutes(text("workStart")) ||
          minutes(breakEnd) > minutes(text("workEnd")))
      ) {
        setError("A pausa precisa ficar dentro do expediente e ter duração positiva.");
        return;
      }
      if (dateOverrides.some((item) => minutes(item.end) <= minutes(item.start))) {
        setError("Cada horário excepcional precisa terminar depois do início.");
        return;
      }
      const next: Professional = {
        id,
        name: text("name"),
        phone: text("phone"),
        specialty: text("specialty"),
        color,
        commission: number("commission"),
        serviceIds: offeredServices,
        commissionByService: Object.fromEntries(
          data.services.map((item) => [
            item.id,
            Number(commissionOverrides[item.id] ?? "0"),
          ] as const),
        ),
        active: professional?.active ?? true,
        priceByService: Object.fromEntries(Object.entries(priceOverrides).filter(([,v]) => v.trim() !== "" && Number.isFinite(Number(v)) && Number(v) >= 0)
          .map(([id,v]) => [id,Number(v)])),
        availability: {
          days: [0, 1, 2, 3, 4, 5, 6].filter((day) => form.get(`workday-${day}`) === "on"),
          start: text("workStart") || "09:00",
          end: text("workEnd") || "18:00",
          ...(breakStart ? { breakStart } : {}),
          ...(breakEnd ? { breakEnd } : {}),
          blockedDates,
          dateOverrides,
        },
      };
      success = update(
        (current) => ({
          ...current,
          professionals: current.professionals.some((p) => p.id === id)
            ? current.professionals.map((p) => (p.id === id ? next : p))
            : [...current.professionals, next],
        }),
        "Profissional salva com sucesso.",
      );
    } else if (editor.kind === "service") {
      const next: Service = {
        id,
        name: text("name"),
        category: text("category") as ServiceCategory,
        duration: number("duration"),
        price: number("price"),
        color,
        active: service?.active ?? true,
        ...(Number(text("returnDays")) > 0 ? { returnDays: Number(text("returnDays")) } : {}),
        productUsage: data.products.flatMap((product) => {
          const quantity = Number(text(`usage-${product.id}`));
          return quantity > 0 ? [{ productId: product.id, quantity, unitPrice: 0 }] : [];
        }),
      };
      success = update(
        (current) => ({
          ...current,
          services: current.services.some((s) => s.id === id)
            ? current.services.map((s) => (s.id === id ? next : s))
            : [...current.services, next],
        }),
        "Serviço salvo com sucesso.",
      );
    } else {
      const next: Transaction = {
        id,
        type,
        description: text("description"),
        category: text("category"),
        amount: number("amount"),
        date: text("date"),
        payment: text("payment"),
        ...(transaction?.appointmentId ? { appointmentId: transaction.appointmentId } : {}),
      };
      success = update(
        (current) => ({
          ...current,
          transactions: current.transactions.some((t) => t.id === id)
            ? current.transactions.map((t) => (t.id === id ? next : t))
            : [...current.transactions, next],
        }),
        "Lançamento salvo com sucesso.",
      );
    }
    if (success) {
      setSaving(true);
      const confirmed = await waitForSync();
      setSaving(false);
      if (confirmed) closeEditor();
      else setError("As alterações não foram confirmadas. Revise os dados e tente salvar novamente.");
    }
  };
  return (
    <>
      {editor.kind === "appointment" ? (
        <DialogHeader className="command-header">
          <div className="command-heading-row">
            <div>
              <span className="command-eyebrow">ATENDIMENTO</span>
              <DialogTitle className="font-display text-3xl font-medium">
                {appointment ? "Comanda" : "Nova comanda"}
                {appointment && clientName ? ` · ${clientName}` : ""}
              </DialogTitle>
              <DialogDescription>Itens, pagamento e informações da cliente.</DialogDescription>
            </div>
            {appointment && (
              <span className={`command-status status-${appointment.status}`}>
                {statusLabels[appointment.status]}
              </span>
            )}
          </div>
        </DialogHeader>
      ) : (
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-medium">
            {editor.id ? "Editar" : "Novo"} {titles[editor.kind]}
          </DialogTitle>
          <DialogDescription>Cada detalhe faz parte de um bom atendimento.</DialogDescription>
        </DialogHeader>
      )}
      {editor.kind === "appointment" && (
        <ClientProfileNotice
          client={selectedAppointmentClient}
          onEdit={() => {
            if (selectedAppointmentClient) openEditor({ kind: "client", id: selectedAppointmentClient.id });
          }}
        />
      )}
      <form
        onSubmit={submit}
        className={editor.kind === "appointment" ? "command-form" : "mt-3 space-y-5"}
      >
        {editor.kind === "appointment" && (
          <>
            <input type="hidden" name="clientId" value={selectedClientId} />
            <datalist id="charm-client-options">
              {data.clients.map((item) => (
                <option key={item.id} value={item.name} />
              ))}
            </datalist>
          </>
        )}
        {editor.kind === "appointment" && (
          <Tabs value={commandTab} onValueChange={setCommandTab} className="command-tabs-root">
            <TabsList className="command-tabs" aria-label="Seções da comanda">
              <TabsTrigger value="items">
                <Scissors /> Itens
              </TabsTrigger>
              {commandTab === "payment" && <TabsTrigger value="payment">
                <CreditCard /> Pagamento
              </TabsTrigger>}
              <TabsTrigger value="record">
                <NotebookText /> Prontuário
              </TabsTrigger>
              <TabsTrigger value="information">
                <Info /> Informações
              </TabsTrigger>
            </TabsList>
            <TabsContent value="items" forceMount className="command-tab-panel">
              <div className="form-grid">
                <Field label="Cliente *" full>
                  <Input
                    name="clientName"
                    autoComplete="off"
                    list="charm-client-options"
                    placeholder="Digite para buscar uma cliente cadastrada"
                    value={clientName}
                    onChange={(event) => {
                      const value = event.target.value;
                      const normalized = value
                        .trim()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .toLocaleLowerCase("pt-BR");
                      const match = data.clients.find(
                        (item) =>
                          item.name
                            .normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .toLocaleLowerCase("pt-BR") === normalized,
                      );
                      setClientName(value);
                      setSelectedClientId(match?.id ?? "");
                      if (match) {
                        setInlineClientFormOpen(false);
                        setInlineClientError("");
                      } else if (inlineClientFormOpen) {
                        setInlineClientName(value);
                      }
                    }}
                  />
                </Field>
                {!selectedClientId && clientName.trim() && (
                  <div className="field full">
                    {!inlineClientFormOpen ? (
                      <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-medium">Cliente ainda não cadastrada</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Cadastre aqui e continue com este agendamento.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setInlineClientName(clientName.trim());
                            setInlineClientFormOpen(true);
                            setInlineClientError("");
                          }}
                        >
                          <Plus /> Cadastrar cliente
                        </Button>
                      </div>
                    ) : (
                      <section className="space-y-3 rounded-lg border border-primary/20 bg-primary/[0.04] p-4">
                        <div>
                          <h3 className="text-sm font-semibold">Novo cadastro</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Nome e telefone são necessários para continuar. E-mail e aniversário são opcionais.
                          </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                            Nome completo *
                            <Input
                              autoFocus
                              value={inlineClientName}
                              onChange={(event) => setInlineClientName(event.target.value)}
                              placeholder="Nome e sobrenome"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-medium">
                            Telefone *
                            <Input
                              type="tel"
                              inputMode="tel"
                              value={inlineClientPhone}
                              onChange={(event) => setInlineClientPhone(event.target.value)}
                              placeholder="(11) 99999-9999"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-medium">
                            E-mail <span className="font-normal text-muted-foreground">opcional</span>
                            <Input
                              type="email"
                              value={inlineClientEmail}
                              onChange={(event) => setInlineClientEmail(event.target.value)}
                              placeholder="cliente@email.com"
                            />
                          </label>
                          <label className="grid gap-1 text-xs font-medium">
                            Aniversário <span className="font-normal text-muted-foreground">opcional</span>
                            <Input
                              type="date"
                              value={inlineClientBirthday}
                              onChange={(event) => setInlineClientBirthday(event.target.value)}
                            />
                          </label>
                        </div>
                        {inlineClientError && (
                          <p className="text-xs text-destructive" role="alert">
                            {inlineClientError}
                          </p>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setInlineClientFormOpen(false);
                              setInlineClientError("");
                            }}
                          >
                            Cancelar
                          </Button>
                          <Button type="button" onClick={registerInlineClient}>
                            <Plus /> Cadastrar e continuar
                          </Button>
                        </div>
                      </section>
                    )}
                  </div>
                )}
                <div className="field full">
                  <span>Serviços da comanda *</span>
                  <div className="service-calculator">
                    <div className="service-calculator-list">
                      {selectedServiceIds.map((serviceId, index) => {
                        const selected = data.services.find((item) => item.id === serviceId);
                        return (
                          <div className="service-calculator-row" key={`${index}-${serviceId}`}>
                            <select
                              name={index === 0 ? "serviceId" : undefined}
                              className="form-select"
                              aria-label={`Serviço ${index + 1}`}
                              value={serviceId}
                              onChange={(event) => {
                                const nextId = event.target.value;
                                const previous = data.services.find(
                                  (item) => item.id === serviceId,
                                );
                                const next = data.services.find((item) => item.id === nextId);
                                setSelectedServiceIds((current) =>
                                  current.map((item, currentIndex) =>
                                    currentIndex === index ? nextId : item,
                                  ),
                                );
                                if (next) {
                                  const previousLinePrice =
                                    servicePrices[index] ?? previous?.price ?? 0;
                                  setServicePrices((current) =>
                                    current.map((value, currentIndex) =>
                                      currentIndex === index ? servicePrice(data, selectedProfessionalId, next.id) : value,
                                    ),
                                  );
                                  setPrice((current) =>
                                    Number((current - previousLinePrice + servicePrice(data, selectedProfessionalId, next.id)).toFixed(2)),
                                  );
                                  setDuration((current) =>
                                    Math.max(
                                      1,
                                      current - (previous?.duration ?? 0) + next.duration,
                                    ),
                                  );
                                }
                              }}
                            >
                              {data.services
                                .filter(
                                  (item) => item.active || selectedServiceIds.includes(item.id),
                                )
                                .map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name}
                                    {!item.active ? " (inativo)" : ""}
                                  </option>
                                ))}
                            </select>
                            <label className="service-calculator-price-field">
                              <span>Preço</span>
                              <Input
                                aria-label={`Preço de ${selected?.name ?? `serviço ${index + 1}`}`}
                                type="number"
                                min="0"
                                step="0.01"
                                value={servicePrices[index] ?? selected?.price ?? 0}
                                onChange={(event) => {
                                  const nextPrice = Math.max(0, Number(event.target.value));
                                  const previousPrice = servicePrices[index] ?? 0;
                                  setServicePrices((current) =>
                                    current.map((value, currentIndex) =>
                                      currentIndex === index ? nextPrice : value,
                                    ),
                                  );
                                  setPrice((current) =>
                                    Number((current - previousPrice + nextPrice).toFixed(2)),
                                  );
                                }}
                              />
                            </label>
                            {selectedServiceIds.length > 1 && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Remover ${selected?.name ?? "serviço"}`}
                                onClick={() => {
                                  const removedPrice = servicePrices[index] ?? selected?.price ?? 0;
                                  setSelectedServiceIds((current) =>
                                    current.filter((_, currentIndex) => currentIndex !== index),
                                  );
                                  setServicePrices((current) =>
                                    current.filter((_, currentIndex) => currentIndex !== index),
                                  );
                                  setPrice((current) =>
                                    Math.max(0, Number((current - removedPrice).toFixed(2))),
                                  );
                                  setDuration((current) =>
                                    Math.max(1, current - (selected?.duration ?? 0)),
                                  );
                                }}
                              >
                                <X />
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="service-calculator-add"
                      onClick={() => {
                        const next = data.services.find((item) => item.active);
                        if (!next) return;
                        setSelectedServiceIds((current) => [...current, next.id]);
                        setServicePrices((current) => [...current, servicePrice(data, selectedProfessionalId, next.id)]);
                        setPrice((current) => Number((current + servicePrice(data, selectedProfessionalId, next.id)).toFixed(2)));
                        setDuration((current) => current + next.duration);
                      }}
                    >
                      <Plus /> Adicionar serviço
                    </Button>
                    <div className="service-calculator-summary">
                      <span>Duração total</span>
                      <strong>{duration} min</strong>
                      <span>Soma dos serviços</span>
                      <strong>
                        {money(servicePrices.reduce((total, value) => total + value, 0))}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="field full">
                  <span>Produtos para venda</span>
                  <div className="service-calculator">
                    {commandProducts.map((line, index) => {
                      const product = data.products.find((item) => item.id === line.productId);
                      return (
                        <div className="command-product-row" key={`${line.productId}-${index}`}>
                          <strong>{product?.name ?? "Produto removido"}</strong>
                          <label>
                            Qtd.
                            <Input
                              aria-label={`Quantidade de ${product?.name ?? "produto"}`}
                              type="number"
                              min="1"
                              step="1"
                              value={line.quantity}
                              onChange={(event) => {
                                const quantity = Math.max(1, Number(event.target.value));
                                setCommandProducts((current) =>
                                  current.map((item, i) =>
                                    i === index ? { ...item, quantity } : item,
                                  ),
                                );
                                setPrice((current) =>
                                  Number(
                                    (current + (quantity - line.quantity) * line.unitPrice).toFixed(
                                      2,
                                    ),
                                  ),
                                );
                              }}
                            />
                          </label>
                          <label>
                            Unitário
                            <Input
                              aria-label={`Preço de ${product?.name ?? "produto"}`}
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.unitPrice}
                              onChange={(event) => {
                                const unitPrice = Math.max(0, Number(event.target.value));
                                setCommandProducts((current) =>
                                  current.map((item, i) =>
                                    i === index ? { ...item, unitPrice } : item,
                                  ),
                                );
                                setPrice((current) =>
                                  Number(
                                    (
                                      current +
                                      (unitPrice - line.unitPrice) * line.quantity
                                    ).toFixed(2),
                                  ),
                                );
                              }}
                            />
                          </label>
                          <span>{money(line.quantity * line.unitPrice)}</span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remover ${product?.name ?? "produto"}`}
                            onClick={() => {
                              setCommandProducts((current) =>
                                current.filter((_, i) => i !== index),
                              );
                              setPrice((current) =>
                                Math.max(
                                  0,
                                  Number((current - line.quantity * line.unitPrice).toFixed(2)),
                                ),
                              );
                            }}
                          >
                            <X />
                          </Button>
                        </div>
                      );
                    })}
                    <label className="command-add-product">
                      <Package />
                      <span>Adicionar produto</span>
                      <select
                        className="form-select"
                        value=""
                        onChange={(event) => {
                          const product = data.products.find(
                            (item) => item.id === event.target.value,
                          );
                          if (!product) return;
                          const item = {
                            productId: product.id,
                            quantity: 1,
                            unitPrice: product.price,
                          };
                          setCommandProducts((current) => [...current, item]);
                          setPrice((current) => Number((current + item.unitPrice).toFixed(2)));
                        }}
                      >
                        <option value="">Selecionar produto</option>
                        {data.products
                          .filter((product) => product.quantity > 0)
                          .map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} · {money(product.price)} · {product.quantity} em
                              estoque
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div className="command-adjustments full">
                  <Field label="Desconto (R$)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discount}
                      onChange={(event) => {
                        const requested = Math.max(0, Number(event.target.value));
                        const next = Math.min(requested, Math.max(0, price + discount - surcharge));
                        setDiscount(next);
                        setPrice((current) =>
                          Math.max(0, Number((current - (next - discount)).toFixed(2))),
                        );
                      }}
                    />
                  </Field>
                  {discount > 0 && <Field label="Motivo do desconto" full>
                    <input className="form-select" value={discountReason} onChange={(e) => setDiscountReason(e.target.value)}
                      placeholder="Informe a justificativa" />
                  </Field>}
                  {appointment && discount > 0 && <CommandRequests appointment={appointment} kind="desconto" discount={discount} />}
                  {selectedProfessionalId && <CommissionSplitEditor primary={selectedProfessionalId} value={commissionSplit} onChange={setCommissionSplit} />}
                  <Field label="Acréscimo (R$)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={surcharge}
                      onChange={(event) => {
                        const next = Math.max(0, Number(event.target.value));
                        setSurcharge(next);
                        setPrice((current) =>
                          Math.max(0, Number((current + (next - surcharge)).toFixed(2))),
                        );
                      }}
                    />
                  </Field>
                  <div>
                    <span>Total para cobrança</span>
                    <strong>{money(price)}</strong>
                  </div>
                </div>
                <div className="command-items-summary full">
                  <strong>Resumo dos itens</strong>
                  {selectedServiceIds.map((serviceId, index) => {
                    const item = data.services.find((service) => service.id === serviceId);
                    return (
                      <div key={`${serviceId}-${index}`}>
                        <span>
                          {item?.name ?? "Serviço"} ·{" "}
                          {data.professionals.find((person) => person.id === selectedProfessionalId)
                            ?.name ?? "Selecione profissional"}
                        </span>
                        <span>{money(item?.price ?? 0)} padrão</span>
                        <b>{money(servicePrices[index] ?? 0)}</b>
                      </div>
                    );
                  })}
                  {commandProducts.map((line, index) => (
                    <div key={`${line.productId}-summary-${index}`}>
                      <span>
                        {data.products.find((item) => item.id === line.productId)?.name ??
                          "Produto"}{" "}
                        × {line.quantity}
                      </span>
                      <span>
                        {money(
                          data.products.find((item) => item.id === line.productId)?.price ?? 0,
                        )}{" "}
                        padrão
                      </span>
                      <b>{money(line.unitPrice * line.quantity)}</b>
                    </div>
                  ))}
                  {!!discount && (
                    <div>
                      <span>Desconto</span>
                      <span></span>
                      <b>− {money(discount)}</b>
                    </div>
                  )}
                  {!!surcharge && (
                    <div>
                      <span>Acréscimo</span>
                      <span></span>
                      <b>+ {money(surcharge)}</b>
                    </div>
                  )}
                </div>
                <Field label="Profissional *">
                  <select
                    name="professionalId"
                    value={selectedProfessionalId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      if (!appointment) {
                        const nextPrices = selectedServiceIds.map((id,i) =>
                          servicePrices[i] === servicePrice(data,selectedProfessionalId,id) ? servicePrice(data,nextId,id) : servicePrices[i] ?? 0);
                        setPrice((p) => Number((p + nextPrices.reduce((s,v) => s+v,0) - servicePrices.reduce((s,v) => s+v,0)).toFixed(2)));
                        setServicePrices(nextPrices);
                      }
                      setCommissionSplit([]); setSelectedProfessionalId(nextId);
                    }}
                    className="form-select"
                  >
                    <option value="">Selecione</option>
                    {data.professionals
                      .filter((p) => p.active || p.id === appointment?.professionalId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {!p.active ? " (inativa)" : ""}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Data *">
                  <DateInput
                    name="date"
                    data-focus-field="date"
                    defaultValue={appointment?.date ?? editor.date ?? today}
                  />
                </Field>
                <Field label="Horário *">
                  <Input
                    name="time"
                    type="time"
                    defaultValue={appointment?.time ?? editor.time ?? "09:00"}
                  />
                </Field>
                <Field label="Duração total (min) *">
                  <Input
                    name="duration"
                    type="number"
                    min="1"
                    max="1440"
                    value={duration}
                    onChange={(event) => setDuration(Number(event.target.value))}
                  />
                </Field>
              </div>
            </TabsContent>
            <TabsContent value="payment" forceMount className="command-tab-panel">
              <div className="command-payment-summary">
                <div className="command-total-card total">
                  <span>Total da comanda</span>
                  <strong>{money(price)}</strong>
                </div>
                <div className="command-total-card paid">
                  <span>Total recebido</span>
                  <strong>{money(totalPaid)}</strong>
                </div>
                <div className="command-total-card due">
                  <span>
                    {appointment?.status === "concluido" ? "Saldo pendente" : "Total a cobrar"}
                  </span>
                  <strong>{money(balanceDue)}</strong>
                </div>
                <div className="command-total-card change">
                  <span>Troco</span>
                  <strong>{money(changeDue)}</strong>
                </div>
              </div>
              <div className="command-payment-fields">
                <Field label="Total da comanda (R$) *">
                  <Input
                    name="price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={(event) => setPrice(Number(event.target.value))}
                  />
                </Field>
                <p className="field-help">
                  Ajuste o total se o valor cobrado for diferente da tabela. Pagamento parcial pode
                  ser concluído e ficará como saldo pendente.
                </p>
              </div>
              <div className="command-payment-list">
                <div className="command-payment-columns">
                  <span>Forma de pagamento</span>
                  <span>Valor (R$)</span>
                  <span />
                </div>
                {payments.map((payment, index) => (
                  <div className="command-payment-row" key={index}>
                    <select
                      className="form-select"
                      aria-label={`Forma de pagamento ${index + 1}`}
                      value={payment.method}
                      onChange={(event) =>
                        setPayments((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, method: event.target.value } : item,
                          ),
                        )
                      }
                    >
                      {paymentMethods.map((method) => (
                        <option key={method}>{method}</option>
                      ))}
                    </select>
                    <Input
                      aria-label={`Valor recebido ${index + 1}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={payment.amount}
                      onChange={(event) =>
                        setPayments((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, amount: Math.max(0, Number(event.target.value)) }
                              : item,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover pagamento ${index + 1}`}
                      onClick={() =>
                        setPayments((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      <X />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="command-add-payment"
                  onClick={() =>
                    setPayments((current) => [...current, { method: "Pix", amount: 0 }])
                  }
                >
                  <Plus /> Adicionar forma de pagamento
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="record" forceMount className="command-tab-panel">
              <div className="command-record-layout">
                <div className="command-client-note">
                  <span className="command-eyebrow">PREFERÊNCIAS DA CLIENTE</span>
                  <strong>
                    {data.clients.find((item) => item.id === selectedClientId)?.name ||
                      clientName ||
                      "Cliente"}
                  </strong>
                  <p>
                    {data.clients.find((item) => item.id === selectedClientId)?.notes ||
                      "Nenhuma observação cadastrada para esta cliente."}
                  </p>
                </div>
                <Field label="Anotações deste atendimento" full>
                  <textarea
                    className="rounded-md border p-3"
                    name="notes"
                    rows={5}
                    defaultValue={appointment?.notes ?? ""}
                    placeholder="Registre detalhes importantes deste atendimento"
                  />
                </Field>
              </div>
            </TabsContent>
            <TabsContent value="information" forceMount className="command-tab-panel">
              <div className="form-grid">
                <Field label="Situação da comanda" full>
                  <input type="hidden" name="status" value={appointment?.status ?? "confirmado"} />
                  <p className="text-sm">{appointment ? statusLabels[appointment.status] : "Confirmado"}</p>
                </Field>
                <div className="command-information-card full">
                  <span className="command-eyebrow">CADASTRO DA CLIENTE</span>
                  <strong>
                    {data.clients.find((item) => item.id === selectedClientId)?.name ||
                      clientName ||
                      "Cliente não selecionada"}
                  </strong>
                  <span>
                    {data.clients.find((item) => item.id === selectedClientId)?.phone ||
                      "Telefone não informado"}
                  </span>
                  <span>
                    {data.clients.find((item) => item.id === selectedClientId)?.email ||
                      "E-mail não informado"}
                  </span>
                </div>
                <div className="command-history full">
                  <strong>Histórico da comanda</strong>
                  {appointment?.history?.length ? (
                    [...appointment.history].reverse().map((entry) => (
                      <div key={entry.id}>
                        <time>{entry.date}</time>
                        <span>{entry.description}</span>
                      </div>
                    ))
                  ) : (
                    <p>As alterações e os pagamentos serão registrados aqui ao salvar.</p>
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        )}
        <div className="form-grid">
          {" "}
          {editor.kind === "client" && (
            <>
              <Field label="Nome completo *" full>
                <Input
                  name="name"
                  required
                  defaultValue={client?.name ?? ""}
                  placeholder="Nome da cliente"
                />
              </Field>
              <Field label="Telefone *">
                <Input
                  name="phone"
                  required
                  type="tel"
                  defaultValue={client?.phone ?? ""}
                  placeholder="(11) 90000-0000"
                />
              </Field>
              <Field label="E-mail">
                <Input
                  name="email"
                  type="email"
                  defaultValue={client?.email ?? ""}
                  placeholder="cliente@example.com"
                />
              </Field>
              <Field label="Aniversário">
                <DateInput
                  name="birthday"

                  defaultValue={client?.birthday ?? ""}
                  max={today}
                />
              </Field>
              <Field label="Observações" full>
                <textarea
                  className="rounded-md border p-3"
                  name="notes"
                  rows={3}
                  defaultValue={client?.notes ?? ""}
                />
              </Field>
              <Field label="Alergias ou sensibilidades relatadas" full>
                <textarea
                  className="rounded-md border p-3"
                  name="allergies"
                  rows={2}
                  defaultValue={client?.allergies ?? ""}
                />
              </Field>
              <Field label="Preferências de atendimento" full>
                <textarea
                  className="rounded-md border p-3"
                  name="preferences"
                  rows={2}
                  defaultValue={client?.preferences ?? ""}
                />
              </Field>
              <Field label="Fórmula / histórico técnico" full>
                <textarea
                  className="rounded-md border p-3"
                  name="colorFormula"
                  rows={3}
                  defaultValue={client?.colorFormula ?? ""}
                  placeholder="Produtos, tonalidade e proporção usadas"
                />
              </Field>
              <Field label="Link da foto de referência (opcional)" full>
                <Input name="photoUrl" type="url" defaultValue={client?.photoUrl ?? ""} placeholder="https://..." />
              </Field>
              <label className="full"><input type="checkbox" name="photoConsent" defaultChecked={client?.photoConsent ?? false} /> Cliente autorizou o uso da foto de referência</label>
              <label className="full"><input type="checkbox" name="marketingConsent" defaultChecked={client?.marketingConsent ?? false} /> Cliente autorizou mensagens de novidades e campanhas</label>
            </>
          )}
          {editor.kind === "professional" && (
            <>
              <Field label="Nome completo *" full>
                <Input name="name" required defaultValue={professional?.name ?? ""} />
              </Field>
              <Field label="Especialidade *">
                <Input name="specialty" required defaultValue={professional?.specialty ?? ""} />
              </Field>
              <Field label="Telefone *">
                <Input name="phone" type="tel" required defaultValue={professional?.phone ?? ""} />
              </Field>
              <Field label="Comissão (%) *">
                <Input
                  name="commission"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  required
                  defaultValue={professional?.commission ?? 30}
                  onChange={(event) => setDefaultCommission(Number(event.target.value) || 0)}
                />
              </Field>
              <Field label="Serviços que realiza" full>
                <div className="space-y-3 rounded-xl border border-border p-4">
                  <p className="text-sm text-muted-foreground">Selecione os serviços que esta profissional pode realizar. A seleção define o catálogo dela e os serviços disponíveis para novos agendamentos.</p>
                  <Input placeholder="Buscar serviço..." aria-label="Buscar serviços da profissional" value={offeredSearch} onChange={(e) => setOfferedSearch(e.target.value)} />
                  <p className="text-sm font-medium">{offeredServices.length} serviços selecionados</p>
                  <div className="max-h-72 space-y-3 overflow-y-auto">
                    {categories.map((category) => {
                      const items = data.services.filter((s) => s.active && s.category === category && normalizeCommissionSearch(s.name).includes(normalizeCommissionSearch(offeredSearch.trim())));
                      if (!items.length) return null;
                      const all = items.every((s) => offeredServices.includes(s.id));
                      return <details key={category} className="rounded-lg border border-border p-3">
                        <summary className="cursor-pointer text-sm font-semibold">{commissionCategoryLabels[category]} · {items.filter((s) => offeredServices.includes(s.id)).length}/{items.length}</summary>
                        <button type="button" className="my-2 text-xs text-primary underline" onClick={() => setOfferedServices((prev) => all ? prev.filter((id) => !items.some((s) => s.id === id)) : [...new Set([...prev, ...items.map((s) => s.id)])])}>{all ? "Desmarcar categoria" : "Selecionar categoria"}</button>
                        {items.map((s) => <label key={s.id} className="flex items-center gap-2 py-1.5 text-sm"><input type="checkbox" checked={offeredServices.includes(s.id)} onChange={(e) => setOfferedServices((prev) => e.target.checked ? [...new Set([...prev, s.id])] : prev.filter((id) => id !== s.id))} />{s.name}</label>)}
                      </details>;
                    })}
                  </div>
                </div>
              </Field>
              <Field label="Comissão por serviço" full>
                <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Comissão padrão: <strong className="text-foreground">{defaultCommission}%</strong>.
                    Deixe um serviço em 0% para usar essa taxa; informe um percentual maior que zero para personalizar somente aquele serviço.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
                    <label className="relative block">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={commissionSearch}
                        onChange={(event) => setCommissionSearch(event.target.value)}
                        placeholder="Pesquisar serviço..."
                        aria-label="Pesquisar serviço para configurar comissão"
                        className="pl-9"
                      />
                    </label>
                    <select
                      className="form-select"
                      aria-label="Filtrar serviços por categoria"
                      value={commissionCategory}
                      onChange={(event) =>
                        setCommissionCategory(event.target.value as ServiceCategory | "all")
                      }
                    >
                      <option value="all">Todas as categorias</option>
                      {categories.map((category) => (
                        <option value={category} key={category}>
                          {commissionCategoryLabels[category]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {commissionServices.length} {commissionServices.length === 1 ? "serviço encontrado" : "serviços encontrados"}.
                    Taxas personalizadas aparecem separadas da comissão padrão.
                  </p>
                  <div className="max-h-[360px] space-y-4 overflow-y-auto pr-1">
                    {visibleCommissionCategories.map((category) => {
                      const items = commissionServices.filter((item) => item.category === category);
                      if (!items.length) return null;
                      return (
                        <section key={category} className="space-y-1">
                          <h3 className="sticky top-0 z-10 flex items-center justify-between border-b border-primary/25 bg-background/95 px-1 py-2 text-xs font-semibold">
                            <span>{commissionCategoryLabels[category]}</span>
                            <span className="text-muted-foreground">{items.length}</span>
                          </h3>
                          <div>
                            {items.map((item) => {
                              const override = Number(commissionOverrides[item.id] ?? 0);
                              const inherited = override <= 0;
                              const effectiveRate = inherited ? defaultCommission : override;
                              const estimate = (item.price * effectiveRate) / 100;
                              return (
                                <div
                                  key={item.id}
                                  className="grid grid-cols-[minmax(0,1fr)_100px] items-center gap-3 border-b border-border/70 px-2 py-3 transition-colors hover:bg-muted/25 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_130px]"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium" title={item.name}>{item.name}</p>
                                    <p className={`mt-0.5 text-[11px] ${inherited ? "text-muted-foreground" : "font-medium text-primary"}`}>
                                      {money(item.price)} · {inherited ? `usa padrão ${effectiveRate}%` : `taxa específica ${effectiveRate}%`} · comissão estimada {money(estimate)}
                                    </p>
                                  </div>
                                  <label className="flex items-center justify-end gap-1.5 text-xs">
                                    <span className="sr-only">Comissão de {item.name}</span>
                                    <Input
                                      name={`commission-service-${item.id}`}
                                      type="number"
                                      min="0"
                                      max="100"
                                      step="0.1"
                                      value={commissionOverrides[item.id] ?? "0"}
                                      onChange={(event) =>
                                        setCommissionOverrides((current) => ({
                                          ...current,
                                          [item.id]: event.target.value,
                                        }))
                                      }
                                      aria-label={`Percentual de comissão para ${item.name}; zero usa a comissão padrão`}
                                      className="h-10 w-20 text-right"
                                    />
                                    %
                                  </label>
                                  <label className="col-span-2 flex items-center gap-2 text-xs">Preço específico (R$)
                                    <Input type="number" min="0" step=".01" placeholder={String(item.price)}
                                      value={priceOverrides[item.id] ?? ""} onChange={(e) => setPriceOverrides((p) => ({ ...p, [item.id]: e.target.value }))} />
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      );
                    })}
                    {!commissionServices.length && (
                      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                        Nenhum serviço encontrado. Tente outro nome ou categoria.
                      </p>
                    )}
                  </div>
                </div>
              </Field>
              <Field label="Dias disponíveis e jornada de referência" full>
                <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                  Início, fim e pausa são apenas referências e não limitam os horários marcados. A agenda respeita os dias selecionados e as folgas cadastradas.
                </p>
                <div className="flex flex-wrap gap-3">
                  {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day, index) => (
                    <label key={day} className="flex min-h-11 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name={`workday-${index}`}
                        defaultChecked={
                          professional?.availability
                            ? professional.availability.days.includes(index)
                            : index > 0 && index < 6
                        }
                      />{" "}
                      {day}
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Início">
                    <Input
                      name="workStart"
                      type="time"
                      defaultValue={professional?.availability?.start ?? "09:00"}
                    />
                  </Field>
                  <Field label="Fim">
                    <Input
                      name="workEnd"
                      type="time"
                      defaultValue={professional?.availability?.end ?? "18:00"}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Início da pausa">
                    <Input
                      name="breakStart"
                      type="time"
                      defaultValue={professional?.availability?.breakStart ?? ""}
                    />
                  </Field>
                  <Field label="Fim da pausa">
                    <Input
                      name="breakEnd"
                      type="time"
                      defaultValue={professional?.availability?.breakEnd ?? ""}
                    />
                  </Field>
                </div>
                <Field label="Horários excepcionais" full>
                  <p className="text-xs text-muted-foreground">
                    Use para abrir a agenda em um dia normalmente livre ou alterar o expediente em
                    uma data específica.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_120px_120px_auto]">
                    <Input
                      type="date"
                      aria-label="Data do horário excepcional"
                      value={newDateOverride.date}
                      onChange={(event) =>
                        setNewDateOverride((current) => ({ ...current, date: event.target.value }))
                      }
                    />
                    <Input
                      type="time"
                      aria-label="Início do horário excepcional"
                      value={newDateOverride.start}
                      onChange={(event) =>
                        setNewDateOverride((current) => ({ ...current, start: event.target.value }))
                      }
                    />
                    <Input
                      type="time"
                      aria-label="Fim do horário excepcional"
                      value={newDateOverride.end}
                      onChange={(event) =>
                        setNewDateOverride((current) => ({ ...current, end: event.target.value }))
                      }
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        !newDateOverride.date ||
                        minutes(newDateOverride.end) <= minutes(newDateOverride.start) ||
                        dateOverrides.some((item) => item.date === newDateOverride.date)
                      }
                      onClick={() => {
                        if (!newDateOverride.date) return;
                        setDateOverrides((current) =>
                          [...current, newDateOverride].sort((a, b) =>
                            a.date.localeCompare(b.date),
                          ),
                        );
                        setBlockedDates((current) =>
                          current.filter((item) => item !== newDateOverride.date),
                        );
                        setNewDateOverride({ date: "", start: "09:00", end: "18:00" });
                      }}
                    >
                      <Plus /> Adicionar
                    </Button>
                  </div>
                  {dateOverrides.length > 0 && (
                    <ul
                      className="blocked-date-list"
                      aria-label="Horários excepcionais cadastrados"
                    >
                      {dateOverrides.map((item) => (
                        <li key={item.date}>
                          <span>
                            {item.date} · {item.start}–{item.end}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remover horário excepcional de ${item.date}`}
                            onClick={() =>
                              setDateOverrides((current) =>
                                current.filter((entry) => entry.date !== item.date),
                              )
                            }
                          >
                            <X />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Field>
                <Field label="Folgas e dias bloqueados">
                  <input type="hidden" name="blockedDates" value={blockedDates.join(",")} />
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="date"
                      aria-label="Início do período de folga"
                      value={newBlockedRange.start}
                      onChange={(event) =>
                        setNewBlockedRange((range) => ({ ...range, start: event.target.value }))
                      }
                      className="min-w-[140px] flex-1"
                    />
                    <Input
                      type="date"
                      aria-label="Fim do período de folga"
                      value={newBlockedRange.end}
                      min={newBlockedRange.start || undefined}
                      onChange={(event) =>
                        setNewBlockedRange((range) => ({ ...range, end: event.target.value }))
                      }
                      className="min-w-[140px] flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        !newBlockedRange.start ||
                        !newBlockedRange.end ||
                        newBlockedRange.start > newBlockedRange.end
                      }
                      onClick={() => {
                        if (
                          !newBlockedRange.start ||
                          !newBlockedRange.end ||
                          newBlockedRange.start > newBlockedRange.end
                        )
                          return;
                        const dates: string[] = [];
                        const cursor = new Date(`${newBlockedRange.start}T12:00:00`);
                        const last = new Date(`${newBlockedRange.end}T12:00:00`);
                        while (cursor <= last) {
                          dates.push(
                            `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`,
                          );
                          cursor.setDate(cursor.getDate() + 1);
                        }
                        setBlockedDates((current) => [...new Set([...current, ...dates])].sort());
                        setNewBlockedRange({ start: "", end: "" });
                      }}
                    >
                      <Plus /> Bloquear período
                    </Button>
                  </div>
                  {blockedDates.length ? (
                    <ul className="blocked-date-list" aria-label="Dias bloqueados">
                      {blockedDates.map((date) => (
                        <li key={date}>
                          <span>
                            {dateLabel(date, { day: "2-digit", month: "short", year: "numeric" })}
                          </span>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remover folga de ${dateLabel(date)}`}
                            onClick={() =>
                              setBlockedDates((current) => current.filter((item) => item !== date))
                            }
                          >
                            <X />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Nenhuma folga cadastrada. Os dias da semana selecionados seguem disponíveis.
                    </p>
                  )}
                </Field>
              </Field>
            </>
          )}
          {editor.kind === "service" && (
            <>
              <Field label="Intervalo sugerido para retorno (dias)">
                <Input name="returnDays" type="number" min="1" max="365" step="1" defaultValue={service?.returnDays ?? ""} placeholder="Opcional" />
              </Field>
              <Field label="Nome do serviço *" full>
                <Input name="name" required defaultValue={service?.name ?? ""} />
              </Field>
              <Field label="Categoria *">
                <select
                  className="form-select capitalize"
                  name="category"
                  defaultValue={service?.category ?? "cabelo"}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c[0]?.toUpperCase()}
                      {c.slice(1)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Duração (min) *">
                <Input
                  name="duration"
                  type="number"
                  min="1"
                  max="1440"
                  required
                  defaultValue={service?.duration ?? 60}
                />
              </Field>
              <Field label="Preço (R$) *">
                <Input
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  defaultValue={service?.price ?? 0}
                />
              </Field>
              <Field label="Consumo previsto por serviço" full>
                <p className="text-xs text-muted-foreground">
                  A quantidade configurada será baixada do estoque ao concluir a comanda.
                </p>
                {data.products.length ? (
                  data.products.map((product) => (
                    <label
                      key={product.id}
                      className="flex min-h-12 items-center justify-between gap-3 border-b py-2 text-sm"
                    >
                      <span>
                        {product.name}{" "}
                        <span className="text-muted-foreground">
                          ({product.quantity} em estoque)
                        </span>
                      </span>
                      <Input
                        name={`usage-${product.id}`}
                        type="number"
                        min="0"
                        step="0.01"
                        className="h-11 w-28 text-right"
                        defaultValue={
                          service?.productUsage?.find((item) => item.productId === product.id)
                            ?.quantity ?? ""
                        }
                        placeholder="0"
                      />
                    </label>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Cadastre produtos no estoque para configurar o consumo.
                  </p>
                )}
              </Field>
            </>
          )}
          {(editor.kind === "professional" || editor.kind === "service") && (
            <div className="field full">
              <span>Cor identificadora</span>
              <div className="flex items-center gap-4 pt-1">
                {(Object.keys(colorLabels) as Color[]).map((c) => (
                  <Button
                    key={c}
                    type="button"
                    variant="ghost"
                    aria-label={colorLabels[c]}
                    title={colorLabels[c]}
                    aria-pressed={c === color}
                    onClick={() => setColor(c)}
                    className={`color-swatch color-${c} ${c === color ? "selected" : ""}`}
                  />
                ))}
              </div>
            </div>
          )}
          {editor.kind === "transaction" && (
            <>
              <Field label="Tipo de lançamento" full>
                <div className="segmented self-start">
                  {(["entrada", "despesa"] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className={type === t ? "selected" : ""}
                      onClick={() => {
                        setType(t);
                        setCategory(t === "entrada" ? "Serviços" : "Produtos");
                      }}
                    >
                      {type === t && <Check />}
                      {t === "entrada" ? "Entrada" : "Despesa"}
                    </Button>
                  ))}
                </div>
              </Field>
              <Field label="Descrição *" full>
                <Input name="description" required defaultValue={transaction?.description ?? ""} />
              </Field>
              <Field label="Categoria *">
                <Input
                  name="category"
                  required
                  list="expense-categories"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <datalist id="expense-categories">
                  {(type === "entrada"
                    ? ["Serviços", "Venda de produtos", "Outros"]
                    : ["Produtos", "Aluguel", "Contas", "Folha de pagamento", "Marketing", "Outros"]
                  ).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="Valor (R$) *">
                <Input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  defaultValue={transaction?.amount ?? ""}
                />
              </Field>
              <Field label="Data *">
                <DateInput name="date" required defaultValue={transaction?.date ?? today} />
              </Field>
              <Field label="Forma de pagamento">
                <select
                  className="form-select"
                  name="payment"
                  defaultValue={transaction?.payment ?? "Pix"}
                >
                  {[
                    "Pix",
                    "Dinheiro",
                    "Cartão de crédito",
                    "Cartão de débito",
                    "Transferência",
                    "Não informado",
                  ].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {conflict && (
          <div className="form-conflict" role="alert">
            <div>
              <strong>Este horário já tem cliente marcada.</strong>
              <p>
                {conflict.clientName} está agendada às {conflict.appointment.time} com{" "}
                {data.professionals.find((item) => item.id === conflict.appointment.professionalId)
                  ?.name ?? "esta profissional"}
                .
              </p>
              <p>Se continuar, os dois atendimentos ficarão no mesmo horário.</p>
            </div>
            <Button type="submit" name="command-intent" value="force-overlap" variant="outline">
              Forçar encaixe
            </Button>
          </div>
        )}
        <DialogFooter
          className={editor.kind === "appointment" ? "command-footer" : "gap-2 border-t pt-5"}
        >
          <Button type="button" variant="outline" onClick={closeEditor}>
            {editor.kind === "appointment" ? "Fechar" : "Cancelar"}
          </Button>
          {editor.kind === "appointment" ? (
            <>
              <Button type="submit" disabled={saving} name="command-intent" value="continue" variant="outline">
                <Save /> {saving ? "Salvando…" : "Salvar e continuar"}
              </Button>
              <Button type="submit" name="command-intent" value="receipt" variant="outline">
                <Printer /> Recibo
              </Button>
              {commandTab !== "payment" && canCharge && <Button type="button" onClick={() => setCommandTab("payment")}>
                <CreditCard /> Cobrar comanda
              </Button>}
              {commandTab === "payment" && canCharge && <Button type="submit" name="command-intent" value="finalize">
                Finalizar comanda
              </Button>}
            </>
          ) : (
              <Button type="submit" disabled={saving}>
                <Save /> {saving ? "Salvando…" : `Salvar ${titles[editor.kind]}`}
            </Button>
          )}
        </DialogFooter>
      </form>
      {editor.kind === "appointment" && printing && (
        <section className="command-receipt-print" aria-label="Recibo da comanda">
          <h1>{data.salon.name}</h1>
          <p>{data.salon.address}</p>
          <p>{data.salon.phone}</p>
          <hr />
          <h2>Comprovante de atendimento</h2>
          <p>Cliente: {clientName || "Cliente"}</p>
          <p>Telefone: {data.clients.find((item) => item.id === selectedClientId)?.phone ?? "—"}</p>
          <p>
            Data: {appointment?.date ?? today} às {appointment?.time ?? "—"}
          </p>
          <p>
            Profissional:{" "}
            {data.professionals.find((person) => person.id === selectedProfessionalId)?.name ?? "—"}
          </p>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qtd.</th>
                <th>Valor</th>
              </tr>
            </thead>
            <tbody>
              {selectedServiceIds.map((serviceId, index) => (
                <tr key={`${serviceId}-receipt-${index}`}>
                  <td>{data.services.find((item) => item.id === serviceId)?.name ?? "Serviço"}</td>
                  <td>1</td>
                  <td>{money(servicePrices[index] ?? 0)}</td>
                </tr>
              ))}
              {commandProducts.map((line, index) => (
                <tr key={`${line.productId}-receipt-${index}`}>
                  <td>
                    {data.products.find((item) => item.id === line.productId)?.name ?? "Produto"}
                  </td>
                  <td>{line.quantity}</td>
                  <td>{money(line.unitPrice * line.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {discount > 0 && <p>Desconto: − {money(discount)}</p>}
          {surcharge > 0 && <p>Acréscimo: + {money(surcharge)}</p>}
          <h2>Total: {money(price)}</h2>
          {payments
            .filter((item) => item.amount > 0)
            .map((item, index) => (
              <p key={index}>
                {item.method}: {money(item.amount)}
              </p>
            ))}
          <p>Saldo pendente: {money(Math.max(0, price - totalPaid))}</p>
          <hr />
          <p>Obrigada pela preferência!</p>
        </section>
      )}
    </>
  );
}
export function ConfirmationDialog() {
  const { confirmation, closeConfirmation } = useCharm();
  return (
    <Dialog
      open={!!confirmation}
      onOpenChange={(open) => {
        if (!open) closeConfirmation();
      }}
    >
      <DialogContent className="dialog-scroll">
        <DialogHeader>
          <DialogTitle>{confirmation?.title}</DialogTitle>
          <DialogDescription className="pt-2 leading-relaxed">
            {confirmation?.description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-3 flex-wrap gap-2">
          <Button variant="outline" onClick={closeConfirmation}>
            Voltar
          </Button>
          {confirmation?.alternative && (
            <Button
              variant="secondary"
              onClick={() => {
                confirmation.alternative?.action();
                closeConfirmation();
              }}
            >
              {confirmation.alternative.label}
            </Button>
          )}
          <Button
            variant={confirmation?.destructive ? "destructive" : "default"}
            onClick={() => {
              confirmation?.onConfirm();
              closeConfirmation();
            }}
          >
            {confirmation?.action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
