export interface PricedModifier {
  priceCents: number;
}

export interface PricedLine {
  lineTotalCents: number;
}

export interface OrderTotals {
  subtotalCents: number;
  totalCents: number;
}

function assertNonNegativeInt(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative safe integer`);
  }
}

export function calculateLineTotalCents(
  unitPriceCents: number,
  modifiers: readonly PricedModifier[],
  quantity: number,
): number {
  assertNonNegativeInt(unitPriceCents, "unitPriceCents");
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError("quantity must be a positive safe integer");
  }

  let modifiersPerUnitCents = 0;
  for (const mod of modifiers) {
    assertNonNegativeInt(mod.priceCents, "modifier.priceCents");
    modifiersPerUnitCents += mod.priceCents;
  }

  const lineTotalCents = (unitPriceCents + modifiersPerUnitCents) * quantity;
  assertNonNegativeInt(lineTotalCents, "lineTotalCents");
  return lineTotalCents;
}

export function calculateOrderTotalsCents(
  lines: readonly PricedLine[],
): OrderTotals {
  let subtotalCents = 0;
  for (const line of lines) {
    assertNonNegativeInt(line.lineTotalCents, "lineTotalCents");
    subtotalCents += line.lineTotalCents;
  }
  assertNonNegativeInt(subtotalCents, "subtotalCents");
  return {
    subtotalCents,
    totalCents: subtotalCents,
  };
}

/**
 * Computes delivery app commission savings using integer basis points (2800 bps = 28%).
 */
export function calculateDeliverySavingsCents(
  revenueCents: number,
  commissionBps = 2800,
): number {
  assertNonNegativeInt(revenueCents, "revenueCents");
  assertNonNegativeInt(commissionBps, "commissionBps");
  return Math.round((revenueCents * commissionBps) / 10_000);
}

export function formatCurrencyCents(
  cents: number,
  currency = "USD",
  locale = "es-MX",
): string {
  const safeCents = Number.isSafeInteger(cents) ? cents : 0;
  const amount = safeCents / 100;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
