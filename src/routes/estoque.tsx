import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, PackagePlus, Search, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { money, localDay } from "@/features/charm/logic";
import { PageHeading, Panel } from "@/components/charm/shared";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/estoque")({ head: () => pageHead("Estoque", "Controle produtos e movimentações do salão."), component: StockPage });

function StockPage() {
  const { data, update } = useCharm();
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [minimum, setMinimum] = useState("2");
  const [cost, setCost] = useState("0");
  const [price, setPrice] = useState("0");
  const [movement, setMovement] = useState<{ id: string; type: "entrada" | "saida" } | null>(null);
  const [amount, setAmount] = useState("1");
  const products = (data.products ?? []).filter((p) => `${p.name} ${p.category}`.toLowerCase().includes(query.toLowerCase()));
  const low = products.filter((p) => p.quantity <= p.minimum).length;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    update((current) => ({ ...current, products: [...(current.products ?? []), { id: crypto.randomUUID(), name: name.trim(), category: category.trim() || "Geral", quantity: Math.max(0, Number(quantity)), minimum: Math.max(0, Number(minimum)), cost: Math.max(0, Number(cost)), price: Math.max(0, Number(price)) }] }), "Produto cadastrado.");
    setName(""); setCategory(""); setQuantity("0"); setMinimum("2"); setCost("0"); setPrice("0");
  };
  const saveMovement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!movement) return;
    const product = (data.products ?? []).find((p) => p.id === movement.id);
    const count = Math.max(1, Number(amount));
    if (!product || (movement.type === "saida" && count > product.quantity)) return;
    update((current) => ({ ...current,
      products: current.products.map((p) => p.id === movement.id ? { ...p, quantity: p.quantity + (movement.type === "entrada" ? count : -count) } : p),
      stockMovements: [{ id: crypto.randomUUID(), productId: movement.id, type: movement.type, quantity: count, date: localDay(), reason: movement.type === "entrada" ? "Reposição" : "Uso interno" }, ...(current.stockMovements ?? [])],
    }), movement.type === "entrada" ? "Entrada de estoque registrada." : "Saída de estoque registrada.");
    setMovement(null);
  };
  return <>
    <PageHeading title="Estoque e produtos" subtitle="Acompanhe os produtos, as reposições e os níveis mínimos." action={<span className="stock-count"><PackagePlus size={16}/> {data.products?.length ?? 0} produtos</span>} />
    <div className="stock-overview"><div><span>Produtos cadastrados</span><strong>{data.products?.length ?? 0}</strong></div><div className={low ? "stock-warning" : "stock-ok"}><span>Precisam de reposição</span><strong>{low}</strong></div><div><span>Valor em custo</span><strong>{money((data.products ?? []).reduce((sum,p) => sum + p.cost*p.quantity,0))}</strong></div></div>
    <Panel title="Produtos" subtitle="Cadastre itens e registre entradas ou saídas." action={<label className="stock-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar produto" /></label>}>
      <div className="table-wrap"><table className="data-table stock-table"><thead><tr><th>Produto</th><th>Categoria</th><th>Estoque</th><th>Mínimo</th><th>Custo</th><th>Venda</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
      {products.map(p=><tr key={p.id}><td className="font-medium">{p.name}</td><td>{p.category}</td><td className="font-semibold">{p.quantity}</td><td>{p.minimum}</td><td>{money(p.cost)}</td><td>{money(p.price)}</td><td>{p.quantity<=p.minimum?<span className="stock-pill low"><TriangleAlert size={13}/> Repor</span>:<span className="stock-pill good">Disponível</span>}</td><td><div className="flex gap-1"><Button variant="outline" size="sm" onClick={()=>{setMovement({id:p.id,type:"entrada"});setAmount("1")}}><ArrowDownToLine/> Entrada</Button><Button variant="outline" size="sm" disabled={!p.quantity} onClick={()=>{setMovement({id:p.id,type:"saida"});setAmount("1")}}><ArrowUpFromLine/> Saída</Button></div></td></tr>)}
      {!products.length&&<tr><td colSpan={8} className="py-8 text-center text-muted-foreground">Nenhum produto encontrado.</td></tr>}
      </tbody></table></div>
    </Panel>
    <Panel title="Cadastrar produto" subtitle="Informe o saldo atual e os valores praticados.">
      <form className="stock-form" onSubmit={submit}><label>Nome do produto<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Ex.: Máscara hidratante" /></label><label>Categoria<input value={category} onChange={e=>setCategory(e.target.value)} placeholder="Cabelo, unhas…" /></label><label>Estoque inicial<input type="number" min="0" value={quantity} onChange={e=>setQuantity(e.target.value)} /></label><label>Estoque mínimo<input type="number" min="0" value={minimum} onChange={e=>setMinimum(e.target.value)} /></label><label>Custo unitário<input type="number" min="0" step="0.01" value={cost} onChange={e=>setCost(e.target.value)} /></label><label>Preço de venda<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)} /></label><Button type="submit"><PackagePlus/> Cadastrar produto</Button></form>
    </Panel>
    {(data.stockMovements ?? []).length>0&&<Panel title="Movimentações recentes" subtitle="Últimas entradas e saídas registradas."><div className="table-wrap"><table className="data-table"><thead><tr><th>Data</th><th>Produto</th><th>Movimento</th><th>Quantidade</th><th>Motivo</th></tr></thead><tbody>{(data.stockMovements ?? []).slice(0,8).map(m=><tr key={m.id}><td>{m.date}</td><td>{data.products.find(p=>p.id===m.productId)?.name ?? "Produto removido"}</td><td>{m.type === "entrada" ? "Entrada" : "Saída"}</td><td>{m.quantity}</td><td>{m.reason}</td></tr>)}</tbody></table></div></Panel>}
    {movement&&<div className="stock-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setMovement(null)}}><form className="stock-modal" onSubmit={saveMovement}><h2>{movement.type==="entrada"?"Registrar entrada":"Registrar saída"}</h2><p>{data.products.find(p=>p.id===movement.id)?.name}</p><label>Quantidade<input autoFocus type="number" min="1" step="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></label><div><Button type="button" variant="outline" onClick={()=>setMovement(null)}>Cancelar</Button><Button type="submit">Salvar movimento</Button></div></form></div>}
  </>;
}
