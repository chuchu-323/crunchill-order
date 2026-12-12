import type { Flavor, FlavorId, SimpleItem } from "@/data/menu";

const LEAD_MINUTES = 15;
const SLOT_MINUTES = 15;
const LAST_SLOT_MINUTES = 23 * 60 + 45;
const MAX_QUANTITY = 99;

export const ASAP_SLOT = {
  value: "asap",
  label: "現場即時取餐（約 15 分鐘後）",
} as const;

export type PickupSlot = {
  value: string;
  label: string;
};

type LineBase = {
  lineId: string;
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
};

export type CartLine =
  | (LineBase & {
      category: "signature";
      flavorId: FlavorId;
      flavorName: string;
      sauceId: string;
      sauceName: string;
    })
  | (LineBase & {
      category: "side" | "sauce";
    });

export type CheckoutErrors = {
  cart?: string;
  name?: string;
  phone?: string;
  pickup?: string;
};

export type OrderSlip = {
  pickupCode: string;
  name: string;
  phone: string;
  pickupLabel: string;
  note: string;
  items: readonly CartLine[];
};

export function buildPickupSlots(now: Date): PickupSlot[] {
  const slots: PickupSlot[] = [ASAP_SLOT];
  const earliest = new Date(now.getTime() + LEAD_MINUTES * 60 * 1000);
  const sameDay =
    earliest.getFullYear() === now.getFullYear() &&
    earliest.getMonth() === now.getMonth() &&
    earliest.getDate() === now.getDate();
  if (!sameDay) return slots;

  const earliestMinutes = earliest.getHours() * 60 + earliest.getMinutes();
  let cursor = Math.ceil(earliestMinutes / SLOT_MINUTES) * SLOT_MINUTES;
  const hasPartialMinute = earliest.getSeconds() > 0 || earliest.getMilliseconds() > 0;
  if (hasPartialMinute && cursor === earliestMinutes) {
    cursor += SLOT_MINUTES;
  }

  for (let minutes = cursor; minutes <= LAST_SLOT_MINUTES; minutes += SLOT_MINUTES) {
    if (minutes >= 24 * 60) break;
    const label = formatClock(minutes);
    slots.push({ value: label, label });
  }
  return slots;
}

export function orderCount(items: readonly CartLine[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function orderTotal(items: readonly CartLine[]): number {
  return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}

export function signatureQuantity(items: readonly CartLine[], itemId: string): number {
  return items.reduce((sum, item) => {
    if (item.category === "signature" && item.itemId === itemId) return sum + item.quantity;
    return sum;
  }, 0);
}

export function simpleQuantity(
  items: readonly CartLine[],
  category: "side" | "sauce",
  itemId: string,
): number {
  return items.find((item) => item.lineId === `${category}:${itemId}`)?.quantity ?? 0;
}

export function lineDetail(line: CartLine): string {
  if (line.category === "signature") {
    return `${line.flavorName}・附醬：${line.sauceName}`;
  }
  if (line.category === "sauce") return "單點加購";
  return "熱配菜";
}

export function createSignatureLine(input: {
  itemId: string;
  name: string;
  unitPrice: number;
  flavor: Flavor;
  sauceId: string;
  sauceName: string;
  quantity: number;
}): CartLine {
  return {
    lineId: `signature:${input.itemId}:${input.flavor.id}:${input.sauceId}`,
    itemId: input.itemId,
    name: input.name,
    category: "signature",
    unitPrice: input.unitPrice,
    quantity: clampQuantity(input.quantity),
    flavorId: input.flavor.id,
    flavorName: input.flavor.name,
    sauceId: input.sauceId,
    sauceName: input.sauceName,
  };
}

export function addSimpleItem(
  lines: readonly CartLine[],
  item: SimpleItem,
  delta: number,
): CartLine[] {
  if (delta === 0) return [...lines];
  const lineId = `${item.category}:${item.id}`;
  const existing = lines.find((line) => line.lineId === lineId);
  const nextQuantity = (existing?.quantity ?? 0) + delta;
  if (nextQuantity <= 0) return lines.filter((line) => line.lineId !== lineId);
  if (!existing) {
    const created: CartLine = {
      lineId,
      itemId: item.id,
      name: item.name,
      category: item.category,
      unitPrice: item.price,
      quantity: clampQuantity(nextQuantity),
    };
    return [...lines, created];
  }
  return setLineQuantity(lines, lineId, nextQuantity);
}

export function upsertLine(lines: readonly CartLine[], incoming: CartLine): CartLine[] {
  const existing = lines.find((line) => line.lineId === incoming.lineId);
  if (!existing) return [...lines, incoming];
  return setLineQuantity(lines, incoming.lineId, existing.quantity + incoming.quantity);
}

export function setLineQuantity(
  lines: readonly CartLine[],
  lineId: string,
  quantity: number,
): CartLine[] {
  if (quantity <= 0) return lines.filter((line) => line.lineId !== lineId);
  const nextQuantity = clampQuantity(quantity);
  return lines.map((line) => withQuantity(line, line.lineId === lineId ? nextQuantity : line.quantity));
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function validateCheckout(input: {
  name: string;
  phone: string;
  pickup: string;
  slots: readonly PickupSlot[];
  items: readonly CartLine[];
}): CheckoutErrors {
  const errors: CheckoutErrors = {};
  if (input.items.length === 0) errors.cart = "請先選擇餐點";
  if (input.name.trim().length === 0) errors.name = "請填寫取餐人姓名";
  if (!/^09\d{8}$/.test(normalizePhone(input.phone))) {
    errors.phone = "請輸入 09 開頭的 10 碼手機號碼";
  }
  if (!input.slots.some((slot) => slot.value === input.pickup)) {
    errors.pickup = "請選擇預計取餐時段";
  }
  return errors;
}

export function hasCheckoutErrors(errors: CheckoutErrors): boolean {
  return (
    errors.cart !== undefined ||
    errors.name !== undefined ||
    errors.phone !== undefined ||
    errors.pickup !== undefined
  );
}

export function createPickupCode(): string {
  const code = randomFourDigits();
  return `#C-${code}`;
}

export function formatOrderText(order: OrderSlip): string {
  const name = oneLine(order.name);
  const phone = normalizePhone(order.phone);
  const note = oneLine(order.note);
  const itemLines = order.items.map((item, index) => {
    const detail =
      item.category === "signature"
        ? `${item.name}（${item.flavorName}）｜附醬：${item.sauceName}`
        : item.name;
    const amount = item.unitPrice * item.quantity;
    return `${index + 1}. ${detail} x${item.quantity} — $${amount}`;
  });

  return [
    `【Crunchill 線上預訂單 ${order.pickupCode}】`,
    `取餐人：${name}（${phone}）`,
    `預計取餐：${order.pickupLabel}`,
    "------------------",
    ...itemLines,
    "------------------",
    `總金額：NT$ ${orderTotal(order.items)}（到店現場付款）`,
    `備註：${note.length > 0 ? note : "無"}`,
  ].join("\n");
}

function withQuantity(line: CartLine, quantity: number): CartLine {
  if (line.category === "signature") return { ...line, quantity };
  return { ...line, quantity };
}

function clampQuantity(quantity: number): number {
  return Math.max(1, Math.min(MAX_QUANTITY, Math.floor(quantity)));
}

function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function randomFourDigits(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    const value = buffer[0] ?? 0;
    return (value % 9000) + 1000;
  }
  return Math.floor(1000 + Math.random() * 9000);
}
