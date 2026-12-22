import { z } from "zod";

export const ORDER_TYPES = ["table", "pickup", "delivery"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_STATUSES = [
  "new",
  "preparing",
  "ready",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ModifierSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  priceCents: z.number().int().min(0),
});

export type ModifierOption = z.infer<typeof ModifierSchema>;

export interface RestaurantDto {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  whatsappNumber: string;
  currency: string;
  tableCount: number;
  accentColor: string;
}

export interface MenuItemDto {
  id: string;
  restaurantId: string;
  category: string;
  name: string;
  description: string;
  priceCents: number;
  modifiers: ModifierOption[];
  isAvailable: boolean;
  prepMinutes: number;
}

export interface OrderItemDto {
  id: string;
  orderId: string;
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPriceCents: number;
  modifiers: ModifierOption[];
  lineTotalCents: number;
}

export interface OrderDto {
  id: string;
  orderCode: string;
  restaurantId: string;
  orderType: OrderType;
  tableNumber: string | null;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  subtotalCents: number;
  totalCents: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDto[];
}

export type KdsEventType = "order:created" | "order:updated";

export interface KdsEvent {
  type: KdsEventType;
  order: OrderDto;
  emittedAt: string;
}

export interface AnalyticsTopDish {
  menuItemId: string;
  name: string;
  unitsSold: number;
  revenueCents: number;
}

export interface AnalyticsChannelCount {
  channel: OrderType;
  count: number;
  revenueCents: number;
}

export interface AnalyticsStatusCount {
  status: OrderStatus;
  count: number;
}

export interface AnalyticsSummary {
  currency: string;
  totalRevenueCents: number;
  avgTicketCents: number;
  totalOrders: number;
  activeKdsOrders: number;
  deliveredOrders: number;
  deliveryCommissionSavedCents: number;
  topDishes: AnalyticsTopDish[];
  byChannel: AnalyticsChannelCount[];
  byStatus: AnalyticsStatusCount[];
}

export const CreateOrderItemInputSchema = z.object({
  menuItemId: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(50),
  modifierIds: z.array(z.string().min(1).max(80)).max(20).default([]),
});

export const CreateOrderInputSchema = z
  .object({
    restaurantSlug: z.string().min(1).max(80).default("brasa-urbana"),
    orderType: z.enum(ORDER_TYPES),
    tableNumber: z.string().trim().max(16).nullable().optional(),
    customerName: z.string().trim().min(1).max(100),
    customerPhone: z.string().trim().max(32).default(""),
    notes: z.string().trim().max(300).default(""),
    items: z.array(CreateOrderItemInputSchema).min(1).max(50),
  })
  .superRefine((data, ctx) => {
    if (data.orderType === "table" && !data.tableNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["tableNumber"],
        message: "tableNumber is required when orderType is 'table'",
      });
    }
  });

export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

export const UpdateOrderStatusInputSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

export const UpdateAvailabilityInputSchema = z.object({
  isAvailable: z.boolean(),
});
