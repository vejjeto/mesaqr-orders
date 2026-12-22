import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { ensureDatabaseReady } from "@/db/ensure-ready";
import { getRawDb, runInImmediateTransaction } from "@/db/index";
import { DEFAULT_RESTAURANT_SLUG } from "@/db/seed";
import { kdsBroker } from "./kds-broker";
import {
  calculateDeliverySavingsCents,
  calculateLineTotalCents,
  calculateOrderTotalsCents,
} from "./pricing";
import {
  type AnalyticsSummary,
  type CreateOrderInput,
  type MenuItemDto,
  type ModifierOption,
  ModifierSchema,
  ORDER_STATUSES,
  ORDER_TYPES,
  type OrderDto,
  type OrderItemDto,
  type OrderStatus,
  type OrderType,
  type RestaurantDto,
} from "./types";
import {
  buildWhatsAppCheckoutUrl,
  formatWhatsAppOrderMessage,
} from "./whatsapp";

export class DomainError extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;

  constructor(options: {
    status: number;
    code: string;
    title: string;
    detail: string;
  }) {
    super(options.detail);
    this.name = "DomainError";
    this.status = options.status;
    this.code = options.code;
    this.title = options.title;
  }
}

export const KDS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  return KDS_TRANSITIONS[from].includes(to);
}

interface RawRestaurantRow {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  whatsapp_number: string;
  currency: string;
  table_count: number;
  accent_color: string;
}

interface RawMenuItemRow {
  id: string;
  restaurant_id: string;
  category: string;
  name: string;
  description: string;
  price_cents: number;
  modifiers_json: string;
  is_available: number;
  prep_minutes: number;
}

interface RawOrderRow {
  id: string;
  order_code: string;
  restaurant_id: string;
  order_type: OrderType;
  table_number: string | null;
  customer_name: string;
  customer_phone: string;
  status: OrderStatus;
  subtotal_cents: number;
  total_cents: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface RawOrderItemRow {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  quantity: number;
  unit_price_cents: number;
  modifiers_json: string;
  line_total_cents: number;
}

function parseModifiers(rawJson: string): ModifierOption[] {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const result = ModifierSchema.array().safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

function mapRestaurant(row: RawRestaurantRow): RestaurantDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    whatsappNumber: row.whatsapp_number,
    currency: row.currency,
    tableCount: Number(row.table_count),
    accentColor: row.accent_color,
  };
}

function mapMenuItem(row: RawMenuItemRow): MenuItemDto {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    category: row.category,
    name: row.name,
    description: row.description,
    priceCents: Number(row.price_cents),
    modifiers: parseModifiers(row.modifiers_json),
    isAvailable: Number(row.is_available) === 1,
    prepMinutes: Number(row.prep_minutes),
  };
}

function mapOrderItem(row: RawOrderItemRow): OrderItemDto {
  return {
    id: row.id,
    orderId: row.order_id,
    menuItemId: row.menu_item_id,
    itemName: row.item_name,
    quantity: Number(row.quantity),
    unitPriceCents: Number(row.unit_price_cents),
    modifiers: parseModifiers(row.modifiers_json),
    lineTotalCents: Number(row.line_total_cents),
  };
}

function attachItemsToOrders(
  raw: DatabaseSync,
  orderRows: RawOrderRow[],
): OrderDto[] {
  if (orderRows.length === 0) {
    return [];
  }
  const placeholders = orderRows.map(() => "?").join(", ");
  const ids = orderRows.map((o) => o.id);
  const itemRows = raw
    .prepare(
      `SELECT id, order_id, menu_item_id, item_name, quantity, unit_price_cents, modifiers_json, line_total_cents
       FROM order_items
       WHERE order_id IN (${placeholders})
       ORDER BY id ASC`,
    )
    .all(...ids) as unknown as RawOrderItemRow[];

  const grouped = new Map<string, OrderItemDto[]>();
  for (const row of itemRows) {
    const existing = grouped.get(row.order_id) ?? [];
    existing.push(mapOrderItem(row));
    grouped.set(row.order_id, existing);
  }

  return orderRows.map((row) => ({
    id: row.id,
    orderCode: row.order_code,
    restaurantId: row.restaurant_id,
    orderType: row.order_type,
    tableNumber: row.table_number,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    status: row.status,
    subtotalCents: Number(row.subtotal_cents),
    totalCents: Number(row.total_cents),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: grouped.get(row.id) ?? [],
  }));
}

export function getMenuWithRestaurant(slug = DEFAULT_RESTAURANT_SLUG): {
  restaurant: RestaurantDto;
  items: MenuItemDto[];
} {
  ensureDatabaseReady();
  const raw = getRawDb();
  const restaurantRow = raw
    .prepare(
      `SELECT id, slug, name, tagline, whatsapp_number, currency, table_count, accent_color
       FROM restaurants
       WHERE slug = ?`,
    )
    .get(slug) as unknown as RawRestaurantRow | undefined;

  if (!restaurantRow) {
    throw new DomainError({
      status: 404,
      code: "RESTAURANT_NOT_FOUND",
      title: "Restaurant Not Found",
      detail: `No restaurant found with slug "${slug}".`,
    });
  }

  const itemRows = raw
    .prepare(
      `SELECT id, restaurant_id, category, name, description, price_cents, modifiers_json, is_available, prep_minutes
       FROM menu_items
       WHERE restaurant_id = ?
       ORDER BY category ASC, name ASC`,
    )
    .all(restaurantRow.id) as unknown as RawMenuItemRow[];

  return {
    restaurant: mapRestaurant(restaurantRow),
    items: itemRows.map(mapMenuItem),
  };
}

export function setMenuItemAvailability(
  itemId: string,
  isAvailable: boolean,
): MenuItemDto {
  ensureDatabaseReady();
  const raw = getRawDb();
  const existing = raw
    .prepare(
      `SELECT id, restaurant_id, category, name, description, price_cents, modifiers_json, is_available, prep_minutes
       FROM menu_items WHERE id = ?`,
    )
    .get(itemId) as unknown as RawMenuItemRow | undefined;

  if (!existing) {
    throw new DomainError({
      status: 404,
      code: "MENU_ITEM_NOT_FOUND",
      title: "Menu Item Not Found",
      detail: `Menu item "${itemId}" does not exist.`,
    });
  }

  const nextFlag = isAvailable ? 1 : 0;
  raw
    .prepare("UPDATE menu_items SET is_available = ? WHERE id = ?")
    .run(nextFlag, itemId);

  return mapMenuItem({ ...existing, is_available: nextFlag });
}

export function listOrders(options?: {
  status?: OrderStatus;
  limit?: number;
}): OrderDto[] {
  ensureDatabaseReady();
  const raw = getRawDb();
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 200);

  const rows = options?.status
    ? (raw
        .prepare(
          `SELECT id, order_code, restaurant_id, order_type, table_number, customer_name,
                  customer_phone, status, subtotal_cents, total_cents, notes, created_at, updated_at
           FROM orders
           WHERE status = ?
           ORDER BY created_at DESC
           LIMIT ?`,
        )
        .all(options.status, limit) as unknown as RawOrderRow[])
    : (raw
        .prepare(
          `SELECT id, order_code, restaurant_id, order_type, table_number, customer_name,
                  customer_phone, status, subtotal_cents, total_cents, notes, created_at, updated_at
           FROM orders
           ORDER BY created_at DESC
           LIMIT ?`,
        )
        .all(limit) as unknown as RawOrderRow[]);

  return attachItemsToOrders(raw, rows);
}

function generateOrderCode(raw: DatabaseSync): string {
  const row = raw.prepare("SELECT COUNT(*) as count FROM orders").get() as
    | { count: number }
    | undefined;
  let seq = 1041 + Number(row?.count ?? 0);
  const checkStmt = raw.prepare("SELECT 1 FROM orders WHERE order_code = ?");
  while (checkStmt.get(`ORD-${seq}`)) {
    seq += 1;
  }
  return `ORD-${seq}`;
}

export interface CreateOrderResult {
  order: OrderDto;
  whatsappText: string | null;
  whatsappUrl: string | null;
}

export function createOrder(input: CreateOrderInput): CreateOrderResult {
  ensureDatabaseReady();

  const { order, restaurant } = runInImmediateTransaction((raw) => {
    const restaurantRow = raw
      .prepare(
        `SELECT id, slug, name, tagline, whatsapp_number, currency, table_count, accent_color
         FROM restaurants WHERE slug = ?`,
      )
      .get(input.restaurantSlug) as unknown as RawRestaurantRow | undefined;

    if (!restaurantRow) {
      throw new DomainError({
        status: 404,
        code: "RESTAURANT_NOT_FOUND",
        title: "Restaurant Not Found",
        detail: `Restaurant "${input.restaurantSlug}" was not found.`,
      });
    }

    const itemStmt = raw.prepare(
      `SELECT id, restaurant_id, category, name, description, price_cents, modifiers_json, is_available, prep_minutes
       FROM menu_items WHERE id = ? AND restaurant_id = ?`,
    );

    const preparedLines: Array<{
      id: string;
      menuItemId: string;
      itemName: string;
      quantity: number;
      unitPriceCents: number;
      modifiers: ModifierOption[];
      lineTotalCents: number;
    }> = [];

    for (const requested of input.items) {
      const dbItem = itemStmt.get(
        requested.menuItemId,
        restaurantRow.id,
      ) as unknown as RawMenuItemRow | undefined;

      if (!dbItem) {
        throw new DomainError({
          status: 404,
          code: "MENU_ITEM_NOT_FOUND",
          title: "Menu Item Not Found",
          detail: `Dish "${requested.menuItemId}" is not on this restaurant's menu.`,
        });
      }

      if (Number(dbItem.is_available) !== 1) {
        throw new DomainError({
          status: 409,
          code: "ITEM_SOLD_OUT",
          title: "Menu Item Sold Out",
          detail: `"${dbItem.name}" is currently sold out and cannot be ordered.`,
        });
      }

      const catalogModifiers = parseModifiers(dbItem.modifiers_json);
      const catalogMap = new Map(catalogModifiers.map((m) => [m.id, m]));
      const selectedModifiers: ModifierOption[] = [];
      for (const modId of requested.modifierIds) {
        const matched = catalogMap.get(modId);
        if (!matched) {
          throw new DomainError({
            status: 400,
            code: "INVALID_MODIFIER",
            title: "Invalid Modifier",
            detail: `Modifier "${modId}" is not valid for "${dbItem.name}".`,
          });
        }
        selectedModifiers.push(matched);
      }

      const lineTotalCents = calculateLineTotalCents(
        Number(dbItem.price_cents),
        selectedModifiers,
        requested.quantity,
      );

      preparedLines.push({
        id: `oi_${randomUUID()}`,
        menuItemId: dbItem.id,
        itemName: dbItem.name,
        quantity: requested.quantity,
        unitPriceCents: Number(dbItem.price_cents),
        modifiers: selectedModifiers,
        lineTotalCents,
      });
    }

    const totals = calculateOrderTotalsCents(preparedLines);
    const orderId = `ord_${randomUUID()}`;
    const orderCode = generateOrderCode(raw);
    const nowIso = new Date().toISOString();
    const tableNumber =
      input.orderType === "table" ? (input.tableNumber ?? null) : null;

    raw
      .prepare(
        `INSERT INTO orders (
          id, order_code, restaurant_id, order_type, table_number, customer_name,
          customer_phone, status, subtotal_cents, total_cents, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?)`,
      )
      .run(
        orderId,
        orderCode,
        restaurantRow.id,
        input.orderType,
        tableNumber,
        input.customerName,
        input.customerPhone,
        totals.subtotalCents,
        totals.totalCents,
        input.notes,
        nowIso,
        nowIso,
      );

    const insertLine = raw.prepare(
      `INSERT INTO order_items (
        id, order_id, menu_item_id, item_name, quantity, unit_price_cents, modifiers_json, line_total_cents
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const orderItemsDto: OrderItemDto[] = [];
    for (const line of preparedLines) {
      insertLine.run(
        line.id,
        orderId,
        line.menuItemId,
        line.itemName,
        line.quantity,
        line.unitPriceCents,
        JSON.stringify(line.modifiers),
        line.lineTotalCents,
      );
      orderItemsDto.push({
        id: line.id,
        orderId,
        menuItemId: line.menuItemId,
        itemName: line.itemName,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        modifiers: line.modifiers,
        lineTotalCents: line.lineTotalCents,
      });
    }

    const createdOrder: OrderDto = {
      id: orderId,
      orderCode,
      restaurantId: restaurantRow.id,
      orderType: input.orderType,
      tableNumber,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      status: "new",
      subtotalCents: totals.subtotalCents,
      totalCents: totals.totalCents,
      notes: input.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
      items: orderItemsDto,
    };

    return {
      order: createdOrder,
      restaurant: mapRestaurant(restaurantRow),
    };
  });

  kdsBroker.publish({
    type: "order:created",
    order,
    emittedAt: new Date().toISOString(),
  });

  const whatsappText = formatWhatsAppOrderMessage(order, restaurant);
  const whatsappUrl = buildWhatsAppCheckoutUrl(
    restaurant.whatsappNumber,
    whatsappText,
  );

  return {
    order,
    whatsappText,
    whatsappUrl,
  };
}

export function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
): OrderDto {
  ensureDatabaseReady();
  const updatedOrder = runInImmediateTransaction((raw) => {
    const existing = raw
      .prepare(
        `SELECT id, order_code, restaurant_id, order_type, table_number, customer_name,
                customer_phone, status, subtotal_cents, total_cents, notes, created_at, updated_at
         FROM orders WHERE id = ?`,
      )
      .get(orderId) as unknown as RawOrderRow | undefined;

    if (!existing) {
      throw new DomainError({
        status: 404,
        code: "ORDER_NOT_FOUND",
        title: "Order Not Found",
        detail: `Order "${orderId}" does not exist.`,
      });
    }

    if (!canTransitionOrderStatus(existing.status, nextStatus)) {
      throw new DomainError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        title: "Invalid Order Status Transition",
        detail: `Cannot transition order ${existing.order_code} from "${existing.status}" to "${nextStatus}".`,
      });
    }

    const updatedAt = new Date().toISOString();
    raw
      .prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?")
      .run(nextStatus, updatedAt, orderId);

    const attached = attachItemsToOrders(raw, [
      { ...existing, status: nextStatus, updated_at: updatedAt },
    ]);
    return attached[0]!;
  });

  kdsBroker.publish({
    type: "order:updated",
    order: updatedOrder,
    emittedAt: new Date().toISOString(),
  });

  return updatedOrder;
}

export function getAnalyticsSummary(): AnalyticsSummary {
  ensureDatabaseReady();
  const raw = getRawDb();

  const restaurant = raw
    .prepare("SELECT currency FROM restaurants LIMIT 1")
    .get() as { currency: string } | undefined;

  const summary = raw
    .prepare(
      `SELECT
         COUNT(*) as total_orders,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_cents ELSE 0 END), 0) as revenue_cents,
         SUM(CASE WHEN status IN ('new', 'preparing', 'ready') THEN 1 ELSE 0 END) as active_kds,
         SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_count,
         SUM(CASE WHEN status != 'cancelled' THEN 1 ELSE 0 END) as valid_orders
       FROM orders`,
    )
    .get() as {
    total_orders: number;
    revenue_cents: number;
    active_kds: number | null;
    delivered_count: number | null;
    valid_orders: number | null;
  };

  const totalRevenueCents = Number(summary.revenue_cents ?? 0);
  const validOrders = Number(summary.valid_orders ?? 0);
  const avgTicketCents =
    validOrders > 0 ? Math.round(totalRevenueCents / validOrders) : 0;

  const topDishesRows = raw
    .prepare(
      `SELECT oi.menu_item_id as menu_item_id,
              oi.item_name as name,
              SUM(oi.quantity) as units_sold,
              SUM(oi.line_total_cents) as revenue_cents
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE o.status != 'cancelled'
       GROUP BY oi.menu_item_id, oi.item_name
       ORDER BY revenue_cents DESC, units_sold DESC
       LIMIT 6`,
    )
    .all() as unknown as Array<{
    menu_item_id: string;
    name: string;
    units_sold: number;
    revenue_cents: number;
  }>;

  const channelRows = raw
    .prepare(
      `SELECT order_type as channel,
              COUNT(*) as count,
              COALESCE(SUM(total_cents), 0) as revenue_cents
       FROM orders
       WHERE status != 'cancelled'
       GROUP BY order_type`,
    )
    .all() as unknown as Array<{
    channel: OrderType;
    count: number;
    revenue_cents: number;
  }>;

  const statusRows = raw
    .prepare(
      `SELECT status, COUNT(*) as count
       FROM orders
       GROUP BY status`,
    )
    .all() as unknown as Array<{ status: OrderStatus; count: number }>;

  const channelMap = new Map(channelRows.map((r) => [r.channel, r]));
  const statusMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));

  return {
    currency: restaurant?.currency ?? "USD",
    totalRevenueCents,
    avgTicketCents,
    totalOrders: Number(summary.total_orders ?? 0),
    activeKdsOrders: Number(summary.active_kds ?? 0),
    deliveredOrders: Number(summary.delivered_count ?? 0),
    deliveryCommissionSavedCents:
      calculateDeliverySavingsCents(totalRevenueCents),
    topDishes: topDishesRows.map((row) => ({
      menuItemId: row.menu_item_id,
      name: row.name,
      unitsSold: Number(row.units_sold),
      revenueCents: Number(row.revenue_cents),
    })),
    byChannel: ORDER_TYPES.map((channel) => {
      const hit = channelMap.get(channel);
      return {
        channel,
        count: Number(hit?.count ?? 0),
        revenueCents: Number(hit?.revenue_cents ?? 0),
      };
    }),
    byStatus: ORDER_STATUSES.map((status) => ({
      status,
      count: statusMap.get(status) ?? 0,
    })),
  };
}

export interface MetricsSnapshot {
  dbReady: number;
  menuItemsTotal: number;
  ordersTotal: number;
  kdsActiveOrders: number;
  kdsSseClients: number;
}

export function getMetricsSnapshot(): MetricsSnapshot {
  try {
    ensureDatabaseReady();
    const raw = getRawDb();
    const menuCount = raw
      .prepare("SELECT COUNT(*) as count FROM menu_items")
      .get() as { count: number } | undefined;
    const orderStats = raw
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status IN ('new', 'preparing', 'ready') THEN 1 ELSE 0 END) as active
         FROM orders`,
      )
      .get() as { total: number; active: number | null } | undefined;

    return {
      dbReady: 1,
      menuItemsTotal: Number(menuCount?.count ?? 0),
      ordersTotal: Number(orderStats?.total ?? 0),
      kdsActiveOrders: Number(orderStats?.active ?? 0),
      kdsSseClients: kdsBroker.getSubscriberCount(),
    };
  } catch {
    return {
      dbReady: 0,
      menuItemsTotal: 0,
      ordersTotal: 0,
      kdsActiveOrders: 0,
      kdsSseClients: kdsBroker.getSubscriberCount(),
    };
  }
}
