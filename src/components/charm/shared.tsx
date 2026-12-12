import {
  cloneElement,
  isValidElement,
  useId,
  type ReactNode,
  type ComponentType,
  type ReactElement,
} from "react";
import {
  CalendarDays,
  Search,
  ArrowUpRight,
  Check,
  X,
  Pencil,
  Inbox,
  MessageCircle,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCharm } from "@/features/charm/store";
import {
  initials,
  statusLabels,
  appointmentServiceNames,
  appointmentReminderHref,
} from "@/features/charm/logic";
import type { Appointment, Color, Status } from "@/features/charm/types";
export function PageHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  );
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <div className="panel-heading">
          <div>
            <h2 className="panel-title">{title}</h2>
            {subtitle && <p className="panel-subtitle">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Avatar({
  name,
  color = "terracotta",
  large = false,
}: {
  name: string;
  color?: Color;
  large?: boolean;
}) {
  return <span className={`avatar color-${color}${large ? " large" : ""}`}>{initials(name)}</span>;
}
export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status}`}>{statusLabels[status]}</span>;
}
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  color = "sage",
}: {
  label: string;
  value: string | number;
  note: ReactNode;
  icon: ComponentType<{ className?: string }>;
  color?: Color;
}) {
  return (
    <article className="stat-card">
      <div className="flex items-center justify-between gap-2">
        <span className="stat-label">{label}</span>
        <span className={`stat-icon color-${color}`}>
          <Icon />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </article>
  );
}
export function EmptyState({
  title = "Nada por aqui ainda",
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <Inbox />
      <h3>{title}</h3>
      <p>{message}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="search-field">
      <Search />
      <Input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function Field({
  label,
  children,
  full = false,
}: {
  label: string;
  children: ReactNode;
  full?: boolean;
}) {
  const id = useId();
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<{ id?: string; "aria-labelledby"?: string }>, {
        id,
        "aria-labelledby": `${id}-label`,
      })
    : children;
  return (
    <div className={`field${full ? " full" : ""}`}>
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      {control}
    </div>
  );
}
export function IconButton({
  label,
  children,
  onClick,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}
export function AppointmentActions({ appointment }: { appointment: Appointment }) {
  const { data, openEditor, changeStatus } = useCharm();
  const client = data.clients.find((item) => item.id === appointment.clientId);
  const reminder = client
    ? appointmentReminderHref(
        client.phone,
        client.name,
        data.salon.name,
        appointment.date,
        appointment.time,
      )
    : "";
  return (
    <div className="flex items-center justify-end gap-0.5">
      {reminder && !["concluido", "cancelado", "faltou"].includes(appointment.status) && (
        <a
          className="appointment-reminder-action"
          href={reminder}
          target="_blank"
          rel="noreferrer"
          title="Abrir lembrete no WhatsApp"
          aria-label="Abrir lembrete no WhatsApp"
        >
          <MessageCircle className="size-4" />
        </a>
      )}
      <IconButton
        label="Editar agendamento"
        onClick={() => openEditor({ kind: "appointment", id: appointment.id })}
      >
        <Pencil className="size-3.5" />
      </IconButton>
      {appointment.status === "pendente" && (
        <IconButton
          label="Confirmar agendamento"
          onClick={() => changeStatus(appointment.id, "confirmado")}
        >
          <Check className="text-sage" />
        </IconButton>
      )}
      {appointment.status === "confirmado" && (
        <IconButton
          label="Concluir atendimento"
          onClick={() => changeStatus(appointment.id, "concluido")}
        >
          <Check className="text-sage" />
        </IconButton>
      )}
      {["pendente", "confirmado"].includes(appointment.status) && (
        <IconButton
          label="Marcar que não compareceu"
          onClick={() => changeStatus(appointment.id, "faltou")}
        >
          <UserX className="size-3.5 text-rose" />
        </IconButton>
      )}
      {!["concluido", "cancelado", "faltou"].includes(appointment.status) && (
        <IconButton
          label="Cancelar agendamento"
          onClick={() => changeStatus(appointment.id, "cancelado")}
        >
          <X className="size-3.5 text-muted-foreground" />
        </IconButton>
      )}
    </div>
  );
}
export function AppointmentTable({
  appointments,
  compact = false,
}: {
  appointments: Appointment[];
  compact?: boolean;
}) {
  const { data, openEditor } = useCharm();
  if (!appointments.length)
    return (
      <EmptyState
        title="A agenda está livre"
        message="Um novo cuidado pode começar por aqui."
        action={
          <Button variant="outline" onClick={() => openEditor({ kind: "appointment" })}>
            <CalendarDays />
            Novo agendamento
          </Button>
        }
      />
    );
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Horário</th>
            <th>Cliente / serviço</th>
            <th>Profissional</th>
            <th>Situação</th>
            {!compact && <th className="text-right">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {appointments.map((a) => {
            const client = data.clients.find((c) => c.id === a.clientId);
            const service = data.services.find((s) => s.id === a.serviceId);
            const serviceNames = appointmentServiceNames(a, data.services);
            const professional = data.professionals.find((p) => p.id === a.professionalId);
            return (
              <tr key={a.id}>
                <td>
                  <span className="font-medium">{a.time}</span>
                  <p className="mt-1 text-[10px] text-muted-foreground">{a.duration} min</p>
                </td>
                <td>
                  <div className="person">
                    <Avatar name={client?.name ?? "?"} color={service?.color ?? "terracotta"} />
                    <div>
                      <Button
                        variant="link"
                        className="h-auto p-0 text-xs font-medium text-foreground"
                        onClick={() => openEditor({ kind: "appointment", id: a.id })}
                      >
                        {client?.name}
                      </Button>
                      <p className="mt-1 text-[10px] text-muted-foreground">{serviceNames}</p>
                    </div>
                  </div>
                </td>
                <td>
                  <span
                    className={`mr-1.5 inline-block size-1.5 rounded-full color-${professional?.color ?? "sage"}`}
                  />
                  {professional?.name.split(" ")[0]}
                </td>
                <td>
                  <StatusBadge status={a.status} />
                </td>
                {!compact && (
                  <td>
                    <AppointmentActions appointment={a} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function SmallLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="link" className="h-auto p-0 text-[11px]" onClick={onClick}>
      {children}
      <ArrowUpRight className="size-3.5" />
    </Button>
  );
}

