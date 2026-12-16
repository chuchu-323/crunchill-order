import type { StoredOrder, StrikeRecord } from "@/lib/reports";

export type RegularMark = {
  regular: boolean;
  week: number;
  month: number;
};

type CalendarStamp = {
  year: number;
  month: number;
  day: number;
  weekday: number;
};

const WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function phoneKey(value: string): string {
  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("886") ? digits.slice(3) : digits;
  return local.replace(/^0+/, "");
}

export function regularMarks(
  orders: readonly StoredOrder[],
  strikes: readonly StrikeRecord[],
  now = new Date(),
): Map<string, RegularMark> {
  const marks = new Map<string, RegularMark>();
  for (const order of orders) {
    marks.set(orderKey(order), regularMarkFor(order, orders, strikes, now));
  }
  return marks;
}

export function orderKey(order: Pick<StoredOrder, "id" | "createdAt">): string {
  return `${order.id}\n${order.createdAt}`;
}

function regularMarkFor(
  order: StoredOrder,
  orders: readonly StoredOrder[],
  strikes: readonly StrikeRecord[],
  now: Date,
): RegularMark {
  const phone = phoneKey(order.phone);
  const line = order.userId.trim();
  if (!phone && !line) return { regular: false, week: 0, month: 0 };

  const today = taipeiStamp(now);
  if (!Number.isFinite(today.year)) return { regular: false, week: 0, month: 0 };
  const weekStartKey = calendarKey(shiftCalendar(today, today.weekday === 0 ? -6 : 1 - today.weekday));
  const todayKey = calendarKey(today);
  const monthKey = today.year * 100 + today.month;
  let week = 0;
  let month = 0;

  for (const other of orders) {
    if (other.status === "已棄單") continue;
    if (!sameSource(phone, line, other)) continue;
    const created = taipeiStamp(new Date(other.createdAt));
    if (!Number.isFinite(created.year)) continue;
    const createdKey = calendarKey(created);
    if (createdKey >= weekStartKey && createdKey <= todayKey) week += 1;
    if (created.year * 100 + created.month === monthKey) month += 1;
  }

  const strikesOnPerson = personStrikes(phone, line, strikes);
  const regular = (week > 4 && strikesOnPerson === 0) || (month >= 15 && strikesOnPerson < 2);
  return { regular, week, month };
}

function sameSource(phone: string, line: string, order: StoredOrder): boolean {
  if (phone && phoneKey(order.phone) === phone) return true;
  if (line && order.userId.trim() === line) return true;
  return false;
}

function personStrikes(phone: string, line: string, strikes: readonly StrikeRecord[]): number {
  let highest = 0;
  for (const strike of strikes) {
    if (strike.kind === "phone" && phone && phoneKey(strike.value) === phone) highest = Math.max(highest, strike.count);
    if (strike.kind === "userId" && line && strike.value.trim() === line) highest = Math.max(highest, strike.count);
  }
  return highest;
}

function taipeiStamp(date: Date): CalendarStamp {
  if (Number.isNaN(date.getTime())) return { year: Number.NaN, month: 0, day: 0, weekday: 0 };
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    weekday: WEEKDAY[read("weekday")] ?? 0,
  };
}

function calendarKey(stamp: Pick<CalendarStamp, "year" | "month" | "day">): number {
  return stamp.year * 10000 + stamp.month * 100 + stamp.day;
}

function shiftCalendar(stamp: CalendarStamp, days: number): CalendarStamp {
  const shifted = new Date(Date.UTC(stamp.year, stamp.month - 1, stamp.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
  };
}
