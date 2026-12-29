import { useId, useState, type KeyboardEvent } from "react";
import { Search, UserRound, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { Client } from "@/features/charm/types";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();

export function findBookingClients(clients: Client[], query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return clients.filter((client) => words.every((word) => normalize(client.name).includes(word)))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export function BookingClientPicker({ clients, value, query, onQueryChange, onSelect }: {
  clients: Client[]; value: string; query: string;
  onQueryChange: (query: string) => void; onSelect: (client: Client) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const matches = findBookingClients(clients, query);
  const visible = matches.slice(0, 12);
  const expanded = open && Boolean(query.trim()) && !value;
  const select = (client: Client) => { onSelect(client); setOpen(false); setActive(-1); };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape" && expanded) {
      event.preventDefault(); event.stopPropagation(); setOpen(false); setActive(-1);
    } else if (event.key === "ArrowDown" && visible.length) {
      event.preventDefault(); setOpen(true); setActive((n) => Math.min(n + 1, visible.length - 1));
    } else if (event.key === "ArrowUp" && expanded && visible.length) {
      event.preventDefault(); setActive((n) => Math.max(n - 1, 0));
    } else if (event.key === "Enter" && expanded) {
      event.preventDefault();
      if (visible[active >= 0 ? active : 0]) select(visible[active >= 0 ? active : 0]!);
    }
  };
  return <div className="booking-client-picker" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { setOpen(false); setActive(-1); }
  }}>
    <label htmlFor={id} className="grid gap-1.5 text-sm font-medium">Cliente</label>
    <div className="booking-client-input">
      <Search size={17} aria-hidden="true" />
      <Input id={id} role="combobox" aria-autocomplete="list" aria-expanded={expanded}
        aria-controls={expanded ? `${id}-results` : undefined}
        aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined}
        autoComplete="off" value={query} placeholder="Buscar pelo nome"
        onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
        onChange={(event) => { onQueryChange(event.target.value); setOpen(true); setActive(-1); }} />
    </div>
    {value && <p className="booking-client-selected"><Check size={15} /> Cliente selecionada</p>}
    {expanded && <div className="booking-client-results">
      {visible.length ? <div id={`${id}-results`} role="listbox" aria-label="Clientes encontrados">
        {visible.map((client, index) => <button key={client.id} id={`${id}-option-${index}`}
          type="button" role="option" aria-selected={active === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => select(client)}>
          <UserRound size={16} aria-hidden="true" /><span>{client.name}</span>
        </button>)}
      </div> : <p role="status">Nenhuma cliente encontrada. Confira o nome ou peça ajuda à recepção.</p>}
      {matches.length > visible.length && <p>Mostrando {visible.length} de {matches.length}. Digite mais letras para refinar.</p>}
    </div>}
  </div>;
}
