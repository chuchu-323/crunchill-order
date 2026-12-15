import {
  COMBO_DRINKS,
  SPARKLING_DRINKS,
  FREE_SAUCES,
  FRIES_NAME,
  TRUFFLE_SAUCE,
  ZONE_A,
  ZONE_C,
  type ComboDef,
} from "@/data/menu";
import type { CartLine } from "@/lib/order";

export function soldOutSet(names: readonly string[]): Set<string> {
  return new Set(names.map((name) => name.trim()).filter((name) => name.length > 0));
}

export function isNamedSoldOut(name: string, soldOut: ReadonlySet<string>): boolean {
  return soldOut.has(name);
}

/** 套餐固定配料或某一必選分類全部售完時，無法完成這份套餐。 */
export function comboPartiallyBlocked(combo: ComboDef, soldOut: ReadonlySet<string>): boolean {
  if (soldOut.has(FRIES_NAME)) return true;
  if (combo.includesTruffle && soldOut.has(TRUFFLE_SAUCE.name)) return true;
  if (ZONE_A.every((item) => soldOut.has(item.name))) return true;
  if (ZONE_C.every((item) => soldOut.has(item.name))) return true;
  const drinkChoices = [...COMBO_DRINKS, ...SPARKLING_DRINKS];
  if (drinkChoices.every((item) => soldOut.has(item.name))) return true;
  if (combo.extraSauceCount > 0 && FREE_SAUCES.every((item) => soldOut.has(item.name))) return true;
  return false;
}

export function namesInLine(line: CartLine): string[] {
  if (line.kind === "simple") return [line.name];
  if (line.kind === "zone-a") return [line.name, line.sauce.name];
  const names = [line.name, FRIES_NAME];
  for (const chicken of line.chickens) {
    names.push(chicken.name, chicken.sauce.name);
  }
  for (const side of line.sides) names.push(side.name);
  for (const drink of line.drinks) names.push(drink.name);
  for (const sauce of line.extraSauces) names.push(sauce.name);
  if (line.includesTruffle) names.push(TRUFFLE_SAUCE.name);
  return names;
}

export function lineHitsSoldOut(line: CartLine, soldOut: ReadonlySet<string>): boolean {
  return namesInLine(line).some((name) => soldOut.has(name));
}

/** 送單時交給後端比對的品項名稱，數量用 itemCounts 另外計算。 */
export function collectItemNames(lines: readonly CartLine[]): string[] {
  return [...new Set(lines.flatMap((line) => namesInLine(line)))];
}

export function collectItemCounts(lines: readonly CartLine[]): { name: string; count: number }[] {
  const totals = new Map<string, number>();
  const add = (name: string, count: number) => {
    totals.set(name, (totals.get(name) ?? 0) + count);
  };
  for (const line of lines) {
    for (const name of namesInLine(line)) add(name, line.quantity);
  }
  return [...totals.entries()].map(([name, count]) => ({ name, count }));
}
