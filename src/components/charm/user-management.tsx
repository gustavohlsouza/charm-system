import { useCallback, useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, MailPlus, Save, ShieldCheck, UserRound, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeading, Panel } from "./shared";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { charmAuth } from "@/features/charm/supabase-client";

type Role = "manager" | "supervisor" | "receptionist" | "professional";
type Member = {
  member_id: string;
  email: string;
  display_name: string;
  role: Role;
  permissions: Record<string, boolean>;
  status: "active" | "invited" | "disabled";
  professional_id: string | null;
  created_at: string;
};
const options = [
  ["dashboard", "Visão geral", "Indicadores e resumo do salão"],
  ["agenda", "Agenda e comandas", "Agendar, atualizar horários e comanda"],
  ["charge", "Cobrança de comandas", "Receber pagamentos e finalizar comandas"],
  ["clients", "Clientes", "Ficha, dados e histórico das clientes"],
  ["team", "Equipe", "Cadastro, horários e comissão da equipe"],
  ["services", "Serviços", "Catálogo, preços e consumo de materiais"],
  ["inventory", "Estoque", "Produtos, fornecedores e compras"],
  ["finance", "Financeiro", "Caixa, lançamentos e repasses"],
  ["reports", "Relatórios", "Resultados e indicadores do período"],
  ["settings", "Configurações", "Dados do salão, backup e histórico"],
  ["access", "Usuários e acessos", "Convidar pessoas e gerenciar permissões"],
] as const;
const defaults: Record<Role, Record<string, boolean>> = {
  manager: Object.fromEntries(options.map(([key]) => [key, true])),
  supervisor: {
    dashboard: true,
    agenda: true,
    clients: true,
    team: true,
    services: true,
    inventory: true,
    finance: true,
    reports: true,
    settings: false,
  },
  receptionist: {
    dashboard: true,
    agenda: true,
    clients: true,
    team: false,
    services: false,
    inventory: false,
    finance: false,
    charge: true,
    reports: false,
    settings: false,
    access: false,
  },
  professional: {
    dashboard: true,
    agenda: true,
    clients: false,
    team: false,
    services: true,
    inventory: false,
    finance: false,
    reports: false,
    settings: false,
  },
};
const roleLabels: Record<Role, string> = {
  manager: "Gerência",
  supervisor: "Supervisão",
  receptionist: "Recepcionista",
  professional: "Profissional",
};
function permissionsFor(role: Role, overrides?: Record<string, boolean>) {
  return Object.fromEntries(
    options.map(([key]) => [key, overrides?.[key] ?? defaults[role][key] ?? false]),
  );
}

export function UserManagementPage() {
  const { session, currentMembership } = useAuth();
  const { data } = useCharm();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<Role>("professional");
  const [permissions, setPermissions] = useState<Record<string, boolean>>(() =>
    permissionsFor("professional"),
  );
  const [professionalId, setProfessionalId] = useState("");
  const salonId = currentMembership?.salon_id ?? "";
  const token = session?.access_token ?? "";
  const loadMembers = useCallback(async () => {
    if (!salonId || !token) return;
    setLoading(true);
    try {
      const result = await charmAuth.rpc<Member[]>(
        "list_salon_members",
        { p_salon_id: salonId },
        token,
      );
      setMembers(Array.isArray(result) ? result : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível carregar os usuários.",
      );
    } finally {
      setLoading(false);
    }
  }, [salonId, token]);
  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const chooseRole = (nextRole: Role) => {
    setRole(nextRole);
    setPermissions(permissionsFor(nextRole));
  };
  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (!salonId || !token) return;
    setSavingId("invite");
    try {
      const result = await charmAuth.inviteMember(token, {
        salonId,
        email,
        displayName,
        role,
        permissions,
        professionalId: role === "professional" ? professionalId || null : null,
      });
      toast.success(
        result.invited ? `Convite enviado para ${email}.` : `${email} recebeu acesso ao salão.`,
      );
      setEmail("");
      setDisplayName("");
      setProfessionalId("");
      await loadMembers();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível convidar este usuário.",
      );
    } finally {
      setSavingId("");
    }
  };
  const updateMember = async (member: Member, patch: Partial<Member>) => {
    if (!token || !salonId) return;
    setSavingId(member.member_id);
    const next = { ...member, ...patch };
    try {
      await charmAuth.rpc(
        "update_salon_member",
        {
          p_salon_id: salonId,
          p_user_id: member.member_id,
          p_role: next.role,
          p_permissions: permissionsFor(next.role, next.permissions),
          p_status: next.status,
          p_professional_id: next.professional_id,
        },
        token,
      );
      toast.success("Acesso atualizado.");
      await loadMembers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o acesso.");
    } finally {
      setSavingId("");
    }
  };
  const cancelInvite = async (member: Member) => {
    if (!token) return;
    setSavingId(member.member_id);
    try {
      await charmAuth.rpc("cancel_salon_invitation", { p_invite_id: member.member_id }, token);
      toast.success("Convite cancelado.");
      await loadMembers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cancelar o convite.");
    } finally {
      setSavingId("");
    }
  };

  return (
    <>
      <PageHeading
        title="Usuários e permissões"
        subtitle="Convide sua equipe e escolha exatamente quais áreas cada pessoa pode acessar."
      />
      <Panel
        title="Convidar usuário"
        subtitle="A pessoa receberá um e-mail do Supabase para definir a senha e ativar o acesso."
      >
        <form className="user-invite-form" onSubmit={(event) => void invite(event)}>
          <div className="user-invite-identity">
            <label>
              Nome
              <Input
                required
                maxLength={80}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Nome da pessoa"
              />
            </label>
            <label>
              E-mail
              <Input
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="pessoa@exemplo.com"
              />
            </label>
            <label>
              Perfil base
              <select
                className="form-select"
                value={role}
                onChange={(event) => chooseRole(event.target.value as Role)}
              >
                {Object.entries(roleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {role === "professional" && (
              <label>
                Vincular à profissional
                <select
                  className="form-select"
                  value={professionalId}
                  onChange={(event) => setProfessionalId(event.target.value)}
                >
                  <option value="">Sem vínculo</option>
                  {data.professionals.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <PermissionEditor value={permissions} onChange={setPermissions} />
          <Button type="submit" disabled={savingId === "invite"}>
            {savingId === "invite" ? <LoaderCircle className="animate-spin" /> : <MailPlus />}{" "}
            Enviar convite
          </Button>
        </form>
      </Panel>
      <Panel title="Pessoas do salão" subtitle={`${members.length} usuários e convites`}>
        {loading ? (
          <div className="user-loading">
            <LoaderCircle className="animate-spin" /> Carregando usuários…
          </div>
        ) : members.length ? (
          <div className="user-member-list">
            {members.map((member) => (
              <MemberCard
                key={`${member.member_id}-${member.role}-${member.status}-${JSON.stringify(member.permissions)}`}
                member={member}
                saving={savingId === member.member_id}
                onSave={updateMember}
                onCancel={cancelInvite}
              />
            ))}
          </div>
        ) : (
          <div className="user-empty">
            <UserRound />
            <strong>Nenhum usuário adicional</strong>
            <span>Convide recepcionistas, supervisores e profissionais pelo formulário acima.</span>
          </div>
        )}
      </Panel>
      <p className="quality-note">
        As permissões são verificadas pelo Supabase antes da leitura e gravação dos dados. A chave
        administrativa fica somente na Edge Function de convites.
      </p>
    </>
  );
}

function PermissionEditor({
  value,
  onChange,
}: {
  value: Record<string, boolean>;
  onChange: (value: Record<string, boolean>) => void;
}) {
  return (
    <fieldset className="user-permission-editor">
      <legend>
        <ShieldCheck /> Acessos desta pessoa
      </legend>
      <div className="permission-check-grid">
        {options.map(([key, title, detail]) => (
          <label key={key} className="permission-check">
            <input
              type="checkbox"
              checked={Boolean(value[key])}
              onChange={(event) => onChange({ ...value, [key]: event.target.checked })}
            />
            <span>
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function MemberCard({
  member,
  saving,
  onSave,
  onCancel,
}: {
  member: Member;
  saving: boolean;
  onSave: (member: Member, patch: Partial<Member>) => Promise<void>;
  onCancel: (member: Member) => Promise<void>;
}) {
  const [role, setRole] = useState<Role>(member.role);
  const [permissions, setPermissions] = useState(() =>
    permissionsFor(member.role, member.permissions),
  );
  const [status, setStatus] = useState<"active" | "disabled">(
    member.status === "disabled" ? "disabled" : "active",
  );
  const [professionalId, setProfessionalId] = useState(member.professional_id ?? "");
  const { data } = useCharm();
  const changeRole = (next: Role) => {
    setRole(next);
    setPermissions(permissionsFor(next));
    if (next !== "professional") setProfessionalId("");
  };
  const canSave = member.status !== "invited";
  return (
    <article className="user-member-card">
      <div className="user-member-heading">
        <span className="user-member-icon">
          {member.status === "disabled" ? <UserRoundX /> : <UserRound />}
        </span>
        <div>
          <strong>{member.display_name || member.email}</strong>
          <span>{member.email}</span>
        </div>
        <span className={`user-status status-${member.status}`}>
          {member.status === "invited"
            ? "Convite pendente"
            : member.status === "disabled"
              ? "Desativado"
              : "Ativo"}
        </span>
      </div>
      {member.status === "invited" ? (
        <div className="user-invited-actions">
          <span>{roleLabels[member.role]}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => void onCancel(member)}
          >
            Cancelar convite
          </Button>
        </div>
      ) : (
        <>
          <div className="user-member-controls">
            <label>
              Perfil
              <select
                className="form-select"
                value={role}
                onChange={(event) => changeRole(event.target.value as Role)}
              >
                {Object.entries(roleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                className="form-select"
                value={status}
                onChange={(event) => setStatus(event.target.value as "active" | "disabled")}
              >
                <option value="active">Ativo</option>
                <option value="disabled">Desativado</option>
              </select>
            </label>
            {role === "professional" && (
              <label>
                Vincular à profissional
                <select
                  className="form-select"
                  value={professionalId}
                  onChange={(event) => setProfessionalId(event.target.value)}
                >
                  <option value="">Sem vínculo</option>
                  {data.professionals.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <PermissionEditor value={permissions} onChange={setPermissions} />
          <div className="user-member-save">
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void onSave(member, { role, permissions, status, professional_id: role === "professional" ? professionalId || null : null })}
            >
              {saving ? <LoaderCircle className="animate-spin" /> : <Save />} Salvar permissões
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
