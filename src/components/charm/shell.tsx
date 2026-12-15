import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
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
  Flower2,
  CircleHelp,
  Sprout,
  ArrowUpRight,
  Search,
  ClipboardCheck,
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
import { appointmentServiceNames, dateLabel, normalized } from "@/features/charm/logic";
import { EntityEditor, ConfirmationDialog } from "./editor";
const navItems = [
  { label: "Visão geral", to: "/", icon: LayoutDashboard },
  { label: "Agenda", to: "/agenda", icon: CalendarDays },
  { label: "Clientes", to: "/clientes", icon: Users },
  { label: "Equipe", to: "/equipe", icon: Flower2 },
  { label: "Serviços", to: "/servicos", icon: Scissors },
  { label: "Estoque", to: "/estoque", icon: Package },
  { label: "Financeiro", to: "/financeiro", icon: Wallet },
  { label: "Relatórios", to: "/relatorios", icon: ChartNoAxesCombined },
  { label: "Conferência", to: "/conferencia", icon: ClipboardCheck },
  { label: "Configurações", to: "/configuracoes", icon: Settings },
] as const;
export function AppShell({ children }: { children: ReactNode }) {
  const { data, today } = useCharm();
  const { openEditor } = useCharm();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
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
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const active = navItems.find((item) => item.to === pathname);
  const q = normalized(searchQuery.trim());
  const searchResults = q
    ? [
        ...data.clients
          .filter((item) => normalized(`${item.name} ${item.phone} ${item.email}`).includes(q))
          .slice(0, 3)
          .map((item) => ({
            key: `client-${item.id}`,
            label: item.name,
            detail: `Cliente · ${item.phone}`,
            action: () => openEditor({ kind: "client", id: item.id }),
          })),
        ...data.appointments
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
        ...data.services
          .filter((item) => normalized(item.name).includes(q))
          .slice(0, 2)
          .map((item) => ({
            key: `service-${item.id}`,
            label: item.name,
            detail: "Serviço",
            action: () => openEditor({ kind: "service", id: item.id }),
          })),
        ...data.professionals
          .filter((item) => normalized(`${item.name} ${item.specialty}`).includes(q))
          .slice(0, 2)
          .map((item) => ({
            key: `professional-${item.id}`,
            label: item.name,
            detail: `Equipe · ${item.specialty}`,
            action: () => openEditor({ kind: "professional", id: item.id }),
          })),
        ...data.products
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
          <Sprout className="size-7 shrink-0" />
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
          {navItems.map((item) => (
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
                <p className="mt-1 text-[10px] text-muted-foreground">Ambiente de demonstração</p>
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
            <span className="text-foreground">{active?.label ?? "Charm"}</span>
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
            <div className="h-7 border-l border-border" />
            <Link
              to="/configuracoes"
              className="avatar color-terracotta"
              title="Configurações do salão"
              aria-label="Configurações do salão"
            >
              {data.salon.name.slice(0, 1)}
            </Link>
          </div>
        </header>
        <main className="page-content">
          {children}
          <footer className="bottom-note">
            <span>Feito para cuidar de cada detalhe.</span>
            <span>
              Charm <span className="mx-1">·</span> Dados de demonstração
            </span>
          </footer>
        </main>
      </div>
      <EntityEditor />
      <ConfirmationDialog />
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent className="dialog-scroll">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl">
              Seu salão, com mais cuidado.
            </DialogTitle>
            <DialogDescription className="pt-3 leading-relaxed">
              Esta é uma versão de demonstração do Charm. Os dados fictícios e suas alterações ficam
              salvos somente neste navegador. Não há pagamentos ou envio de mensagens. Limpar os
              dados do navegador remove as informações salvas.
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
