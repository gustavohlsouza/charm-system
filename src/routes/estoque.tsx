import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  PackagePlus,
  Search,
  TriangleAlert,
  Truck,
  ReceiptText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCharm } from "@/features/charm/store";
import { money, localDay } from "@/features/charm/logic";
import { PageHeading, Panel } from "@/components/charm/shared";
import { pageHead } from "@/features/charm/metadata";

export const Route = createFileRoute("/estoque")({
  head: () => pageHead("Estoque", "Controle produtos e movimentações do salão."),
  validateSearch: (search: Record<string, unknown>): { query?: string } =>
    typeof search["query"] === "string" ? { query: search["query"] } : {},
  component: StockRoute,
});

function StockRoute() {
  const { query } = Route.useSearch();
  return <StockPage initialQuery={query ?? ""} />;
}

function StockPage({ initialQuery }: { initialQuery: string }) {
  const { data, update, confirm, today } = useCharm();
  const [query, setQuery] = useState(initialQuery);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [quantity, setQuantity] = useState("0");
  const [minimum, setMinimum] = useState("2");
  const [cost, setCost] = useState("0");
  const [price, setPrice] = useState("0");
  const [movement, setMovement] = useState<{ id: string; type: "entrada" | "saida" } | null>(null);
  const [amount, setAmount] = useState("1");
  const [supplierName, setSupplierName] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [purchaseSupplier, setPurchaseSupplier] = useState(data.suppliers?.[0]?.id ?? "");
  const [purchaseProduct, setPurchaseProduct] = useState(data.products?.[0]?.id ?? "");
  const [purchaseQuantity, setPurchaseQuantity] = useState("1");
  const [purchaseCost, setPurchaseCost] = useState(String(data.products?.[0]?.cost ?? ""));
  const [purchasePayment, setPurchasePayment] = useState("Pix");
  useEffect(() => setQuery(initialQuery), [initialQuery]);
  const products = (data.products ?? []).filter((p) =>
    `${p.name} ${p.category}`.toLowerCase().includes(query.toLowerCase()),
  );
  const windowStart = new Date(`${today}T12:00:00`);
  windowStart.setDate(windowStart.getDate() - 29);
  const startDay = localDay(windowStart);
  const restockSuggestions = (data.products ?? [])
    .map((product) => {
      const consumed = (data.stockMovements ?? [])
        .filter(
          (item) =>
            item.productId === product.id &&
            item.type === "saida" &&
            item.date >= startDay &&
            item.date <= today,
        )
        .reduce((sum, item) => sum + item.quantity, 0);
      const averageDaily = consumed / 30;
      const daysLeft = averageDaily > 0 ? product.quantity / averageDaily : null;
      const needsRestock =
        product.quantity <= product.minimum || (daysLeft !== null && daysLeft <= 7);
      const suggested = Math.max(
        1,
        Math.ceil(averageDaily * 30 + product.minimum - product.quantity),
      );
      return { product, consumed, averageDaily, daysLeft, needsRestock, suggested };
    })
    .filter((item) => item.needsRestock)
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
  const low = restockSuggestions.length;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    update(
      (current) => ({
        ...current,
        products: [
          ...(current.products ?? []),
          {
            id: crypto.randomUUID(),
            name: name.trim(),
            category: category.trim() || "Geral",
            quantity: Math.max(0, Number(quantity)),
            minimum: Math.max(0, Number(minimum)),
            cost: Math.max(0, Number(cost)),
            price: Math.max(0, Number(price)),
          },
        ],
      }),
      "Produto cadastrado.",
    );
    setName("");
    setCategory("");
    setQuantity("0");
    setMinimum("2");
    setCost("0");
    setPrice("0");
  };
  const saveMovement = (event: React.FormEvent) => {
    event.preventDefault();
    if (!movement) return;
    const product = (data.products ?? []).find((p) => p.id === movement.id);
    const count = Math.max(1, Number(amount));
    if (!product || (movement.type === "saida" && count > product.quantity)) return;
    const applyMovement = () => {
      const saved = update(
        (current) => ({
          ...current,
          products: current.products.map((p) =>
            p.id === movement.id
              ? { ...p, quantity: p.quantity + (movement.type === "entrada" ? count : -count) }
              : p,
          ),
          stockMovements: [
            {
              id: crypto.randomUUID(),
              productId: movement.id,
              type: movement.type,
              quantity: count,
              date: localDay(),
              reason: movement.type === "entrada" ? "Reposição" : "Uso interno",
            },
            ...(current.stockMovements ?? []),
          ],
        }),
        movement.type === "entrada"
          ? "Entrada de estoque registrada."
          : "Saída de estoque registrada.",
      );
      if (saved) setMovement(null);
    };
    if (movement.type === "saida") {
      confirm({
        title: "Confirmar saída de estoque?",
        description: `Registrar a saída de ${count} unidade(s) de ${product.name}? O saldo ficará em ${product.quantity - count}.`,
        action: "Registrar saída",
        destructive: true,
        onConfirm: applyMovement,
      });
    } else applyMovement();
  };
  const saveSupplier = (event: React.FormEvent) => {
    event.preventDefault();
    if (!supplierName.trim()) return;
    const supplier = {
      id: crypto.randomUUID(),
      name: supplierName.trim(),
      phone: supplierPhone.trim(),
      email: supplierEmail.trim(),
      notes: "",
    };
    update(
      (current) => ({ ...current, suppliers: [supplier, ...(current.suppliers ?? [])] }),
      "Fornecedor cadastrado.",
    );
    setPurchaseSupplier(supplier.id);
    setSupplierName("");
    setSupplierPhone("");
    setSupplierEmail("");
  };
  const recordPurchase = (event: React.FormEvent) => {
    event.preventDefault();
    const qty = Math.max(1, Number(purchaseQuantity)),
      unitCost = Math.max(0, Number(purchaseCost));
    const selected = (data.products ?? []).find((item) => item.id === purchaseProduct);
    const supplier = (data.suppliers ?? []).find((item) => item.id === purchaseSupplier);
    if (!selected || !supplier) return;
    const purchase = {
      id: crypto.randomUUID(),
      supplierId: supplier.id,
      productId: selected.id,
      quantity: qty,
      unitCost,
      total: qty * unitCost,
      date: localDay(),
      payment: purchasePayment,
    };
    update(
      (current) => ({
        ...current,
        products: current.products.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                quantity: item.quantity + qty,
                cost: (item.cost * item.quantity + unitCost * qty) / (item.quantity + qty || 1),
              }
            : item,
        ),
        stockMovements: [
          {
            id: crypto.randomUUID(),
            productId: selected.id,
            type: "entrada",
            quantity: qty,
            date: purchase.date,
            reason: `Compra de ${supplier.name}`,
          },
          ...(current.stockMovements ?? []),
        ],
        transactions: [
          {
            id: crypto.randomUUID(),
            type: "despesa",
            description: `Compra de ${selected.name} · ${supplier.name}`,
            category: "Produtos",
            amount: purchase.total,
            date: purchase.date,
            payment: purchase.payment,
          },
          ...current.transactions,
        ],
        purchases: [purchase, ...(current.purchases ?? [])],
      }),
      "Compra registrada: estoque e financeiro atualizados.",
    );
    setPurchaseQuantity("1");
    setPurchaseCost("");
  };
  return (
    <>
      <PageHeading
        title="Estoque e produtos"
        subtitle="Acompanhe os produtos, as reposições e os níveis mínimos."
        action={
          <span className="stock-count">
            <PackagePlus size={16} /> {data.products?.length ?? 0} produtos
          </span>
        }
      />
      <div className="stock-overview">
        <div>
          <span>Produtos cadastrados</span>
          <strong>{data.products?.length ?? 0}</strong>
        </div>
        <div className={low ? "stock-warning" : "stock-ok"}>
          <span>Precisam de reposição</span>
          <strong>{low}</strong>
        </div>
        <div>
          <span>Valor em custo</span>
          <strong>
            {money((data.products ?? []).reduce((sum, p) => sum + p.cost * p.quantity, 0))}
          </strong>
        </div>
      </div>
      {restockSuggestions.length > 0 && (
        <Panel
          title="Sugestões de reposição"
          subtitle="Estimativa com base nas saídas registradas nos últimos 30 dias."
        >
          <div className="restock-list">
            {restockSuggestions.map(({ product, consumed, averageDaily, daysLeft, suggested }) => (
              <article className="restock-row" key={product.id}>
                <div>
                  <strong>{product.name}</strong>
                  <p>
                    {product.quantity} em estoque · mínimo {product.minimum} · média de uso{" "}
                    {averageDaily.toFixed(1)}/dia
                  </p>
                </div>
                <div className="restock-meta">
                  <span>
                    {daysLeft === null ? "Sem histórico" : `${Math.floor(daysLeft)} dias estimados`}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPurchaseProduct(product.id);
                      setPurchaseQuantity(String(suggested));
                      setPurchaseCost(String(product.cost));
                      document
                        .getElementById("purchase-panel")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Repor {suggested}
                  </Button>
                </div>
                {consumed === 0 && (
                  <span className="text-xs text-muted-foreground">
                    Sugestão baseada no estoque mínimo.
                  </span>
                )}
              </article>
            ))}
          </div>
        </Panel>
      )}
      <Panel
        title="Produtos"
        subtitle="Cadastre itens e registre entradas ou saídas."
        action={
          <label className="stock-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar produto"
            />
          </label>
        }
      >
        <div className="table-wrap">
          <table className="data-table stock-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Categoria</th>
                <th>Estoque</th>
                <th>Mínimo</th>
                <th>Custo</th>
                <th>Venda</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="font-medium">{p.name}</td>
                  <td>{p.category}</td>
                  <td className="font-semibold">{p.quantity}</td>
                  <td>{p.minimum}</td>
                  <td>{money(p.cost)}</td>
                  <td>{money(p.price)}</td>
                  <td>
                    {p.quantity <= p.minimum ? (
                      <span className="stock-pill low">
                        <TriangleAlert size={13} /> Repor
                      </span>
                    ) : (
                      <span className="stock-pill good">Disponível</span>
                    )}
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMovement({ id: p.id, type: "entrada" });
                          setAmount("1");
                        }}
                      >
                        <ArrowDownToLine /> Entrada
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!p.quantity}
                        onClick={() => {
                          setMovement({ id: p.id, type: "saida" });
                          setAmount("1");
                        }}
                      >
                        <ArrowUpFromLine /> Saída
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!products.length && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Cadastrar produto" subtitle="Informe o saldo atual e os valores praticados.">
        <form className="stock-form" onSubmit={submit}>
          <label>
            Nome do produto
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Máscara hidratante"
            />
          </label>
          <label>
            Categoria
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Cabelo, unhas…"
            />
          </label>
          <label>
            Estoque inicial
            <input
              type="number"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          <label>
            Estoque mínimo
            <input
              type="number"
              min="0"
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
          </label>
          <label>
            Custo unitário
            <input
              type="number"
              min="0"
              step="0.01"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </label>
          <label>
            Preço de venda
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <Button type="submit">
            <PackagePlus /> Cadastrar produto
          </Button>
        </form>
      </Panel>
      <div className="supplier-purchase-grid" id="purchase-panel">
        <Panel title="Fornecedores" subtitle={`${data.suppliers?.length ?? 0} cadastrados`}>
          <form className="supplier-form" onSubmit={saveSupplier}>
            <label>
              Nome da empresa
              <input
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Nome do fornecedor"
              />
            </label>
            <label>
              Telefone
              <input
                type="tel"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="(11) 90000-0000"
              />
            </label>
            <label>
              E-mail
              <input
                type="email"
                value={supplierEmail}
                onChange={(e) => setSupplierEmail(e.target.value)}
                placeholder="compras@fornecedor.com"
              />
            </label>
            <Button type="submit">
              <Truck /> Cadastrar
            </Button>
          </form>
          <div className="supplier-list">
            {(data.suppliers ?? []).map((supplier) => (
              <div key={supplier.id}>
                <strong>{supplier.name}</strong>
                <span>{supplier.phone || supplier.email || "Sem contato cadastrado"}</span>
              </div>
            ))}
            {!data.suppliers?.length && <p>Cadastre um fornecedor para vincular as compras.</p>}
          </div>
        </Panel>
        <Panel
          title="Registrar compra"
          subtitle="A compra atualiza o estoque médio e lança a despesa no financeiro."
        >
          <form className="purchase-form" onSubmit={recordPurchase}>
            <label>
              Fornecedor
              <select
                required
                className="form-select"
                value={purchaseSupplier}
                onChange={(e) => setPurchaseSupplier(e.target.value)}
              >
                <option value="">Selecione</option>
                {(data.suppliers ?? []).map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Produto
              <select
                required
                className="form-select"
                value={purchaseProduct}
                onChange={(e) => {
                  setPurchaseProduct(e.target.value);
                  const product = data.products.find((item) => item.id === e.target.value);
                  if (product) setPurchaseCost(String(product.cost));
                }}
              >
                <option value="">Selecione</option>
                {data.products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantidade
              <input
                required
                type="number"
                min="1"
                step="1"
                value={purchaseQuantity}
                onChange={(e) => setPurchaseQuantity(e.target.value)}
              />
            </label>
            <label>
              Custo unitário
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={purchaseCost}
                onChange={(e) => setPurchaseCost(e.target.value)}
                placeholder="0,00"
              />
            </label>
            <label>
              Pagamento
              <select
                className="form-select"
                value={purchasePayment}
                onChange={(e) => setPurchasePayment(e.target.value)}
              >
                {[
                  "Pix",
                  "Dinheiro",
                  "Cartão de crédito",
                  "Cartão de débito",
                  "Transferência",
                  "Boleto",
                ].map((method) => (
                  <option key={method}>{method}</option>
                ))}
              </select>
            </label>
            <div className="purchase-total">
              <span>Total da compra</span>
              <strong>
                {money(Math.max(0, Number(purchaseCost)) * Math.max(1, Number(purchaseQuantity)))}
              </strong>
            </div>
            <Button type="submit" disabled={!data.products.length || !data.suppliers?.length}>
              <ReceiptText /> Registrar compra
            </Button>
          </form>
        </Panel>
      </div>
      {(data.purchases ?? []).length > 0 && (
        <Panel title="Compras recentes" subtitle="Histórico de aquisições de produtos.">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Fornecedor</th>
                  <th>Produto</th>
                  <th>Quantidade</th>
                  <th>Custo unitário</th>
                  <th>Total</th>
                  <th>Pagamento</th>
                </tr>
              </thead>
              <tbody>
                {data.purchases.slice(0, 10).map((purchase) => (
                  <tr key={purchase.id}>
                    <td>{purchase.date}</td>
                    <td>
                      {data.suppliers.find((s) => s.id === purchase.supplierId)?.name ??
                        "Fornecedor"}
                    </td>
                    <td>
                      {data.products.find((p) => p.id === purchase.productId)?.name ?? "Produto"}
                    </td>
                    <td>{purchase.quantity}</td>
                    <td>{money(purchase.unitCost)}</td>
                    <td>{money(purchase.total)}</td>
                    <td>{purchase.payment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {(data.stockMovements ?? []).length > 0 && (
        <Panel title="Movimentações recentes" subtitle="Últimas entradas e saídas registradas.">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Produto</th>
                  <th>Movimento</th>
                  <th>Quantidade</th>
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {(data.stockMovements ?? []).slice(0, 8).map((m) => (
                  <tr key={m.id}>
                    <td>{m.date}</td>
                    <td>
                      {data.products.find((p) => p.id === m.productId)?.name ?? "Produto removido"}
                    </td>
                    <td>{m.type === "entrada" ? "Entrada" : "Saída"}</td>
                    <td>{m.quantity}</td>
                    <td>{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {movement && (
        <div
          className="stock-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMovement(null);
          }}
        >
          <form className="stock-modal" onSubmit={saveMovement}>
            <h2>{movement.type === "entrada" ? "Registrar entrada" : "Registrar saída"}</h2>
            <p>{data.products.find((p) => p.id === movement.id)?.name}</p>
            <label>
              Quantidade
              <input
                autoFocus
                type="number"
                min="1"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <div>
              <Button type="button" variant="outline" onClick={() => setMovement(null)}>
                Cancelar
              </Button>
              <Button type="submit">Salvar movimento</Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
