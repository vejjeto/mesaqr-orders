"use client";

import { formatCurrencyCents } from "@/core/pricing";
import type {
  AnalyticsSummary,
  KdsEvent,
  MenuItemDto,
  OrderDto,
  OrderStatus,
  RestaurantDto,
} from "@/core/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  ChefHat,
  Clock,
  Download,
  ExternalLink,
  Flame,
  Globe,
  Moon,
  Plus,
  QrCode,
  Radio,
  Sparkles,
  Sun,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { type Locale, useUiStore } from "./ui-store";

type TabId = "kds" | "menu" | "analytics";

interface ControlCenterProps {
  initialRestaurant: RestaurantDto;
  initialMenu: MenuItemDto[];
  initialOrders: OrderDto[];
  initialAnalytics: AnalyticsSummary;
}

const COPY = {
  es: {
    subtitle: "Control Operativo · Cero Comisiones",
    openMobileMenu: "Menú Mesa #4",
    sseLive: "KDS SSE en vivo",
    sseReconnecting: "Reconectando SSE...",
    tabs: {
      kds: "Cocina en Vivo (KDS)",
      menu: "Menú y QRs por Mesa",
      analytics: "Analítica",
    },
    simulateOrder: "Simular Pedido de Mesa",
    simulating: "Enviando...",
    kdsHint:
      "Eventos Server-Sent Events (<100ms). Avanza tickets en 1 clic o simula una orden de mesa.",
    columns: {
      new: "Nuevos",
      preparing: "En Preparación",
      ready: "Listos",
    },
    actions: {
      start: "Empezar",
      ready: "Marcar Listo",
      delivered: "Entregado",
    },
    emptyCol: "Sin tickets en esta columna",
    tableLabel: "Mesa",
    available: "Disponible",
    soldOut: "Agotado",
    menuHeading: "Catálogo y Disponibilidad 1-Clic",
    menuSub:
      "Al marcar un platillo como agotado, el API rechaza nuevos pedidos con HTTP 409 en tiempo real.",
    qrHeading: "Generador de QR por Mesa",
    qrSub:
      "Selecciona una mesa para previsualizar, descargar su tarjeta SVG imprimible o probar el menú móvil.",
    downloadSvg: "Descargar SVG",
    openTableMenu: "Abrir Menú Mesa",
    kpis: {
      sales: "Ventas Registradas",
      avgTicket: "Ticket Promedio",
      activeKds: "Pedidos Activos KDS",
      saved: "Comisión Ahorrada (28%)",
    },
    savedSub: "vs. apps de delivery tradicionales",
    topDishesTitle: "Top Platillos por Ingresos",
    channelsTitle: "Desglose por Canal",
    units: "uds.",
    orders: "pedidos",
    channels: {
      table: "Mesa QR",
      pickup: "Pickup WhatsApp",
      delivery: "Delivery Directo",
    },
  },
  en: {
    subtitle: "Operations Hub · Zero Commission",
    openMobileMenu: "Table #4 Menu",
    sseLive: "KDS SSE Live",
    sseReconnecting: "Reconnecting SSE...",
    tabs: {
      kds: "Live Kitchen (KDS)",
      menu: "Menu & Table QRs",
      analytics: "Analytics",
    },
    simulateOrder: "Simulate Table Order",
    simulating: "Sending...",
    kdsHint:
      "Real-time Server-Sent Events (<100ms). Advance tickets in 1 click or simulate a table order.",
    columns: {
      new: "New",
      preparing: "Preparing",
      ready: "Ready",
    },
    actions: {
      start: "Start Prep",
      ready: "Mark Ready",
      delivered: "Delivered",
    },
    emptyCol: "No tickets in this column",
    tableLabel: "Table",
    available: "Available",
    soldOut: "Sold Out",
    menuHeading: "Menu Catalog & 1-Click Stock",
    menuSub:
      "Marking a dish Sold Out immediately blocks new orders with RFC 7807 HTTP 409.",
    qrHeading: "Printable Table QR Generator",
    qrSub:
      "Select a table to preview, download its branded SVG card, or open its mobile QR menu.",
    downloadSvg: "Download SVG",
    openTableMenu: "Open Table Menu",
    kpis: {
      sales: "Total Revenue",
      avgTicket: "Average Ticket",
      activeKds: "Active KDS Orders",
      saved: "Commission Saved (28%)",
    },
    savedSub: "vs. 3rd-party delivery marketplaces",
    topDishesTitle: "Top Dishes by Revenue",
    channelsTitle: "Channel Breakdown",
    units: "sold",
    orders: "orders",
    channels: {
      table: "Table QR",
      pickup: "WhatsApp Pickup",
      delivery: "Direct Delivery",
    },
  },
} as const;

const SIMULATED_GUESTS = [
  "Valentina",
  "Santiago",
  "Renata",
  "Sebastián",
  "Mariana",
  "Emilio",
];

function formatElapsed(createdAt: string, nowMs: number): string {
  const diffSec = Math.max(
    0,
    Math.floor((nowMs - new Date(createdAt).getTime()) / 1000),
  );
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getNextStatus(
  status: OrderStatus,
): { next: OrderStatus; labelKey: "start" | "ready" | "delivered" } | null {
  if (status === "new") return { next: "preparing", labelKey: "start" };
  if (status === "preparing") return { next: "ready", labelKey: "ready" };
  if (status === "ready") return { next: "delivered", labelKey: "delivered" };
  return null;
}

export function ControlCenter({
  initialRestaurant,
  initialMenu,
  initialOrders,
  initialAnalytics,
}: ControlCenterProps) {
  const queryClient = useQueryClient();
  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const t = COPY[locale];
  const numberLocale = locale === "es" ? "es-MX" : "en-US";

  const [activeTab, setActiveTab] = useState<TabId>("kds");
  const [selectedTable, setSelectedTable] = useState<number>(4);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [lastEventLabel, setLastEventLabel] = useState<string>("");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const menuQuery = useQuery({
    queryKey: ["menu", initialRestaurant.slug],
    queryFn: async () => {
      const res = await fetch(`/api/menu?slug=${initialRestaurant.slug}`);
      if (!res.ok) throw new Error("Failed to load menu");
      return (await res.json()) as {
        restaurant: RestaurantDto;
        items: MenuItemDto[];
      };
    },
    initialData: { restaurant: initialRestaurant, items: initialMenu },
  });

  const ordersQuery = useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const res = await fetch("/api/orders");
      if (!res.ok) throw new Error("Failed to load orders");
      const data = (await res.json()) as { orders: OrderDto[] };
      return data.orders;
    },
    initialData: initialOrders,
  });

  const analyticsQuery = useQuery({
    queryKey: ["analytics"],
    queryFn: async () => {
      const res = await fetch("/api/analytics");
      if (!res.ok) throw new Error("Failed to load analytics");
      return (await res.json()) as AnalyticsSummary;
    },
    initialData: initialAnalytics,
  });

  // Live 1s elapsed timer for KDS tickets.
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Real-time SSE connection to /api/kds/stream.
  useEffect(() => {
    const es = new EventSource("/api/kds/stream");

    const upsertOrder = (incoming: OrderDto) => {
      queryClient.setQueryData<OrderDto[]>(["orders"], (prev = []) => {
        const exists = prev.some((o) => o.id === incoming.id);
        if (exists) {
          return prev.map((o) => (o.id === incoming.id ? incoming : o));
        }
        return [incoming, ...prev];
      });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    };

    const handleConnected = () => setSseConnected(true);
    const handleCreated = (ev: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(ev.data) as KdsEvent;
        upsertOrder(payload.order);
        setLastEventLabel(`${payload.order.orderCode} · nuevo`);
      } catch {
        // Ignore malformed SSE payloads.
      }
    };
    const handleUpdated = (ev: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(ev.data) as KdsEvent;
        upsertOrder(payload.order);
        setLastEventLabel(
          `${payload.order.orderCode} → ${payload.order.status}`,
        );
      } catch {
        // Ignore malformed SSE payloads.
      }
    };

    es.addEventListener("connected", handleConnected);
    es.addEventListener("order:created", handleCreated);
    es.addEventListener("order:updated", handleUpdated);
    es.onerror = () => setSseConnected(false);

    return () => {
      es.removeEventListener("connected", handleConnected);
      es.removeEventListener("order:created", handleCreated);
      es.removeEventListener("order:updated", handleUpdated);
      es.close();
    };
  }, [queryClient]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3500);
  };

  const advanceStatusMutation = useMutation({
    mutationFn: async ({
      orderId,
      status,
    }: {
      orderId: string;
      status: OrderStatus;
    }) => {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string };
        throw new Error(err.detail ?? "No se pudo actualizar el estado");
      }
      return (await res.json()) as { order: OrderDto };
    },
    onSuccess: ({ order }) => {
      queryClient.setQueryData<OrderDto[]>(["orders"], (prev = []) =>
        prev.map((o) => (o.id === order.id ? order : o)),
      );
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
    onError: (err) => showToast(err.message),
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: async ({
      itemId,
      isAvailable,
    }: {
      itemId: string;
      isAvailable: boolean;
    }) => {
      const res = await fetch(`/api/menu/${itemId}/availability`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable }),
      });
      if (!res.ok) throw new Error("Failed to toggle availability");
      return (await res.json()) as { item: MenuItemDto };
    },
    onSuccess: ({ item }) => {
      queryClient.setQueryData<{
        restaurant: RestaurantDto;
        items: MenuItemDto[];
      }>(["menu", initialRestaurant.slug], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) => (it.id === item.id ? item : it)),
        };
      });
    },
  });

  const simulateOrderMutation = useMutation({
    mutationFn: async () => {
      const availableItems = menuQuery.data.items.filter((i) => i.isAvailable);
      if (availableItems.length === 0) {
        throw new Error(
          locale === "es"
            ? "Activa al menos un platillo en el menú para simular pedidos."
            : "Enable at least one dish in the menu to simulate orders.",
        );
      }
      const primary =
        availableItems[Math.floor(Math.random() * availableItems.length)]!;
      const secondary =
        availableItems.length > 1
          ? availableItems.find((it) => it.id !== primary.id)
          : undefined;
      const tableNum = String(Math.floor(Math.random() * 12) + 1);
      const guest =
        SIMULATED_GUESTS[Math.floor(Math.random() * SIMULATED_GUESTS.length)]!;

      const itemsPayload = [
        {
          menuItemId: primary.id,
          quantity: 1,
          modifierIds: primary.modifiers[0] ? [primary.modifiers[0].id] : [],
        },
        ...(secondary
          ? [{ menuItemId: secondary.id, quantity: 1, modifierIds: [] }]
          : []),
      ];

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug: menuQuery.data.restaurant.slug,
          orderType: "table",
          tableNumber: tableNum,
          customerName: `${t.tableLabel} ${tableNum} · ${guest}`,
          notes: "Pedido QR en tiempo real",
          items: itemsPayload,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { detail?: string };
        throw new Error(err.detail ?? "Error creando pedido simulado");
      }
      return (await res.json()) as { order: OrderDto };
    },
    onSuccess: ({ order }) => {
      showToast(
        locale === "es"
          ? `Pedido ${order.orderCode} enviado a KDS (Mesa ${order.tableNumber})`
          : `Order ${order.orderCode} pushed to KDS (Table ${order.tableNumber})`,
      );
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
    onError: (err) => showToast(err.message),
  });

  const restaurant = menuQuery.data.restaurant;
  const menuItems = menuQuery.data.items;
  const orders = ordersQuery.data;
  const analytics = analyticsQuery.data;

  const groupedMenu = useMemo(() => {
    const map = new Map<string, MenuItemDto[]>();
    for (const item of menuItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [menuItems]);

  const kdsColumns: Array<{
    status: "new" | "preparing" | "ready";
    items: OrderDto[];
  }> = useMemo(() => {
    const byStatus = (st: OrderStatus) =>
      orders
        .filter((o) => o.status === st)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
    return [
      { status: "new", items: byStatus("new") },
      { status: "preparing", items: byStatus("preparing") },
      { status: "ready", items: byStatus("ready") },
    ];
  }, [orders]);

  const chartData = useMemo(
    () =>
      analytics.topDishes.map((dish) => ({
        name: dish.name.length > 20 ? `${dish.name.slice(0, 19)}…` : dish.name,
        fullName: dish.name,
        revenue: Number((dish.revenueCents / 100).toFixed(2)),
        unitsSold: dish.unitsSold,
      })),
    [analytics.topDishes],
  );

  const tableNumbers = useMemo(
    () => Array.from({ length: restaurant.tableCount }, (_, idx) => idx + 1),
    [restaurant.tableCount],
  );

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-[#09090b] dark:text-zinc-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/85 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#09090b]/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-sm shadow-orange-500/20">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight sm:text-base">
                  MesaQR Orders
                </h1>
                <span className="rounded-full bg-orange-500/10 px-2 py-0.5 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                  {restaurant.name}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium ${
                sseConnected
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
              }`}
              data-testid="sse-status"
            >
              <span
                className={`status-live-dot rounded-full ${
                  sseConnected
                    ? "bg-emerald-500 text-emerald-500"
                    : "bg-amber-500 text-amber-500"
                }`}
              />
              {sseConnected ? t.sseLive : t.sseReconnecting}
            </span>

            <Link
              href={`/m/${restaurant.slug}?table=4`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition hover:border-orange-500/40 hover:text-orange-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:text-orange-400"
            >
              <QrCode className="h-3.5 w-3.5" />
              {t.openMobileMenu}
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Link>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label="Cambiar idioma"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <nav className="flex gap-1 overflow-x-auto" aria-label="Secciones">
            {(
              [
                { id: "kds", label: t.tabs.kds, icon: ChefHat },
                { id: "menu", label: t.tabs.menu, icon: UtensilsCrossed },
                { id: "analytics", label: t.tabs.analytics, icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  data-testid={`tab-${id}`}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition sm:text-sm ${
                    isActive
                      ? "border-orange-500 text-orange-600 dark:text-orange-400"
                      : "border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  {id === "kds" ? (
                    <span className="rounded-full bg-zinc-200 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {analytics.activeKdsOrders}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {toastMessage ? (
          <output className="mb-4 flex items-center justify-between rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-2.5 text-xs font-medium text-orange-700 dark:text-orange-300">
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              {toastMessage}
            </span>
          </output>
        ) : null}

        {/* TAB 1: LIVE KDS (SSE) */}
        {activeTab === "kds" ? (
          <section className="space-y-5" aria-label={t.tabs.kds}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Radio className="h-4 w-4 text-orange-500" />
                  <span>{t.tabs.kds}</span>
                  {lastEventLabel ? (
                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                      SSE: {lastEventLabel}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t.kdsHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => simulateOrderMutation.mutate()}
                disabled={simulateOrderMutation.isPending}
                data-testid="simulate-order-btn"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-orange-500/25 transition hover:bg-orange-600 disabled:opacity-60 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                {simulateOrderMutation.isPending
                  ? t.simulating
                  : t.simulateOrder}
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {kdsColumns.map((col) => {
                const badgeStyle =
                  col.status === "new"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : col.status === "preparing"
                      ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                      : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";

                return (
                  <div
                    key={col.status}
                    data-testid={`kds-col-${col.status}`}
                    className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-100/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/70"
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <h2 className="text-sm font-bold tracking-tight">
                        {t.columns[col.status]}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${badgeStyle}`}
                      >
                        {col.items.length}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {col.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-500">
                          {t.emptyCol}
                        </div>
                      ) : (
                        col.items.map((order) => {
                          const transition = getNextStatus(order.status);
                          const elapsedMin = Math.floor(
                            (nowMs - new Date(order.createdAt).getTime()) /
                              60_000,
                          );
                          const isDelayed = elapsedMin >= 15;

                          return (
                            <article
                              key={order.id}
                              data-testid={`ticket-${order.orderCode}`}
                              className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition dark:border-zinc-800 dark:bg-zinc-900"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-sm font-bold">
                                      {order.orderCode}
                                    </span>
                                    <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                      {order.orderType === "table" &&
                                      order.tableNumber
                                        ? `${t.tableLabel} ${order.tableNumber}`
                                        : order.orderType.toUpperCase()}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                                    {order.customerName}
                                  </p>
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-semibold tabular-nums ${
                                    isDelayed
                                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                      : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                                  }`}
                                >
                                  <Clock className="h-3 w-3" />
                                  {formatElapsed(order.createdAt, nowMs)}
                                </span>
                              </div>

                              <ul className="mt-3 space-y-1.5 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                                {order.items.map((line) => (
                                  <li key={line.id} className="space-y-0.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                        {line.quantity}× {line.itemName}
                                      </span>
                                      <span className="font-mono text-zinc-500 tabular-nums dark:text-zinc-400">
                                        {formatCurrencyCents(
                                          line.lineTotalCents,
                                          restaurant.currency,
                                          numberLocale,
                                        )}
                                      </span>
                                    </div>
                                    {line.modifiers.length > 0 ? (
                                      <p className="pl-3 text-[11px] text-orange-600 dark:text-orange-400">
                                        +{" "}
                                        {line.modifiers
                                          .map((m) => m.name)
                                          .join(" · ")}
                                      </p>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>

                              {order.notes ? (
                                <p className="mt-2.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                                  {order.notes}
                                </p>
                              ) : null}

                              <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
                                <span className="font-mono text-sm font-bold tabular-nums">
                                  {formatCurrencyCents(
                                    order.totalCents,
                                    restaurant.currency,
                                    numberLocale,
                                  )}
                                </span>

                                {transition ? (
                                  <button
                                    type="button"
                                    disabled={advanceStatusMutation.isPending}
                                    onClick={() =>
                                      advanceStatusMutation.mutate({
                                        orderId: order.id,
                                        status: transition.next,
                                      })
                                    }
                                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition disabled:opacity-60 ${
                                      transition.next === "preparing"
                                        ? "bg-sky-600 hover:bg-sky-500"
                                        : transition.next === "ready"
                                          ? "bg-emerald-600 hover:bg-emerald-500"
                                          : "bg-zinc-900 hover:bg-zinc-700 dark:bg-orange-500 dark:hover:bg-orange-600"
                                    }`}
                                  >
                                    {t.actions[transition.labelKey]}
                                  </button>
                                ) : null}
                              </div>
                            </article>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* TAB 2: MENU MANAGER & TABLE QR GENERATOR */}
        {activeTab === "menu" ? (
          <section
            className="grid gap-6 lg:grid-cols-12"
            aria-label={t.tabs.menu}
          >
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
                <h2 className="text-base font-bold">{t.menuHeading}</h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {t.menuSub}
                </p>

                <div className="mt-5 space-y-6">
                  {groupedMenu.map(([category, items]) => (
                    <div key={category} className="space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        {category}
                      </h3>
                      <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-sm font-semibold ${
                                    item.isAvailable
                                      ? ""
                                      : "text-zinc-400 line-through"
                                  }`}
                                >
                                  {item.name}
                                </span>
                                <span className="font-mono text-xs font-bold text-zinc-700 tabular-nums dark:text-zinc-300">
                                  {formatCurrencyCents(
                                    item.priceCents,
                                    restaurant.currency,
                                    numberLocale,
                                  )}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                {item.prepMinutes} min · {item.modifiers.length}{" "}
                                mods
                              </p>
                            </div>

                            <button
                              type="button"
                              data-testid={`toggle-item-${item.id}`}
                              disabled={toggleAvailabilityMutation.isPending}
                              onClick={() =>
                                toggleAvailabilityMutation.mutate({
                                  itemId: item.id,
                                  isAvailable: !item.isAvailable,
                                })
                              }
                              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                item.isAvailable
                                  ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-400"
                                  : "bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-400"
                              }`}
                            >
                              {item.isAvailable ? t.available : t.soldOut}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="sticky top-28 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
                <h2 className="text-base font-bold">{t.qrHeading}</h2>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {t.qrSub}
                </p>

                <div className="mt-4 grid grid-cols-6 gap-2">
                  {tableNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setSelectedTable(num)}
                      className={`rounded-lg py-2 font-mono text-xs font-bold transition ${
                        selectedTable === num
                          ? "bg-orange-500 text-white shadow-sm"
                          : "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-orange-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                      }`}
                    >
                      #{num}
                    </button>
                  ))}
                </div>

                <div className="mt-5 flex justify-center rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-900/70">
                  <img
                    src={`/api/qr/table/${selectedTable}?slug=${restaurant.slug}`}
                    alt={`QR ${t.tableLabel} ${selectedTable}`}
                    className="h-auto w-64 rounded-xl shadow-md"
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <a
                    href={`/api/qr/table/${selectedTable}?slug=${restaurant.slug}`}
                    download={`mesaqr-${restaurant.slug}-mesa-${selectedTable}.svg`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Download className="h-4 w-4" />
                    {t.downloadSvg}
                  </a>
                  <Link
                    href={`/m/${restaurant.slug}?table=${selectedTable}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-orange-600"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {t.openTableMenu} #{selectedTable}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* TAB 3: ANALYTICS */}
        {activeTab === "analytics" ? (
          <section className="space-y-6" aria-label={t.tabs.analytics}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label={t.kpis.sales}
                value={formatCurrencyCents(
                  analytics.totalRevenueCents,
                  analytics.currency,
                  numberLocale,
                )}
                sub={`${analytics.totalOrders} ${t.orders}`}
              />
              <KpiCard
                label={t.kpis.avgTicket}
                value={formatCurrencyCents(
                  analytics.avgTicketCents,
                  analytics.currency,
                  numberLocale,
                )}
                sub={`${analytics.deliveredOrders} delivered`}
              />
              <KpiCard
                label={t.kpis.activeKds}
                value={String(analytics.activeKdsOrders)}
                sub="KDS live queue"
              />
              <KpiCard
                label={t.kpis.saved}
                value={formatCurrencyCents(
                  analytics.deliveryCommissionSavedCents,
                  analytics.currency,
                  numberLocale,
                )}
                sub={t.savedSub}
                highlight
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-8">
                <h2 className="text-sm font-bold">{t.topDishesTitle}</h2>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 24 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={theme === "dark" ? "#27272a" : "#e4e4e7"}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{
                          fontSize: 11,
                          fill: theme === "dark" ? "#a1a1aa" : "#52525b",
                        }}
                        angle={-15}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis
                        tick={{
                          fontSize: 11,
                          fill: theme === "dark" ? "#a1a1aa" : "#52525b",
                        }}
                        tickFormatter={(v: number) => `$${v}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor:
                            theme === "dark" ? "#18181b" : "#ffffff",
                          borderColor: theme === "dark" ? "#27272a" : "#e4e4e7",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                        formatter={(value: number) => [
                          `$${value.toFixed(2)}`,
                          locale === "es" ? "Ingresos" : "Revenue",
                        ]}
                      />
                      <Bar
                        dataKey="revenue"
                        fill="#f97316"
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-4">
                <h2 className="text-sm font-bold">{t.channelsTitle}</h2>
                <div className="mt-4 space-y-3">
                  {analytics.byChannel.map((row) => (
                    <div
                      key={row.channel}
                      className="rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{t.channels[row.channel]}</span>
                        <span className="font-mono text-zinc-500">
                          {row.count} {t.orders}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                        {formatCurrencyCents(
                          row.revenueCents,
                          analytics.currency,
                          numberLocale,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        highlight
          ? "border-emerald-500/30 bg-emerald-500/10"
          : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
      }`}
    >
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p
        className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
          highlight ? "text-emerald-600 dark:text-emerald-400" : ""
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{sub}</p>
    </div>
  );
}
