import { useState, type FormEvent } from "react";
import { Save, Check } from "lucide-react";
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
import { useCharm } from "@/features/charm/store";
import { colorLabels, statusLabels, minutes } from "@/features/charm/logic";
import type {
  Appointment,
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
const titles = {
  appointment: "agendamento",
  client: "cliente",
  professional: "profissional",
  service: "serviço",
  transaction: "lançamento",
};
const categories: ServiceCategory[] = ["cabelo", "unhas", "estética", "maquiagem", "outros"];
export function EntityEditor() {
  const { editor, closeEditor } = useCharm();
  return (
    <Dialog
      open={!!editor}
      onOpenChange={(open) => {
        if (!open) closeEditor();
      }}
    >
      <DialogContent className="dialog-scroll max-w-[570px]">
        {editor && <EditorForm key={`${editor.kind}-${editor.id ?? "new"}`} editor={editor} />}
      </DialogContent>
    </Dialog>
  );
}
function EditorForm({ editor }: { editor: EditorState }) {
  const { data, today, update, closeEditor, saveAppointment, changeStatus, confirm } = useCharm();
  const appointment = data.appointments.find((a) => a.id === editor.id);
  const client = data.clients.find((c) => c.id === editor.id);
  const professional = data.professionals.find((p) => p.id === editor.id);
  const service = data.services.find((s) => s.id === editor.id);
  const transaction = data.transactions.find((t) => t.id === editor.id);
  const [error, setError] = useState("");
  const [selectedService, setSelectedService] = useState(
    appointment?.serviceId ?? data.services.find((s) => s.active)?.id ?? "",
  );
  const initialService = data.services.find((s) => s.id === selectedService);
  const [duration, setDuration] = useState(appointment?.duration ?? initialService?.duration ?? 60);
  const [price, setPrice] = useState(appointment?.price ?? initialService?.price ?? 0);
  const [color, setColor] = useState<Color>(professional?.color ?? service?.color ?? "terracotta");
  const [type, setType] = useState<"entrada" | "despesa">(transaction?.type ?? "entrada");
  const [category, setCategory] = useState(transaction?.category ?? "Serviços");
  const originalStatus = appointment?.status;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const number = (name: string) => Number(text(name));
    const id = editor.id ?? crypto.randomUUID();
    if (editor.kind === "appointment") {
      if (!text("clientId") || !text("professionalId") || !selectedService) {
        setError("Cadastre uma cliente, um serviço e uma profissional ativa antes de agendar.");
        return;
      }
      if (duration <= 0 || duration > 1440 || price < 0) {
        setError("Informe uma duração válida e um preço maior ou igual a zero.");
        return;
      }
      if (minutes(text("time")) + duration > 1440) {
        setError("O atendimento deve terminar no mesmo dia. Ajuste o horário ou a duração.");
        return;
      }
      const status = text("status") as Status;
      const next: Appointment = {
        id,
        clientId: text("clientId"),
        serviceId: selectedService,
        professionalId: text("professionalId"),
        date: text("date"),
        time: text("time"),
        duration,
        price,
        status:
          status === "concluido" && originalStatus !== "concluido"
            ? (originalStatus ?? "confirmado")
            : status,
        notes: text("notes"),
      };
      if (status === "cancelado" && originalStatus !== "cancelado") {
        confirm({
          title: "Cancelar agendamento?",
          description: "O atendimento ficará cancelado e será preservado no histórico.",
          action: "Salvar e cancelar agendamento",
          destructive: true,
          onConfirm: () => {
            const result = saveAppointment(next);
            if (result) setError(result);
            else closeEditor();
          },
        });
        return;
      }
      const result = saveAppointment(next);
      if (result) {
        setError(result);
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
      const next: Professional = {
        id,
        name: text("name"),
        phone: text("phone"),
        specialty: text("specialty"),
        color,
        commission: number("commission"),
        active: professional?.active ?? true,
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
    if (success) closeEditor();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-3xl font-medium">
          {editor.id ? "Editar" : "Novo"} {titles[editor.kind]}
        </DialogTitle>
        <DialogDescription>
          {editor.kind === "appointment"
            ? "Reserve um momento de cuidado."
            : "Cada detalhe faz parte de um bom atendimento."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="mt-3 space-y-5">
        <div className="form-grid">
          {editor.kind === "appointment" && (
            <>
              <Field label="Cliente *" full>
                <select
                  name="clientId"
                  required
                  defaultValue={appointment?.clientId ?? editor.clientId ?? ""}
                  className="form-select"
                >
                  <option value="">Selecione uma cliente</option>
                  {data.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Serviço *">
                <select
                  name="serviceId"
                  required
                  className="form-select"
                  value={selectedService}
                  onChange={(e) => {
                    setSelectedService(e.target.value);
                    const s = data.services.find((item) => item.id === e.target.value);
                    if (s) {
                      setDuration(s.duration);
                      setPrice(s.price);
                    }
                  }}
                >
                  {data.services
                    .filter((s) => s.active || s.id === appointment?.serviceId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {!s.active ? " (inativo)" : ""}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Profissional *">
                <select
                  name="professionalId"
                  required
                  defaultValue={appointment?.professionalId ?? ""}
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

                  required
                  defaultValue={appointment?.date ?? editor.date ?? today}
                />
              </Field>
              <Field label="Horário *">
                <Input
                  name="time"
                  type="time"
                  required
                  defaultValue={appointment?.time ?? editor.time ?? "09:00"}
                />
              </Field>
              <Field label="Duração (min) *">
                <Input
                  name="duration"
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                />
              </Field>
              <Field label="Preço (R$) *">
                <Input
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                />
              </Field>
              <Field label="Situação" full>
                <select
                  name="status"
                  className="form-select"
                  defaultValue={appointment?.status ?? "pendente"}
                >
                  {Object.entries(statusLabels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Observações" full>
                <textarea
                  className="rounded-md border p-3"
                  name="notes"
                  rows={3}
                  defaultValue={appointment?.notes ?? ""}
                  placeholder="Preferências, cuidados ou detalhes do atendimento"
                />
              </Field>
            </>
          )}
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
                />
              </Field>
            </>
          )}
          {editor.kind === "service" && (
            <>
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
        <DialogFooter className="gap-2 border-t pt-5">
          <Button type="button" variant="outline" onClick={closeEditor}>
            Cancelar
          </Button>
          <Button type="submit">
            <Save />
            Salvar {titles[editor.kind]}
          </Button>
        </DialogFooter>
      </form>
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
