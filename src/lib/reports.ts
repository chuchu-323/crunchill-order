export type StoredOrder = {
  id: string;
  createdAt: string;
  userId: string;
  name: string;
  phone: string;
  pickupDate: string;
  pickupLabel: string;
  itemSummary: string;
  itemCounts: { name: string; count: number }[];
  total: number;
  pieceCount: number;
  status: string;
  note: string;
};

export type StrikeRecord = {
  kind: "userId" | "phone";
  value: string;
  count: number;
};

export type ShopReport = {
  week: { revenue: number; orders: number };
  month: { revenue: number; orders: number; pieces: number };
  previousMonth: { revenue: number; orders: number; pieces: number };
  mom: { revenuePct: number | null; ordersPct: number | null; piecesPct: number | null };
  itemCompare: { name: string; current: number; previous: number }[];
  itemRanking: { name: string; count: number }[];
  orderHours: number[];
  pickupHours: number[];
};

type CalendarStamp = {
  year: number;
  month: number;
  day: number;
  hour: number;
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

export function buildReport(orders: readonly StoredOrder[], now = new Date()): ShopReport {
  const active = orders.filter((order) => order.status !== "已棄單");
  const today = taipeiStamp(now);
  const weekStart = shiftCalendar(today, today.weekday === 0 ? -6 : 1 - today.weekday);
  const monthKey = today.year * 100 + today.month;
  const previous = today.month === 1 ? { year: today.year - 1, month: 12 } : { year: today.year, month: today.month - 1 };
  const previousKey = previous.year * 100 + previous.month;

  const week = { revenue: 0, orders: 0 };
  const month = { revenue: 0, orders: 0, pieces: 0 };
  const previousMonth = { revenue: 0, orders: 0, pieces: 0 };
  const currentItems = new Map<string, number>();
  const previousItems = new Map<string, number>();
  const orderHours = Array.from({ length: 24 }, () => 0);
  const pickupHours = Array.from({ length: 24 }, () => 0);

  for (const order of active) {
    const created = taipeiStamp(new Date(order.createdAt));
    if (!Number.isFinite(created.year)) continue;
    const createdKey = created.year * 10000 + created.month * 100 + created.day;
    const createdMonth = created.year * 100 + created.month;
    const inWeek = createdKey >= calendarKey(weekStart) && createdKey <= calendarKey(today);
    const inMonth = createdMonth === monthKey;
    const inPrevious = createdMonth === previousKey;

    if (inWeek) {
      week.revenue += order.total;
      week.orders += 1;
    }
    if (inMonth) {
      month.revenue += order.total;
      month.orders += 1;
      month.pieces += order.pieceCount;
      addItems(currentItems, order.itemCounts);
      orderHours[created.hour] = (orderHours[created.hour] ?? 0) + 1;
      const pickupHour = pickupHourOf(order.pickupLabel, created.hour);
      pickupHours[pickupHour] = (pickupHours[pickupHour] ?? 0) + 1;
    }
    if (inPrevious) {
      previousMonth.revenue += order.total;
      previousMonth.orders += 1;
      previousMonth.pieces += order.pieceCount;
      addItems(previousItems, order.itemCounts);
    }
  }

  const names = new Set([...currentItems.keys(), ...previousItems.keys()]);
  const itemCompare = [...names]
    .map((name) => ({
      name,
      current: currentItems.get(name) ?? 0,
      previous: previousItems.get(name) ?? 0,
    }))
    .sort((left, right) => right.current - left.current || right.previous - left.previous || left.name.localeCompare(right.name, "zh-Hant"));

  return {
    week,
    month,
    previousMonth,
    mom: {
      revenuePct: changePct(month.revenue, previousMonth.revenue),
      ordersPct: changePct(month.orders, previousMonth.orders),
      piecesPct: changePct(month.pieces, previousMonth.pieces),
    },
    itemCompare,
    itemRanking: [...currentItems.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, "zh-Hant")),
    orderHours,
    pickupHours,
  };
}

function addItems(target: Map<string, number>, counts: { name: string; count: number }[]) {
  for (const item of counts) {
    if (!item.name || item.count <= 0) continue;
    target.set(item.name, (target.get(item.name) ?? 0) + item.count);
  }
}

function changePct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

function pickupHourOf(label: string, fallbackHour: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(label.trim());
  if (!match) return fallbackHour;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : fallbackHour;
}

function taipeiStamp(date: Date): CalendarStamp {
  if (Number.isNaN(date.getTime())) return { year: Number.NaN, month: 0, day: 0, hour: 0, weekday: 0 };
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(read("hour"));
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    hour: hour === 24 ? 0 : hour,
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
    hour: 0,
    weekday: shifted.getUTCDay(),
  };
}
