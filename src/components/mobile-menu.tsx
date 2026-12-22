"use client";

import { calculateLineTotalCents, formatCurrencyCents } from "@/core/pricing";
import type {
  MenuItemDto,
  ModifierOption,
  OrderDto,
  OrderType,
  RestaurantDto,
} from "@/core/types";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  Globe,
  MessageCircle,
  Minus,
  Moon,
  Plus,
  ShoppingBag,
  Sun,
  Utensils,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useUiStore } from "./ui-store";

interface CartLine {
  key: string;
  item: MenuItemDto;
  modifiers: ModifierOption[];
  quantity: number;
}

interface MobileMenuProps {
  restaurant: RestaurantDto;
  initialItems: MenuItemDto[];
  initialTable: string | null;
}

const COPY = {
  es: {
    backKds: "Panel KDS",
    all: "Todos",
    tableBadge: "Mesa",
    soldOut: "Agotado",
    customize: "Personalizar",
    add: "Agregar",
    viewCart: "Ver Pedido",
    cartTitle: "Tu Pedido",
    orderToTable: "Pedir a la Mesa",
    orderWhatsApp: "Pedir por WhatsApp",
    pickup: "Recoger (Pickup)",
    delivery: "Domicilio (Delivery)",
    tableNumber: "Número de Mesa",
    yourName: "Tu nombre",
    yourPhone: "WhatsApp / Teléfono",
    notes: "Notas para cocina (opcional)",
    notesPlaceholder: "Ej. sin picante, servilletas extra...",
    submitTable: "Enviar directo a Cocina",
    submitWhatsApp: "Confirmar y Abrir WhatsApp",
    submitting: "Enviando pedido...",
    confirmedTitle: "¡Pedido recibido en cocina!",
    confirmedSub: "Tu orden ya aparece en el Kitchen Display en vivo.",
    openWhatsAppCta: "Enviar resumen por WhatsApp",
    newOrder: "Hacer otro pedido",
    total: "Total",
    zeroCommission: "0% comisiones · directo al restaurante",
  },
  en: {
    backKds: "KDS Panel",
    all: "All",
    tableBadge: "Table",
    soldOut: "Sold Out",
    customize: "Customize",
    add: "Add",
    viewCart: "View Order",
    cartTitle: "Your Order",
    orderToTable: "Order to Table",
    orderWhatsApp: "Order via WhatsApp",
    pickup: "Pickup",
    delivery: "Delivery",
    tableNumber: "Table Number",
    yourName: "Your name",
    yourPhone: "WhatsApp / Phone",
    notes: "Kitchen notes (optional)",
    notesPlaceholder: "e.g. no onions, extra napkins...",
    submitTable: "Send Straight to Kitchen",
    submitWhatsApp: "Confirm & Open WhatsApp",
    submitting: "Submitting order...",
    confirmedTitle: "Order sent to the kitchen!",
    confirmedSub: "Your ticket is now live on the Kitchen Display.",
    openWhatsAppCta: "Send summary via WhatsApp",
    newOrder: "Start another order",
    total: "Total",
    zeroCommission: "0% commission · direct to restaurant",
  },
} as const;

export function MobileMenu({
  restaurant,
  initialItems,
  initialTable,
}: MobileMenuProps) {
  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const t = COPY[locale];
  const numberLocale = locale === "es" ? "es-MX" : "en-US";

  const [items, setItems] = useState<MenuItemDto[]>(initialItems);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [selectedModsByItem, setSelectedModsByItem] = useState<
    Record<string, string[]>
  >({});
  const [cart, setCart] = useState<CartLine[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [channelMode, setChannelMode] = useState<"table" | "whatsapp">(
    initialTable ? "table" : "whatsapp",
  );
  const [whatsappType, setWhatsappType] = useState<"pickup" | "delivery">(
    "pickup",
  );
  const [tableNumber, setTableNumber] = useState<string>(initialTable ?? "4");
  const [customerName, setCustomerName] = useState<string>(
    initialTable ? `Mesa ${initialTable}` : "",
  );
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    order: OrderDto;
    whatsappUrl: string | null;
  } | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(items.map((i) => i.category))),
    [items],
  );

  const filteredItems = useMemo(
    () =>
      selectedCategory === "ALL"
        ? items
        : items.filter((i) => i.category === selectedCategory),
    [items, selectedCategory],
  );

  const cartStats = useMemo(() => {
    let count = 0;
    let totalCents = 0;
    for (const line of cart) {
      count += line.quantity;
      totalCents += calculateLineTotalCents(
        line.item.priceCents,
        line.modifiers,
        line.quantity,
      );
    }
    return { count, totalCents };
  }, [cart]);

  const toggleModifier = (itemId: string, modId: string) => {
    setSelectedModsByItem((prev) => {
      const current = prev[itemId] ?? [];
      const next = current.includes(modId)
        ? current.filter((id) => id !== modId)
        : [...current, modId];
      return { ...prev, [itemId]: next };
    });
  };

  const addToCart = (item: MenuItemDto) => {
    if (!item.isAvailable) return;
    const modIds = [...(selectedModsByItem[item.id] ?? [])].sort();
    const chosenMods = item.modifiers.filter((m) => modIds.includes(m.id));
    const key = `${item.id}::${modIds.join(",")}`;

    setCart((prev) => {
      const hit = prev.find((line) => line.key === key);
      if (hit) {
        return prev.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...prev, { key, item, modifiers: chosenMods, quantity: 1 }];
    });
    setExpandedItemId(null);
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.key === key
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const refreshMenu = async () => {
    try {
      const res = await fetch(`/api/menu?slug=${restaurant.slug}`);
      if (res.ok) {
        const data = (await res.json()) as { items: MenuItemDto[] };
        setItems(data.items);
      }
    } catch {
      // Non-blocking refresh.
    }
  };

  const submitOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cart.length === 0) return;

    setSubmitting(true);
    setErrorMessage(null);
    const orderType: OrderType =
      channelMode === "table" ? "table" : whatsappType;

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug: restaurant.slug,
          orderType,
          tableNumber: orderType === "table" ? tableNumber.trim() : null,
          customerName:
            customerName.trim() ||
            (orderType === "table" ? `Mesa ${tableNumber}` : "Cliente QR"),
          customerPhone: customerPhone.trim(),
          notes: notes.trim(),
          items: cart.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
            modifierIds: line.modifiers.map((m) => m.id),
          })),
        }),
      });

      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as {
          detail?: string;
          code?: string;
        };
        if (res.status === 409) {
          await refreshMenu();
        }
        throw new Error(
          problem.detail ?? "No se pudo completar el pedido. Intenta de nuevo.",
        );
      }

      const data = (await res.json()) as {
        order: OrderDto;
        whatsappUrl: string | null;
      };
      setConfirmed({
        order: data.order,
        whatsappUrl: channelMode === "whatsapp" ? data.whatsappUrl : null,
      });
      setCart([]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Error enviando pedido",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 pb-28 text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100">
      {/* Mobile-first Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur-md dark:border-zinc-800 dark:bg-[#09090b]/90">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold leading-tight">
                  {restaurant.name}
                </h1>
                {initialTable ? (
                  <span
                    data-testid="table-badge"
                    className="rounded-full bg-orange-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-orange-600 dark:text-orange-400"
                  >
                    {t.tableBadge} #{initialTable}
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t.zeroCommission}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/demo"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.backKds}
            </Link>
            <button
              type="button"
              onClick={toggleLocale}
              aria-label="Cambiar idioma"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2 text-xs font-semibold dark:border-zinc-800"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 pb-3">
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
              selectedCategory === "ALL"
                ? "bg-orange-500 text-white"
                : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {t.all}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                selectedCategory === cat
                  ? "bg-orange-500 text-white"
                  : "bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      {/* Dish List */}
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-5">
        {filteredItems.map((item) => {
          const isExpanded = expandedItemId === item.id;
          const activeModIds = selectedModsByItem[item.id] ?? [];
          const activeMods = item.modifiers.filter((m) =>
            activeModIds.includes(m.id),
          );
          const previewPrice = calculateLineTotalCents(
            item.priceCents,
            activeMods,
            1,
          );

          return (
            <article
              key={item.id}
              data-testid={`menu-item-${item.id}`}
              className={`rounded-2xl border p-4 transition ${
                item.isAvailable
                  ? "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                  : "border-zinc-200/70 bg-zinc-100/70 opacity-65 dark:border-zinc-800/60 dark:bg-zinc-950/40"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold sm:text-base">
                      {item.name}
                    </h2>
                    {!item.isAvailable ? (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {t.soldOut}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.description}
                  </p>
                  <div className="mt-2.5 flex items-center gap-3 text-xs">
                    <span className="font-mono text-sm font-bold text-orange-600 tabular-nums dark:text-orange-400">
                      {formatCurrencyCents(
                        previewPrice,
                        restaurant.currency,
                        numberLocale,
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {item.prepMinutes} min
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5">
                  <button
                    type="button"
                    disabled={!item.isAvailable}
                    onClick={() => addToCart(item)}
                    data-testid={`add-item-${item.id}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-zinc-400 dark:disabled:bg-zinc-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.add}
                  </button>
                  {item.isAvailable && item.modifiers.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedItemId(isExpanded ? null : item.id)
                      }
                      className="text-[11px] font-medium text-zinc-500 underline underline-offset-2 hover:text-orange-500"
                    >
                      {t.customize} ({item.modifiers.length})
                    </button>
                  ) : null}
                </div>
              </div>

              {isExpanded && item.modifiers.length > 0 ? (
                <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  {item.modifiers.map((mod) => {
                    const checked = activeModIds.includes(mod.id);
                    return (
                      <label
                        key={mod.id}
                        className="flex cursor-pointer items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-xs dark:bg-zinc-900"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModifier(item.id, mod.id)}
                            className="h-4 w-4 rounded border-zinc-300 accent-orange-500"
                          />
                          <span>{mod.name}</span>
                        </span>
                        <span className="font-mono text-zinc-500 tabular-nums">
                          {mod.priceCents > 0
                            ? `+${formatCurrencyCents(mod.priceCents, restaurant.currency, numberLocale)}`
                            : "$0.00"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </article>
          );
        })}
      </main>

      {/* Sticky Bottom Cart CTA */}
      {cartStats.count > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 p-3 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="mx-auto max-w-2xl">
            <button
              type="button"
              onClick={() => {
                setConfirmed(null);
                setErrorMessage(null);
                setDrawerOpen(true);
              }}
              data-testid="open-cart-btn"
              className="flex w-full items-center justify-between rounded-2xl bg-orange-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/25 transition hover:bg-orange-600"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" />
                {t.viewCart} ({cartStats.count})
              </span>
              <span className="font-mono tabular-nums">
                {formatCurrencyCents(
                  cartStats.totalCents,
                  restaurant.currency,
                  numberLocale,
                )}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Checkout Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 className="text-base font-bold">{t.cartTitle}</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar carrito"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {confirmed ? (
              <div
                className="space-y-4 py-6 text-center"
                data-testid="order-confirmed"
              >
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
                <div>
                  <h3 className="text-lg font-bold">{t.confirmedTitle}</h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {t.confirmedSub}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="font-mono text-xl font-extrabold text-orange-500">
                    {confirmed.order.orderCode}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
                    {t.total}:{" "}
                    {formatCurrencyCents(
                      confirmed.order.totalCents,
                      restaurant.currency,
                      numberLocale,
                    )}
                  </p>
                </div>
                {confirmed.whatsappUrl ? (
                  <a
                    href={confirmed.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-500"
                  >
                    <MessageCircle className="h-4 w-4" />
                    {t.openWhatsAppCta}
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setConfirmed(null);
                    setDrawerOpen(false);
                  }}
                  className="w-full rounded-xl border border-zinc-200 py-2.5 text-xs font-semibold dark:border-zinc-800"
                >
                  {t.newOrder}
                </button>
              </div>
            ) : (
              <form onSubmit={submitOrder} className="mt-4 space-y-4">
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {cart.map((line) => (
                    <li
                      key={line.key}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{line.item.name}</p>
                        {line.modifiers.length > 0 ? (
                          <p className="text-[11px] text-orange-600 dark:text-orange-400">
                            {line.modifiers.map((m) => m.name).join(" · ")}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.key, -1)}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-mono font-bold">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(line.key, 1)}
                          className="flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Mode Switch: Table vs WhatsApp */}
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => setChannelMode("table")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                      channelMode === "table"
                        ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-500"
                    }`}
                  >
                    <Utensils className="h-3.5 w-3.5" />
                    {t.orderToTable}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannelMode("whatsapp")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                      channelMode === "whatsapp"
                        ? "bg-white text-emerald-700 shadow-sm dark:bg-zinc-800 dark:text-emerald-400"
                        : "text-zinc-500"
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    {t.orderWhatsApp}
                  </button>
                </div>

                {channelMode === "table" ? (
                  <div>
                    <label
                      htmlFor="table-num"
                      className="block text-xs font-semibold"
                    >
                      {t.tableNumber}
                    </label>
                    <input
                      id="table-num"
                      type="text"
                      required
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {(["pickup", "delivery"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setWhatsappType(mode)}
                          className={`rounded-xl border py-2 text-xs font-semibold ${
                            whatsappType === mode
                              ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "border-zinc-200 dark:border-zinc-800"
                          }`}
                        >
                          {mode === "pickup" ? t.pickup : t.delivery}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label
                        htmlFor="cust-phone"
                        className="block text-xs font-semibold"
                      >
                        {t.yourPhone}
                      </label>
                      <input
                        id="cust-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+52 55 1234 5678"
                        className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cust-name"
                    className="block text-xs font-semibold"
                  >
                    {t.yourName}
                  </label>
                  <input
                    id="cust-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Sofía"
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                  />
                </div>

                <div>
                  <label
                    htmlFor="order-notes"
                    className="block text-xs font-semibold"
                  >
                    {t.notes}
                  </label>
                  <input
                    id="order-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.notesPlaceholder}
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                  />
                </div>

                {errorMessage ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {errorMessage}
                  </p>
                ) : null}

                <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <span className="text-sm font-semibold">{t.total}</span>
                  <span className="font-mono text-lg font-bold tabular-nums">
                    {formatCurrencyCents(
                      cartStats.totalCents,
                      restaurant.currency,
                      numberLocale,
                    )}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || cart.length === 0}
                  data-testid="submit-order-btn"
                  className={`w-full rounded-xl py-3 text-sm font-bold text-white transition disabled:opacity-60 ${
                    channelMode === "whatsapp"
                      ? "bg-emerald-600 hover:bg-emerald-500"
                      : "bg-orange-500 hover:bg-orange-600"
                  }`}
                >
                  {submitting
                    ? t.submitting
                    : channelMode === "whatsapp"
                      ? t.submitWhatsApp
                      : t.submitTable}
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
