import { useEffect, useMemo, useState } from "react";

type OrderStatus = "pending" | "preparing" | "ready" | "delivered";
type MenuItem = { id: string; name: string; category: string; description: string; priceMinor: number; available: boolean };
type RestaurantTable = { id: string; label: string; enabled: boolean };
type OrderLine = { itemId: string; name: string; priceMinor: number; quantity: number };
type RestaurantOrder = { id: string; tableId: string; tableLabel: string; items: OrderLine[]; notes: string; status: OrderStatus; createdAt: number; updatedAt: number };
type RestaurantData = { name: string; currency: string; menu: MenuItem[]; tables: RestaurantTable[]; orders: RestaurantOrder[] };

const STORAGE_KEY = "hbg_qr_restaurant_mvp_v1";
const DEFAULT_DATA: RestaurantData = {
  name: "Mi restaurante",
  currency: "MXN",
  menu: [
    { id: "dish-tacos", name: "Tacos de la casa", category: "Platillos", description: "Orden de tres tacos.", priceMinor: 8900, available: true },
    { id: "dish-agua", name: "Agua fresca", category: "Bebidas", description: "Vaso de agua del día.", priceMinor: 3500, available: true },
    { id: "dish-postre", name: "Postre del día", category: "Postres", description: "Pregunta por la opción disponible.", priceMinor: 6500, available: true },
  ],
  tables: Array.from({ length: 8 }, (_, index) => ({ id: `t${index + 1}`, label: `Mesa ${index + 1}`, enabled: true })),
  orders: [],
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
function readRestaurant(): RestaurantData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const value = JSON.parse(raw) as Partial<RestaurantData>;
    if (!Array.isArray(value.menu) || !Array.isArray(value.tables) || !Array.isArray(value.orders)) return DEFAULT_DATA;
    return {
      name: typeof value.name === "string" ? value.name.slice(0, 80) : DEFAULT_DATA.name,
      currency: typeof value.currency === "string" ? value.currency : "MXN",
      menu: value.menu.filter((item): item is MenuItem => Boolean(item && typeof item.id === "string" && typeof item.name === "string" && Number.isInteger(item.priceMinor))),
      tables: value.tables.filter((table): table is RestaurantTable => Boolean(table && typeof table.id === "string" && typeof table.label === "string")),
      orders: value.orders.filter((order): order is RestaurantOrder => Boolean(order && typeof order.id === "string" && Array.isArray(order.items) && ["pending", "preparing", "ready", "delivered"].includes(order.status))),
    };
  } catch { return DEFAULT_DATA; }
}
function money(minor: number, currency: string): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency, maximumFractionDigits: 2 }).format(minor / 100);
}
function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "short", timeStyle: "short" }).format(timestamp);
}

/* Small self-contained QR encoder: Model 2, version 5-L, byte mode, one RS block. */
function gfMultiply(x: number, y: number): number {
  let result = 0;
  for (let bit = 7; bit >= 0; bit--) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    if ((y >>> bit) & 1) result ^= x;
  }
  return result;
}
function reedSolomon(data: number[], degree: number): number[] {
  let generator = [1];
  let alpha = 1;
  for (let i = 0; i < degree; i++) {
    const next = Array(generator.length + 1).fill(0) as number[];
    for (let j = 0; j < generator.length; j++) {
      next[j] ^= generator[j];
      next[j + 1] ^= gfMultiply(generator[j], alpha);
    }
    generator = next;
    alpha = gfMultiply(alpha, 2);
  }
  const remainder = [...data, ...Array(degree).fill(0)] as number[];
  for (let i = 0; i < data.length; i++) {
    const factor = remainder[i];
    if (!factor) continue;
    for (let j = 0; j < generator.length; j++) remainder[i + j] ^= gfMultiply(generator[j], factor);
  }
  return remainder.slice(data.length);
}
function qrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  if (bytes.length > 106) throw new Error("El enlace es demasiado largo para el QR local (máximo 106 bytes).");
  const bits: number[] = [];
  const append = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  append(0b0100, 4);
  append(bytes.length, 8);
  bytes.forEach((byte) => append(byte, 8));
  for (let i = 0; i < Math.min(4, 108 * 8 - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0; data.length < 108; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);
  const codewords = [...data, ...reedSolomon(data, 26)];
  const size = 37;
  const matrix = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const reserved = Array.from({ length: size }, () => Array(size).fill(false) as boolean[]);
  const set = (row: number, col: number, dark: boolean) => {
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    matrix[row][col] = dark; reserved[row][col] = true;
  };
  const finder = (top: number, left: number) => {
    for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) {
      const distance = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
      set(top + dy, left + dx, distance <= 1 || distance === 3);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    set(30 + dy, 30 + dx, distance === 2 || distance === 0);
  }
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) set(6, i, i % 2 === 0);
    if (!reserved[i][6]) set(i, 6, i % 2 === 0);
  }
  // Reserve both format-information copies and the fixed dark module.
  for (let i = 0; i <= 5; i++) set(i, 8, false);
  set(7, 8, false); set(8, 8, false); set(8, 7, false);
  for (let i = 9; i < 15; i++) set(8, 14 - i, false);
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, false);
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, false);
  set(size - 8, 8, true);
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < size; vertical++) {
      const row = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset++) {
        const col = right - offset;
        if (reserved[row][col]) continue;
        const value = bitIndex < codewords.length * 8
          ? ((codewords[Math.floor(bitIndex / 8)] >>> (7 - (bitIndex % 8))) & 1) === 1
          : false;
        matrix[row][col] = value !== ((row + col) % 2 === 0);
        bitIndex++;
      }
    }
    upward = !upward;
  }
  const formatData = (1 << 3) | 0; // Error correction L, mask pattern 0.
  let remainder = formatData << 10;
  for (let bit = 14; bit >= 10; bit--) if ((remainder >>> bit) & 1) remainder ^= 0x537 << (bit - 10);
  const format = ((formatData << 10) | remainder) ^ 0x5412;
  const formatBit = (i: number) => ((format >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) matrix[i][8] = formatBit(i);
  matrix[7][8] = formatBit(6); matrix[8][8] = formatBit(7); matrix[8][7] = formatBit(8);
  for (let i = 9; i < 15; i++) matrix[8][14 - i] = formatBit(i);
  for (let i = 0; i < 8; i++) matrix[8][size - 1 - i] = formatBit(i);
  for (let i = 8; i < 15; i++) matrix[size - 15 + i][8] = formatBit(i);
  matrix[size - 8][8] = true;
  return matrix;
}
function QRCode({ value }: { value: string }) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  const size = matrix.length;
  const path = matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : [])).join("");
  return <svg className="hbg-qr-code" viewBox={`0 0 ${size + 8} ${size + 8}`} role="img" aria-label="Código QR local de mesa"><rect width={size + 8} height={size + 8} fill="#fff"/><path d={path} fill="#07111e"/></svg>;
}

export function QRRestaurantModule() {
  const [data, setData] = useState<RestaurantData>(readRestaurant);
  const [tab, setTab] = useState<"menu" | "tables" | "orders" | "kitchen">("menu");
  const [selectedTable, setSelectedTable] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderNotes, setOrderNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState("Platillos");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPrice, setItemPrice] = useState("0");
  const [tableLabel, setTableLabel] = useState("");
  const [notice, setNotice] = useState("");
  const [qrTable, setQrTable] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState(data.name);
  const [qrError, setQrError] = useState("");
  const [qrParam] = useState(() => new URLSearchParams(window.location.search).get("hbgqr") ?? "");
  const guestTable = qrParam ? data.tables.find((table) => table.id === qrParam.split(".").at(-1)) : undefined;

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch { setNotice("No se pudo guardar: almacenamiento local no disponible o lleno."); }
  }, [data]);

  useEffect(() => {
    if (guestTable) { setSelectedTable(guestTable.id); setTab("menu"); }
  }, [guestTable?.id]);

  const enabledTables = data.tables.filter((table) => table.enabled);
  const categories = useMemo(() => Array.from(new Set(data.menu.map((item) => item.category))).sort(), [data.menu]);
  const cartLines = data.menu.filter((item) => cart[item.id] > 0).map((item) => ({ ...item, quantity: cart[item.id] }));
  const cartTotal = cartLines.reduce((sum, item) => sum + item.priceMinor * item.quantity, 0);
  const activeOrders = data.orders.filter((order) => order.status !== "delivered");
  const statusLabel: Record<OrderStatus, string> = { pending: "Pendiente", preparing: "Preparando", ready: "Listo", delivered: "Entregado" };

  const resetItemForm = () => { setEditingId(null); setItemName(""); setItemCategory("Platillos"); setItemDescription(""); setItemPrice("0"); };
  const saveMenuItem = (event: React.FormEvent) => {
    event.preventDefault();
    const name = itemName.trim().slice(0, 80);
    const category = itemCategory.trim().slice(0, 40);
    const price = Number(itemPrice);
    if (!name || !category || !Number.isFinite(price) || price < 0 || price > 999999) { setNotice("Revisa nombre, categoría y precio."); return; }
    const next: MenuItem = { id: editingId ?? makeId("dish"), name, category, description: itemDescription.trim().slice(0, 180), priceMinor: Math.round(price * 100), available: data.menu.find((item) => item.id === editingId)?.available ?? true };
    setData((current) => ({ ...current, menu: editingId ? current.menu.map((item) => item.id === editingId ? next : item) : [...current.menu, next] }));
    resetItemForm(); setNotice("Plato guardado en este dispositivo.");
  };
  const startEdit = (item: MenuItem) => { setEditingId(item.id); setItemName(item.name); setItemCategory(item.category); setItemDescription(item.description); setItemPrice((item.priceMinor / 100).toFixed(2)); };
  const addTable = (event: React.FormEvent) => {
    event.preventDefault(); const label = tableLabel.trim().slice(0, 40);
    if (!label) return;
    setData((current) => ({ ...current, tables: [...current.tables, { id: makeId("table"), label, enabled: true }] }));
    setTableLabel(""); setNotice("Mesa añadida.");
  };
  const submitOrder = () => {
    if (!selectedTable || cartLines.length === 0) { setNotice("Elige una mesa y al menos un plato."); return; }
    const table = data.tables.find((entry) => entry.id === selectedTable);
    if (!table || !table.enabled) { setNotice("La mesa seleccionada no está disponible."); return; }
    const order: RestaurantOrder = {
      id: makeId("order"), tableId: table.id, tableLabel: table.label,
      items: cartLines.map((item) => ({ itemId: item.id, name: item.name, priceMinor: item.priceMinor, quantity: item.quantity })),
      notes: orderNotes.trim().slice(0, 240), status: "pending", createdAt: Date.now(), updatedAt: Date.now(),
    };
    setData((current) => ({ ...current, orders: [order, ...current.orders] }));
    setCart({}); setOrderNotes(""); setNotice(`Pedido ${order.id.slice(-7)} enviado a cocina.`); setTab("orders");
  };
  const updateStatus = (orderId: string, status: OrderStatus) => setData((current) => ({
    ...current, orders: current.orders.map((order) => order.id === orderId ? { ...order, status, updatedAt: Date.now() } : order),
  }));
  const qrUrl = (tableId: string) => `${window.location.origin}${window.location.pathname}?hbgqr=${encodeURIComponent(`r1.${tableId}`)}`;
  const openQr = (tableId: string) => { setQrError(""); setQrTable(tableId); try { qrMatrix(qrUrl(tableId)); } catch (error) { setQrError(error instanceof Error ? error.message : "No se pudo generar el QR."); } };

  return <section className="hbg-qr-restaurant">
    <header className="hbg-qr-header"><div><span className="hbg-qr-kicker">UNIVERSO HBG · T7</span><h1>QR RESTAURANT</h1><p>Menú, mesas y pedidos locales. Los datos permanecen en este dispositivo.</p></div><span className="hbg-qr-local-badge">● LOCAL</span></header>
    <div className="hbg-qr-restaurant-name"><label>Nombre del restaurante<input value={restaurantName} maxLength={80} onChange={(event) => setRestaurantName(event.target.value)} onBlur={() => setData((current) => ({ ...current, name: restaurantName.trim() || "Mi restaurante" }))}/></label><small>Sin pagos ni sincronización remota.</small></div>
    <nav className="hbg-qr-tabs" aria-label="Secciones QR Restaurant">
      {([["menu","Carta"],["tables","Mesas"],["orders","Pedidos"],["kitchen","Cocina / Caja"]] as const).map(([id,label]) => <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}{id === "orders" && activeOrders.length > 0 ? ` · ${activeOrders.length}` : ""}</button>)}
    </nav>
    {notice && <p className="hbg-qr-notice" role="status">{notice}</p>}
    {tab === "menu" && <>
      <div className="hbg-qr-columns">
        <section className="hbg-qr-panel"><div className="hbg-qr-panel-title"><h2>Carta</h2><span>{data.menu.length} platos</span></div>
          {categories.map((category) => <div className="hbg-qr-category" key={category}><h3>{category}</h3>{data.menu.filter((item) => item.category === category).map((item) => <article className="hbg-qr-menu-item" key={item.id}><div><strong>{item.name}</strong><p>{item.description}</p><small>{money(item.priceMinor, data.currency)}</small></div><div className="hbg-qr-menu-actions"><button type="button" onClick={() => setCart((current) => ({ ...current, [item.id]: (current[item.id] ?? 0) + 1 }))} disabled={!item.available}>Añadir</button><button type="button" className="quiet" onClick={() => startEdit(item)}>Editar</button><button type="button" className="quiet" onClick={() => setData((current) => ({ ...current, menu: current.menu.map((entry) => entry.id === item.id ? { ...entry, available: !entry.available } : entry) }))}>{item.available ? "Pausar" : "Activar"}</button></div></article>)}</div>)}
        </section>
        <section className="hbg-qr-panel"><div className="hbg-qr-panel-title"><h2>{editingId ? "Editar plato" : "Añadir plato"}</h2><span>Editor local</span></div>
          <form className="hbg-qr-form" onSubmit={saveMenuItem}><label>Nombre<input required maxLength={80} value={itemName} onChange={(event) => setItemName(event.target.value)} /></label><label>Categoría<input required maxLength={40} value={itemCategory} onChange={(event) => setItemCategory(event.target.value)} /></label><label>Descripción<input maxLength={180} value={itemDescription} onChange={(event) => setItemDescription(event.target.value)} /></label><label>Precio ({data.currency})<input required type="number" min="0" max="999999" step="0.01" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} /></label><div className="hbg-qr-form-actions"><button type="submit">Guardar plato</button>{editingId && <button type="button" className="quiet" onClick={resetItemForm}>Cancelar</button>}</div></form>
          {editingId && <button type="button" className="hbg-qr-danger" onClick={() => { setData((current) => ({ ...current, menu: current.menu.filter((item) => item.id !== editingId) })); resetItemForm(); }}>Eliminar plato</button>}
        </section>
      </div>
      <section className="hbg-qr-panel hbg-qr-order-panel"><div className="hbg-qr-panel-title"><h2>Pedido por mesa</h2><span>{cartLines.length} productos · {money(cartTotal, data.currency)}</span></div>
        <label>Mesa<select value={selectedTable} onChange={(event) => setSelectedTable(event.target.value)}><option value="">Selecciona mesa</option>{enabledTables.map((table) => <option key={table.id} value={table.id}>{table.label}</option>)}</select></label>
        {cartLines.map((item) => <div className="hbg-qr-cart-line" key={item.id}><span>{item.quantity} × {item.name}</span><strong>{money(item.priceMinor * item.quantity, data.currency)}</strong></div>)}
        <label>Nota para cocina<textarea rows={2} maxLength={240} value={orderNotes} onChange={(event) => setOrderNotes(event.target.value)} placeholder="Indicaciones opcionales"/></label>
        <button type="button" className="primary" onClick={submitOrder} disabled={cartLines.length === 0 || !selectedTable}>Enviar pedido local</button>
      </section>
    </>}
    {tab === "tables" && <section className="hbg-qr-panel"><div className="hbg-qr-panel-title"><h2>Mesas configuradas</h2><span>{enabledTables.length} activas</span></div><form className="hbg-qr-inline-form" onSubmit={addTable}><input value={tableLabel} onChange={(event) => setTableLabel(event.target.value)} placeholder="Nombre de mesa" maxLength={40}/><button type="submit">Añadir mesa</button></form><div className="hbg-qr-table-grid">{data.tables.map((table) => <article className="hbg-qr-table-card" key={table.id}><strong>{table.label}</strong><label className="hbg-qr-toggle"><input type="checkbox" checked={table.enabled} onChange={(event) => setData((current) => ({ ...current, tables: current.tables.map((entry) => entry.id === table.id ? { ...entry, enabled: event.target.checked } : entry) }))}/> Activa</label><button type="button" onClick={() => openQr(table.id)}>Mostrar QR local</button>{qrTable === table.id && <div className="hbg-qr-code-wrap">{!qrError && <QRCode value={qrUrl(table.id)}/>}<small>Escanea para abrir la carta con {table.label} seleccionada.</small><button type="button" className="quiet" onClick={() => setQrTable(null)}>Cerrar QR</button>{qrError && <small role="alert">{qrError}</small>}</div>}</article>)}</div></section>}
    {tab === "orders" && <section className="hbg-qr-panel"><div className="hbg-qr-panel-title"><h2>Pedidos</h2><span>{data.orders.length} registrados</span></div><OrderList orders={data.orders} currency={data.currency} statusLabel={statusLabel} onStatus={updateStatus}/></section>}
    {tab === "kitchen" && <section className="hbg-qr-panel"><div className="hbg-qr-panel-title"><h2>Cocina / Caja</h2><span>{activeOrders.length} abiertos</span></div><OrderList orders={activeOrders} currency={data.currency} statusLabel={statusLabel} onStatus={updateStatus} kitchen/></section>}
    {guestTable && <p className="hbg-qr-guest-note">Carta abierta desde QR: {guestTable.label}. El pedido se registra localmente en este mismo dispositivo.</p>}
    <footer className="hbg-qr-footer">MVP local · Sin pagos · Sin backend · Respaldo del navegador/dispositivo</footer>
  </section>;
}

function OrderList({ orders, currency, statusLabel, onStatus, kitchen = false }: { orders: RestaurantOrder[]; currency: string; statusLabel: Record<OrderStatus, string>; onStatus: (id: string, status: OrderStatus) => void; kitchen?: boolean }) {
  if (orders.length === 0) return <p className="hbg-qr-empty">Todavía no hay pedidos.</p>;
  const next: Record<OrderStatus, OrderStatus | null> = { pending: "preparing", preparing: "ready", ready: "delivered", delivered: null };
  return <div className="hbg-qr-order-list">{orders.map((order) => <article className={`hbg-qr-order-card status-${order.status}`} key={order.id}><header><div><strong>{order.tableLabel}</strong><small>{formatDate(order.createdAt)} · {order.id.slice(-7)}</small></div><span>{statusLabel[order.status]}</span></header><ul>{order.items.map((item, index) => <li key={`${item.itemId}-${index}`}><span>{item.quantity} × {item.name}</span><strong>{money(item.priceMinor * item.quantity, currency)}</strong></li>)}</ul>{order.notes && <p className="hbg-qr-order-notes">Nota: {order.notes}</p>}<footer><strong>{money(order.items.reduce((sum, item) => sum + item.priceMinor * item.quantity, 0), currency)}</strong>{next[order.status] && <button type="button" onClick={() => onStatus(order.id, next[order.status]!)}>{kitchen ? ({ pending: "Aceptar pedido", preparing: "Marcar listo", ready: "Entregar / cerrar" } as Record<string,string>)[order.status] : ({ pending: "Preparar", preparing: "Marcar listo", ready: "Entregar" } as Record<string,string>)[order.status]}</button>}</footer></article>)}</div>;
}
