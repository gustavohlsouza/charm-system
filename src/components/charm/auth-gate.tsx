import { useState, type FormEvent } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import charmLogo from "@/assets/charm-logo-opcao-a-v3.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";

const routePermissions: Record<string, string> = {
  "/": "dashboard",
  "/agenda": "agenda",
  "/clientes": "clients",
  "/equipe": "team",
  "/servicos": "services",
  "/estoque": "inventory",
  "/financeiro": "finance",
  "/relatorios": "reports",
  "/conferencia": "settings",
  "/configuracoes": "settings",
  "/usuarios": "access",
};

export function AuthGate({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const charm = useCharm();
  if (!auth.configured)
    return (
      <AuthNotice
        title="Conecte o Supabase"
        message="Adicione VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY ao arquivo .env.local e reinicie o servidor. As instruções estão em database/README.md."
      />
    );
  if (auth.loading) return <AuthLoading />;
  if (auth.flow) return <SetPassword />;
  if (!auth.session) return <LoginScreen />;
  if (!auth.memberships.length) return <CreateSalon />;
  if (!charm.ready) return <AuthLoading message="Carregando os dados do salão…" />;
  if (charm.syncStatus === "error")
    return (
      <AuthNotice
        title="Não foi possível carregar os dados"
        message="Confira se os dois scripts do Supabase foram executados e se seu usuário está ativo no salão. Atualize a página para tentar de novo."
      />
    );
  const permission = routePermissions[pathname];
  if (permission && !charm.can(permission))
    return (
      <AuthNotice
        title="Área sem acesso"
        message="Seu usuário não tem permissão para abrir esta área. Peça à gerência para ajustar seus acessos."
      />
    );
  if (pathname === "/usuarios" && auth.currentMembership?.role !== "manager")
    return (
      <AuthNotice
        title="Acesso restrito à gerência"
        message="Somente usuários com perfil de gerência podem administrar convites e permissões."
      />
    );
  return <>{children}</>;
}

function AuthLoading({ message = "Verificando seu acesso…" }: { message?: string }) {
  return (
    <div className="auth-screen">
      <div className="auth-loading">
        <LoaderCircle className="animate-spin" />
        <span>{message}</span>
      </div>
    </div>
  );
}

function AuthBrand() {
  return (
    <div className="auth-brand">
      <img src={charmLogo} alt="" /> <span>charm</span>
    </div>
  );
}

function AuthNotice({ title, message }: { title: string; message: string }) {
  const { signOut, session } = useAuth();
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <AuthBrand />
        <span className="auth-icon">
          <ShieldCheck />
        </span>
        <h1>{title}</h1>
        <p>{message}</p>
        {session && (
          <Button variant="outline" onClick={() => void signOut()}>
            Sair da conta
          </Button>
        )}
      </section>
    </div>
  );
}

function LoginScreen() {
  const navigate = useNavigate();
  const { signIn, resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(email, password);
      await navigate({ to: "/" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };
  const forgot = async () => {
    if (!email.trim()) {
      setError("Digite seu e-mail para receber o link de recuperação.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await resetPassword(email);
      setNotice(
        "Se este e-mail estiver cadastrado, o Supabase enviará as instruções para redefinir sua senha.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível enviar o e-mail.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <AuthBrand />
        <span className="auth-icon">
          <LockKeyhole />
        </span>
        <h1>Entre no seu salão</h1>
        <p>Acesse sua agenda e sua rotina de gestão com seu e-mail.</p>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label>
            E-mail
            <Input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@exemplo.com"
            />
          </label>
          <label>
            Senha
            <Input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Sua senha"
            />
          </label>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="auth-success" role="status">
              {notice}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : null} Entrar
          </Button>
        </form>
        <button
          className="auth-text-button"
          type="button"
          disabled={busy}
          onClick={() => void forgot()}
        >
          Esqueci minha senha
        </button>
        <p className="auth-footnote">O acesso é criado pela gerência do salão.</p>
      </section>
    </div>
  );
}

function SetPassword() {
  const navigate = useNavigate();
  const { updatePassword, flow } = useAuth();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não coincidem.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await updatePassword(password);
      await navigate({ to: "/" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar a senha.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-screen">
      <section className="auth-card">
        <AuthBrand />
        <span className="auth-icon">
          <LockKeyhole />
        </span>
        <h1>{flow === "invite" ? "Defina sua senha" : "Crie uma nova senha"}</h1>
        <p>Use uma senha com pelo menos 8 caracteres para proteger seu acesso.</p>
        <form className="auth-form" onSubmit={(event) => void submit(event)}>
          <label>
            Nova senha
            <Input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label>
            Repita a senha
            <Input
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />} Salvar senha
          </Button>
        </form>
      </section>
    </div>
  );
}

function CreateSalon() {
  const { session, signOut } = useAuth();
  const { data, createRemoteWorkspace } = useCharm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      await createRemoteWorkspace();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível criar o salão.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-screen">
      <section className="auth-card auth-onboarding">
        <AuthBrand />
        <span className="auth-icon">
          <Mail />
        </span>
        <h1>Configure o primeiro acesso</h1>
        <p>
          {session?.user.email} ainda não está vinculado a um salão. Crie o espaço de gerência e
          importe os dados que estão salvos neste navegador.
        </p>
        <div className="auth-import-summary">
          <strong>{data.salon.name}</strong>
          <span>
            {data.clients.length} clientes · {data.appointments.length} agendamentos ·{" "}
            {data.products.length} produtos
          </span>
        </div>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <Button onClick={() => void create()} disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : null} Criar gerência e importar dados
        </Button>
        <button className="auth-text-button" onClick={() => void signOut()}>
          Sair
        </button>
      </section>
    </div>
  );
}
