import { formatCurrencyCents } from "./pricing";
import type { OrderDto, OrderType } from "./types";

const ORDER_TYPE_LABEL: Record<OrderType, string> = {
  table: "Consumo en Mesa",
  pickup: "Recoger en Tienda (Pickup)",
  delivery: "Envío a Domicilio (Delivery)",
};

export function sanitizeWhatsAppDigits(rawPhone: string): string {
  return rawPhone.replace(/\D/g, "");
}

export function formatWhatsAppOrderMessage(
  order: OrderDto,
  restaurant: { name: string; currency: string },
): string {
  const lines: string[] = [
    `*Nuevo Pedido ${order.orderCode}* — ${restaurant.name}`,
    `Modalidad: ${ORDER_TYPE_LABEL[order.orderType]}${order.tableNumber ? ` (Mesa ${order.tableNumber})` : ""}`,
    `Cliente: ${order.customerName}`,
  ];

  if (order.customerPhone) {
    lines.push(`Teléfono: ${order.customerPhone}`);
  }

  lines.push("", "*Detalle del pedido:*");
  for (const item of order.items) {
    const mods =
      item.modifiers.length > 0
        ? ` [${item.modifiers.map((m) => m.name).join(", ")}]`
        : "";
    const linePrice = formatCurrencyCents(
      item.lineTotalCents,
      restaurant.currency,
    );
    lines.push(`• ${item.quantity}x ${item.itemName}${mods} — ${linePrice}`);
  }

  lines.push(
    "",
    `*Total:* ${formatCurrencyCents(order.totalCents, restaurant.currency)}`,
  );

  if (order.notes) {
    lines.push(`Notas: ${order.notes}`);
  }

  lines.push("Pedido directo sin comisiones via MesaQR Orders.");
  return lines.join("\n");
}

export function buildWhatsAppCheckoutUrl(
  restaurantWhatsApp: string,
  message: string,
): string {
  const digits = sanitizeWhatsAppDigits(restaurantWhatsApp);
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}
