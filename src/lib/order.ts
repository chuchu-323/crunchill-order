import {
  SPARKLING_UPGRADE_PRICE,
  TRUFFLE_UPGRADE_PRICE,
  describeSauce,
  isSparklingDrink,
  type CatalogSimple,
  type ComboDef,
  type SauceChoice,
} from "@/data/menu";

const LEAD_MINUTES = 15;
const SLOT_MINUTES = 15;
/** 隔日預訂最早 14:30。當日仍從現在起 15 分鐘後開始。 */
const NEXT_DAY_FIRST_SLOT = 14 * 60 + 30;
const LAST_SLOT_MINUTES = 23 * 60 + 45;
const MAX_QUANTITY = 99;

export const ASAP_SLOT = {
  value: "asap",
  label: "現場即時取餐（約 15 分鐘後）",
} as const;

export type PickupDay = "today" | "tomorrow";

export type PickupSlot = {
  value: string;
  label: string;
};

type LineBase = {
  lineId: string;
  name: string;
  quantity: number;
};

export type CartLine =
  | (LineBase & {
      kind: "simple";
      itemId: string;
      category: "cutlet" | "zone-b" | "drink" | "sauce";
      listPrice: number;
    })
  | (LineBase & {
      kind: "simple";
      itemId: string;
      category: "zone-c";
      listPrice: number;
      addonPrice: number;
    })
  | (LineBase & {
      kind: "zone-a";
      itemId: string;
      basePrice: number;
      sauce: SauceChoice;
    })
  | (LineBase & {
      kind: "combo";
      comboId: ComboDef["id"];
      basePrice: number;
      chickens: { itemId: string; name: string; sauce: SauceChoice }[];
      sides: { itemId: string; name: string }[];
      drinks: { itemId: string; name: string }[];
      extraSauces: { id: string; name: string }[];
      friesLabel: string;
      includesTruffle: boolean;
    });

export type CheckoutErrors = {
  cart?: string;
  name?: string;
  phone?: string;
  pickup?: string;
};

export type OrderSlip = {
  pickupCode: string;
  userId: string;
  name: string;
  phone: string;
  pickupDay: PickupDay;
  pickupDate: string;
  pickupLabel: string;
  note: string;
  items: readonly CartLine[];
};

export function buildPickupSlots(now: Date, day: PickupDay): PickupSlot[] {
  if (day === "tomorrow") {
    return clockSlots(NEXT_DAY_FIRST_SLOT);
  }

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
  if (hasPartialMinute && cursor === earliestMinutes) cursor += SLOT_MINUTES;
  return [...slots, ...clockSlots(cursor)];
}

export function shiftDate(now: Date, day: PickupDay): Date {
  const copy = new Date(now.getTime());
  if (day === "tomorrow") copy.setDate(copy.getDate() + 1);
  return copy;
}

export function formatPickupDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
}

export function cartHasNonC(lines: readonly CartLine[]): boolean {
  return lines.some((line) => line.kind !== "simple" || line.category !== "zone-c");
}

export function lineUnitPrice(line: CartLine, hasNonC: boolean): number {
  if (line.kind === "simple") {
    if (line.category === "zone-c") return hasNonC ? line.addonPrice : line.listPrice;
    return line.listPrice;
  }
  if (line.kind === "zone-a") {
    return line.basePrice + (line.sauce.kind === "truffle" ? TRUFFLE_UPGRADE_PRICE : 0);
  }
  const upgrades = line.chickens.filter((chicken) => chicken.sauce.kind === "truffle").length;
  const sparkling = line.drinks.filter((drink) => isSparklingDrink(drink.itemId)).length;
  return line.basePrice + upgrades * TRUFFLE_UPGRADE_PRICE + sparkling * SPARKLING_UPGRADE_PRICE;
}

export function orderCount(items: readonly CartLine[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function orderTotal(items: readonly CartLine[]): number {
  const hasNonC = cartHasNonC(items);
  return items.reduce((sum, item) => sum + lineUnitPrice(item, hasNonC) * item.quantity, 0);
}

export function simpleQuantity(
  items: readonly CartLine[],
  category: "cutlet" | "zone-b" | "zone-c" | "drink" | "sauce",
  itemId: string,
): number {
  return items.find((item) => item.lineId === `${category}:${itemId}`)?.quantity ?? 0;
}

export function zoneAQuantity(items: readonly CartLine[], itemId: string): number {
  return items.reduce((sum, item) => {
    if (item.kind === "zone-a" && item.itemId === itemId) return sum + item.quantity;
    return sum;
  }, 0);
}

export function comboQuantity(items: readonly CartLine[], comboId: string): number {
  return items.reduce((sum, item) => {
    if (item.kind === "combo" && item.comboId === comboId) return sum + item.quantity;
    return sum;
  }, 0);
}

export function lineNotes(line: CartLine, hasNonC: boolean): string[] {
  if (line.kind === "simple") {
    if (line.category === "zone-c") {
      return [hasNonC ? addonLabel(line.listPrice, line.addonPrice) : "單點原價"];
    }
    if (line.category === "cutlet") return ["無附沾醬"];
    if (line.category === "sauce") return ["單點加購"];
    if (line.category === "drink") return ["飲品"];
    return ["快樂點心"];
  }
  if (line.kind === "zone-a") return [describeSauce(line.sauce)];

  const notes = line.chickens.map((chicken) => `${chicken.name}｜沾醬：${describeSauce(chicken.sauce)}`);
  notes.push(`附：${line.friesLabel}`);
  for (const side of line.sides) notes.push(`副食：${side.name}`);
  for (const sauce of line.extraSauces) notes.push(`額外沾醬：${sauce.name}`);
  if (line.includesTruffle) notes.push("附：松露酸奶醬 1 份");
  for (const drink of line.drinks) {
    notes.push(
      isSparklingDrink(drink.itemId)
        ? `飲品：${drink.name}（升級氣泡飲 +$${SPARKLING_UPGRADE_PRICE}）`
        : `飲品：${drink.name}`,
    );
  }
  return notes;
}

export function addSimpleItem(
  lines: readonly CartLine[],
  item: CatalogSimple,
  delta: number,
): CartLine[] {
  if (delta === 0) return [...lines];
  const lineId = `${item.category}:${item.id}`;
  const existing = lines.find((line) => line.lineId === lineId);
  const nextQuantity = (existing?.quantity ?? 0) + delta;
  if (nextQuantity <= 0) return lines.filter((line) => line.lineId !== lineId);
  if (existing) return setLineQuantity(lines, lineId, nextQuantity);

  const created: CartLine =
    item.category === "zone-c"
      ? {
          kind: "simple",
          lineId,
          itemId: item.id,
          name: item.name,
          category: "zone-c",
          listPrice: item.listPrice,
          addonPrice: item.addonPrice,
          quantity: clampQuantity(nextQuantity),
        }
      : {
          kind: "simple",
          lineId,
          itemId: item.id,
          name: item.name,
          category: item.category,
          listPrice: item.price,
          quantity: clampQuantity(nextQuantity),
        };
  return [...lines, created];
}

export function createZoneALine(input: {
  itemId: string;
  name: string;
  basePrice: number;
  sauce: SauceChoice;
  quantity: number;
}): CartLine {
  return {
    kind: "zone-a",
    lineId: `zone-a:${input.itemId}:${input.sauce.kind}:${input.sauce.id}`,
    itemId: input.itemId,
    name: input.name,
    basePrice: input.basePrice,
    sauce: input.sauce,
    quantity: clampQuantity(input.quantity),
  };
}

export function createComboLine(input: {
  combo: ComboDef;
  quantity: number;
  chickens: { itemId: string; name: string; sauce: SauceChoice }[];
  sides: { itemId: string; name: string }[];
  drinks: { itemId: string; name: string }[];
  extraSauces: { id: string; name: string }[];
}): CartLine {
  const chickenKey = input.chickens
    .map((chicken) => `${chicken.itemId}:${chicken.sauce.kind}:${chicken.sauce.id}`)
    .join(",");
  const sideKey = input.sides.map((side) => side.itemId).join(",");
  const drinkKey = input.drinks.map((drink) => drink.itemId).join(",");
  const extraKey = input.extraSauces.map((sauce) => sauce.id).join(",");
  return {
    kind: "combo",
    lineId: `combo:${input.combo.id}:${chickenKey}|${sideKey}|${drinkKey}|${extraKey}`,
    comboId: input.combo.id,
    name: input.combo.name,
    basePrice: input.combo.price,
    quantity: clampQuantity(input.quantity),
    chickens: input.chickens,
    sides: input.sides,
    drinks: input.drinks,
    extraSauces: input.extraSauces,
    friesLabel: input.combo.friesLabel,
    includesTruffle: input.combo.includesTruffle,
  };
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
  return lines.map((line) => (line.lineId === lineId ? withQuantity(line, nextQuantity) : line));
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
  if (input.name.trim().length === 0) errors.name = "請填寫訂購人稱呼";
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
  const hasNonC = cartHasNonC(order.items);
  const itemLines = order.items.flatMap((item, index) => formatLine(item, index + 1, hasNonC));
  const dayLabel = order.pickupDay === "today" ? "當日" : "隔日";

  const userId = oneLine(order.userId);

  return [
    `【CRUNCHiLL 線上預訂單 ${order.pickupCode}】`,
    `訂購人：${name}（${phone}）`,
    `識別碼：${userId.length > 0 ? userId : "無"}`,
    `取餐日期：${dayLabel}（${order.pickupDate}）`,
    `預計取餐：${order.pickupLabel}`,
    "------------------",
    ...itemLines,
    "------------------",
    `總金額：NT$ ${orderTotal(order.items)}（到店現場付款）`,
    `備註：${note.length > 0 ? note : "無"}`,
  ].join("\n");
}

function formatLine(line: CartLine, index: number, hasNonC: boolean): string[] {
  const unit = lineUnitPrice(line, hasNonC);
  const subtotal = unit * line.quantity;
  const title = formatLineTitle(line, hasNonC);
  const head = `${index}. ${title} x${line.quantity} — 單價 $${unit} — 小計 $${subtotal}`;
  if (line.kind !== "combo") return [head];
  return [head, ...lineNotes(line, hasNonC).map((note) => `   · ${note}`)];
}

function formatLineTitle(line: CartLine, hasNonC: boolean): string {
  if (line.kind === "zone-a") return `${line.name}（${describeSauce(line.sauce)}）`;
  if (line.kind === "simple" && line.category === "zone-c" && hasNonC) {
    return `${line.name}（${addonLabel(line.listPrice, line.addonPrice)}）`;
  }
  return line.name;
}

function addonLabel(listPrice: number, addonPrice: number): string {
  return `已享加購價 -$${listPrice - addonPrice}`;
}

function clockSlots(startMinutes: number): PickupSlot[] {
  const slots: PickupSlot[] = [];
  for (let minutes = startMinutes; minutes <= LAST_SLOT_MINUTES; minutes += SLOT_MINUTES) {
    if (minutes >= 24 * 60) break;
    const label = formatClock(minutes);
    slots.push({ value: label, label });
  }
  return slots;
}

function withQuantity(line: CartLine, quantity: number): CartLine {
  if (line.kind === "simple") return { ...line, quantity };
  if (line.kind === "zone-a") return { ...line, quantity };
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
