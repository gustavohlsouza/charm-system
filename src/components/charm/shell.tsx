import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  BadgePercent,
  LayoutDashboard,
  CalendarDays,
  Users,
  Scissors,
  Package,
  Wallet,
  ChartNoAxesCombined,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  Flower2,
  CircleHelp,
  ArrowUpRight,
  Search,
  ClipboardCheck,
  History,
  Gauge,
  UserCog,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useCharm } from "@/features/charm/store";
import { useAuth } from "@/features/charm/auth-context";
import { appointmentServiceNames, dateLabel, normalized } from "@/features/charm/logic";
import { WebActivityBell } from "./activity-bell";
import { installClickSounds } from "@/native/charm-sound";
import { EntityEditor, ConfirmationDialog } from "./editor";
import { ApplyDisplayPreferences } from "./display-preferences";
const navItems = [
  { label: "Visão geral", to: "/", icon: LayoutDashboard, permission: "dashboard" },
  { label: "Agenda", to: "/agenda", icon: CalendarDays, permission: "agenda" },
  { label: "Clientes", to: "/clientes", icon: Users, permission: "clients" },
  { label: "Equipe", to: "/equipe", icon: Flower2, permission: "team" },
  { label: "Serviços", to: "/servicos", icon: Scissors, permission: "services" },
  { label: "Estoque", to: "/estoque", icon: Package, permission: "inventory" },
  { label: "Financeiro", to: "/financeiro", icon: Wallet, permission: "finance" },
  { label: "Relatórios", to: "/relatorios", icon: ChartNoAxesCombined, permission: "reports" },
  { label: "Conferência", to: "/conferencia", icon: ClipboardCheck, permission: "settings" },
  { label: "Configurações", to: "/configuracoes", icon: Settings, permission: "settings" },
  { label: "Usuários e acessos", to: "/usuarios", icon: UserCog, permission: "access" },
] as const;
export function AppShell({ children }: { children: ReactNode }) {
  const { data, today, can, syncStatus } = useCharm();
  const { session, currentMembership, signOut } = useAuth();
  const { openEditor } = useCharm();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => installClickSounds(), []);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchFocused(true);
        searchInput.current?.focus();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const visibleNav = navItems.filter((item) => can(item.permission));
  const showCommissions = currentMembership?.role === "professional" || can("reports") || can("finance");
  const mobileNavOrder = showCommissions ? ["/agenda", "/"] : ["/agenda", "/", "/clientes"];
  const mobilePrimaryNav = visibleNav
    .filter((item) => mobileNavOrder.includes(item.to))
    .sort((a, b) => mobileNavOrder.indexOf(a.to) - mobileNavOrder.indexOf(b.to));
  const active = visibleNav.find((item) => item.to === pathname);
  const q = normalized(searchQuery.trim());
  const searchResults = q
    ? [
        ...(can("clients") ? data.clients : [])
          .filter((item) => normalized(`${item.name} ${item.phone} ${item.email}`).includes(q))
          .slice(0, 3)
          .map((item) => ({
            key: `client-${item.id}`,
            label: item.name,
            detail: `Cliente · ${item.phone}`,
            action: () => openEditor({ kind: "client", id: item.id }),
          })),
        ...(can("agenda") ? data.appointments : [])
          .filter((item) => {
            const client = data.clients.find((c) => c.id === item.clientId);
            return normalized(
              `${client?.name ?? ""} ${appointmentServiceNames(item, data.services)} ${item.date} ${dateLabel(item.date)} ${item.time}`,
            ).includes(q);
          })
          .slice(0, 3)
          .map((item) => ({
            key: `appointment-${item.id}`,
            label: data.clients.find((c) => c.id === item.clientId)?.name ?? "Agendamento",
            detail: `Agenda · ${dateLabel(item.date)} às ${item.time}`,
            action: () => openEditor({ kind: "appointment", id: item.id }),
          })),
        ...(can("services") ? data.services : [])
          .filter((item) => normalized(item.name).includes(q))
          .slice(0, 2)
          .map((item) => ({
            key: `service-${item.id}`,
            label: item.name,
            detail: "Serviço",
            action: () => openEditor({ kind: "service", id: item.id }),
          })),
        ...(can("team") ? data.professionals : [])
          .filter((item) => normalized(`${item.name} ${item.specialty}`).includes(q))
          .slice(0, 2)
          .map((item) => ({
            key: `professional-${item.id}`,
            label: item.name,
            detail: `Equipe · ${item.specialty}`,
            action: () => openEditor({ kind: "professional", id: item.id }),
          })),
        ...(can("services") ? data.services : [])
          .filter((item) => normalized(`${item.name} ${item.category}`).includes(q))
          .slice(0, 3)
          .map((item) => ({
            key: `service-${item.id}`,
            label: item.name,
            detail: `Serviço · ${item.category}`,
            action: () => openEditor({ kind: "service", id: item.id }),
          })),
        ...(can("inventory") ? data.products : [])
          .filter((item) => normalized(`${item.name} ${item.category}`).includes(q))
          .slice(0, 2)
          .map((item) => ({
            key: `product-${item.id}`,
            label: item.name,
            detail: `Estoque · ${item.quantity} unidades`,
            action: () => {
              void navigate({ to: "/estoque", search: { query: item.name } });
            },
          })),
      ].slice(0, 7)
    : [];
  return (
    <div className="app-shell">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-20 bg-[var(--overlay)] md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}
      <aside
        className={`app-sidebar ${collapsed ? "mini" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Navegação principal"
      >
        <Link to="/" className="brand" onClick={() => setMobileOpen(false)}>
          <img src="/brand-tile.png" alt="" className="size-9 shrink-0 rounded-lg" />
          {(!collapsed || mobileOpen) && (
            <div>
              <span className="brand-name">charm</span>
              <p className="brand-tag">gestão com cuidado</p>
            </div>
          )}
        </Link>
        <div className="flex items-center justify-between pr-3">
          {!collapsed && <p className="nav-section-label">Seu salão</p>}
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto md:hidden"
            aria-label="Fechar menu"
            onClick={() => setMobileOpen(false)}
          >
            <X />
          </Button>
        </div>
        <nav>
          {currentMembership?.role === "manager" ? <>
            {visibleNav.filter((item) => ["/", "/agenda", "/clientes", "/equipe"].includes(item.to)).map((item) => (
              <Link key={item.to} to={item.to} className={`nav-link ${pathname === item.to ? "active" : ""}`}
                aria-current={pathname === item.to ? "page" : undefined} title={item.label}
                onClick={() => setMobileOpen(false)}>
                <item.icon />{(!collapsed || mobileOpen) && <span>{item.label}</span>}
              </Link>
            ))}
            {([
              { label: "Catálogo", icon: Scissors, paths: ["/servicos", "/estoque"] },
              { label: "Financeiro", icon: Wallet, paths: ["/financeiro", "/comissoes"] },
              { label: "Gestão", icon: Gauge, paths: ["/gestao", "/relatorios", "/conferencia", "/historico"] },
              { label: "Configurações", icon: Settings, paths: ["/configuracoes", "/usuarios"] },
            ] as const).map((group) => {
              const entries = group.paths.filter((path) =>
                path === "/gestao" || path === "/historico" || (path === "/comissoes" && showCommissions) ||
                visibleNav.some((item) => item.to === path));
              if (!entries.length) return null;
              const activeGroup = entries.some((path) => path === pathname);
              const expanded = expandedGroup === group.label || (expandedGroup === null && activeGroup);
              const labels: Record<string, string> = { "/gestao": "Central de gestão", "/historico": "Histórico", "/comissoes": "Comissões" };
              return <div key={group.label}>
                <button type="button" className={`nav-link w-full ${activeGroup ? "active" : ""}`}
                  title={group.label} aria-expanded={expanded}
                  onClick={() => { if (collapsed && !mobileOpen) setCollapsed(false); setExpandedGroup(expanded ? "closed" : group.label); }}>
                  <group.icon />{(!collapsed || mobileOpen) && <><span className="flex-1 text-left">{group.label}</span><ChevronDown className={`size-4 ${expanded ? "rotate-180" : ""}`} /></>}
                </button>
                {expanded && (!collapsed || mobileOpen) && <div className="ml-5 border-l border-border pl-2">
                  {entries.map((path) => <Link key={path} to={path}
                    className={`nav-link text-sm ${pathname === path ? "active" : ""}`}
                    aria-current={pathname === path ? "page" : undefined}
                    onClick={() => { setMobileOpen(false); setExpandedGroup(group.label); }}>
                    <span>{labels[path] ?? visibleNav.find((item) => item.to === path)?.label}</span>
                  </Link>)}
                </div>}
              </div>;
            })}
          </> : <>
          {visibleNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`nav-link ${pathname === item.to ? "active" : ""}`}
              aria-current={pathname === item.to ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <item.icon />
              {(!collapsed || mobileOpen) && <span>{item.label}</span>}
            </Link>
          ))}
          {showCommissions && <Link to="/comissoes"
            className={`nav-link commission-nav-link ${pathname === "/comissoes" ? "active" : ""}`}
            title="Comissões" onClick={() => setMobileOpen(false)}>
            <BadgePercent />{(!collapsed || mobileOpen) && <span>Comissões</span>}
          </Link>}
          </>}
        </nav>
        <div className="sidebar-footer">
          {!collapsed && (
            <div className="mb-7 px-1">
              <div className="flex items-center gap-2 text-[11px] text-sage">
                <span className="size-1.5 rounded-full bg-sage" />
                Um bom dia começa aqui.
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                Mais tempo para o que importa:
                <br />
                cuidar de quem chega.
              </p>
            </div>
          )}
          <div className="salon-card">
            <span className="salon-monogram">{data.salon.name[0]}</span>
            {!collapsed && (
              <div>
                <p className="text-xs font-medium">Salão {data.salon.name}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {currentMembership?.role === "manager"
                    ? "Gerência"
                    : currentMembership?.role === "supervisor"
                      ? "Supervisão"
                      : currentMembership?.role === "receptionist"
                        ? "Recepção"
                        : "Profissional"}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>
      <div className={`app-main ${collapsed ? "mini" : ""}`}>
        <header className="topbar">
          <div className="topbar-title">
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              title={collapsed ? "Expandir menu" : "Recolher menu"}
              aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Abrir menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
            </Button>
            <span className="hidden lg:inline">Meu salão</span>
            <ChevronRight className="hidden size-3 lg:block" />
            <span className="text-foreground">{pathname === "/comissoes" ? "Comissões" : pathname === "/historico" ? "Histórico" : pathname === "/gestao" ? "Central de gestão" : active?.label ?? "Charm"}</span>
          </div>
          <div className={`global-search ${searchFocused ? "focused" : ""}`}>
            <Search className="global-search-icon" size={16} />
            <input
              ref={searchInput}
              aria-label="Buscar no Charm"
              aria-expanded={searchFocused && Boolean(searchQuery)}
              placeholder="Buscar clientes, agenda, equipe…"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchQuery("");
                if (event.key === "Enter" && searchResults[0]) {
                  searchResults[0].action();
                  setSearchQuery("");
                }
              }}
            />
            {!searchFocused && <kbd className="global-search-shortcut">⌘K / Ctrl K</kbd>}
            {searchFocused && searchQuery && (
              <div className="global-search-results">
                {searchResults.length ? (
                  searchResults.map((result) => (
                    <button
                      key={result.key}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        result.action();
                        setSearchQuery("");
                        setSearchFocused(false);
                      }}
                    >
                      <strong>{result.label}</strong>
                      <span>{result.detail}</span>
                    </button>
                  ))
                ) : (
                  <p>Nenhum resultado encontrado.</p>
                )}
              </div>
            )}
          </div>
          <div className="topbar-right">
            <WebActivityBell />
            <span className="hidden items-center gap-2 text-[11px] text-muted-foreground sm:flex">
              <CalendarDays className="size-3.5" />
              {dateLabel(today, { day: "2-digit", month: "long", year: "numeric" })}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sobre esta versão"
              title="Sobre esta versão"
              onClick={() => setHelp(true)}
            >
              <CircleHelp className="size-4 text-muted-foreground" />
            </Button>
            <span
              className={`sync-indicator sync-${syncStatus}`}
              title={
                syncStatus === "synced"
                  ? "Sincronizado com o Supabase"
                  : syncStatus === "syncing"
                    ? "Sincronizando"
                    : "Falha de sincronização"
              }
              aria-label={
                syncStatus === "synced"
                  ? "Sincronizado"
                  : syncStatus === "syncing"
                    ? "Sincronizando"
                    : "Falha de sincronização"
              }
            />
            <span className="topbar-user-email">{session?.user.email}</span>
            <div className="h-7 border-l border-border" />
            <Button
              variant="ghost"
              size="icon"
              title="Sair da conta"
              aria-label="Sair da conta"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>
        <main className="page-content">
          {children}
          <footer className="bottom-note">
            <span>Feito para cuidar de cada detalhe.</span>
            <span>
              Charm <span className="mx-1">·</span> Dados sincronizados com segurança
            </span>
          </footer>
        </main>
        <nav className="mobile-bottom-nav md:hidden" aria-label="Atalhos principais">
          {mobilePrimaryNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={pathname === item.to ? "page" : undefined}
              className={pathname === item.to ? "active" : ""}
              onClick={() => setMobileOpen(false)}
            >
              <item.icon />
              <span>{item.label}</span>
            </Link>
          ))}
          {showCommissions && <Link to="/comissoes" className={pathname === "/comissoes" ? "active" : ""}
            onClick={() => setMobileOpen(false)}><BadgePercent /><span>Comissões</span></Link>}
          <Button type="button" variant="ghost" onClick={() => setMobileOpen(true)}>
            <Menu />
            <span>Mais</span>
          </Button>
        </nav>
      </div>
      <EntityEditor />
      <ApplyDisplayPreferences />
      <ConfirmationDialog />
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="dialog-scroll">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl">
              Seu salão, com mais cuidado.
            </DialogTitle>
            <DialogDescription className="pt-3 leading-relaxed">
              O Charm usa acesso por e-mail com permissões por área. Os dados do salão sincronizam
              com o Supabase; mantenha seu acesso protegido e saia da conta ao usar um dispositivo
              compartilhado.
            </DialogDescription>
          </DialogHeader>
          <Button asChild variant="outline" onClick={() => setHelp(false)}>
            <Link to="/configuracoes">
              Configurações do salão
              <ArrowUpRight />
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
