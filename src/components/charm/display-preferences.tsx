import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/features/charm/auth-context";
import { useCharm } from "@/features/charm/store";
import { Button } from "@/components/ui/button";
import "./executive-desk.css";

const destinations = [
  ["/agenda","Agenda","agenda"],["/clientes","Clientes","clients"],["/financeiro","Financeiro","finance"],
  ["/estoque","Estoque","inventory"],["/relatorios","Relatórios","reports"],["/comissoes","Comissões","reports"],
] as const;
type Preferences = { large: boolean; contrast: boolean; shortcuts: string[] };
const defaults: Preferences = { large:false, contrast:false, shortcuts:["/agenda","/clientes"] };
const key = (id?: string) => "charm-display-"+(id ?? "local");
function read(id?: string): Preferences {
  try {
    const raw = localStorage.getItem(key(id));
    if (!raw) return defaults;
    const value = JSON.parse(raw) as Partial<Preferences>;
    return { large:value.large === true, contrast:value.contrast === true,
      shortcuts:Array.isArray(value.shortcuts) ? value.shortcuts.filter((s) => destinations.some(([p]) => p === s)).slice(0,4) : defaults.shortcuts };
  } catch { return defaults; }
}
export function ApplyDisplayPreferences() {
  const { session } = useAuth();
  useEffect(() => {
    const apply = () => { const p = read(session?.user.id);
      document.documentElement.classList.toggle("charm-large-text",p.large);
      document.documentElement.classList.toggle("charm-high-contrast",p.contrast); };
    apply(); window.addEventListener("charm:display",apply);
    return () => { window.removeEventListener("charm:display",apply);
      document.documentElement.classList.remove("charm-large-text","charm-high-contrast"); };
  },[session?.user.id]);
  return null;
}
export function QuickAccess() {
  const { session, currentMembership } = useAuth();
  const { can } = useCharm();
  const [prefs,setPrefs] = useState<Preferences>(defaults);
  useEffect(() => setPrefs(read(session?.user.id)),[session?.user.id]);
  const available = destinations.filter(([, ,permission]) => can(permission) || (permission === "reports" && currentMembership?.role === "professional"));
  const save = (next: Preferences) => {
    setPrefs(next);
    try { localStorage.setItem(key(session?.user.id),JSON.stringify(next)); } catch { return; }
    window.dispatchEvent(new Event("charm:display"));
  };
  return <section className="executive-desk quick-access">
    <div className="executive-actions">{available.filter(([path]) => prefs.shortcuts.includes(path)).map(([path,label]) =>
      <Button key={path} variant="outline" size="sm" asChild><Link to={path}>{label}</Link></Button>)}</div>
    <details><summary>Personalizar atalhos e leitura</summary>
      <div className="executive-section">
        <label><input type="checkbox" checked={prefs.large} onChange={(e) => save({ ...prefs, large:e.target.checked })} /> Texto maior</label>
        <label><input type="checkbox" checked={prefs.contrast} onChange={(e) => save({ ...prefs, contrast:e.target.checked })} /> Contraste reforçado</label>
        <p>Escolha até quatro atalhos. As preferências ficam neste dispositivo.</p>
        {available.map(([path,label]) => <label key={path}><input type="checkbox" checked={prefs.shortcuts.includes(path)}
          disabled={!prefs.shortcuts.includes(path) && prefs.shortcuts.length >= 4}
          onChange={(e) => save({ ...prefs, shortcuts:e.target.checked ? [...prefs.shortcuts,path] : prefs.shortcuts.filter((p) => p !== path) })} /> {label}</label>)}
      </div>
    </details>
  </section>;
}
