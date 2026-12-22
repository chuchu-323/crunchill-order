import { ASAP_SLOT, type PickupDay, type PickupSlot } from "@/lib/order";

const LEAD_MINUTES = 15;
const SLOT_MINUTES = 15;
/** 沒有單獨設定的日期，沿用每週預設。預設最早 14:15、最晚 21:45。線上點餐在最晚取餐前 30 分鐘截止。 */
export const OPEN_MINUTES = 14 * 60 + 15;
export const DEFAULT_CLOSE_MINUTES = 21 * 60 + 45;
export const ORDER_CUTOFF_MINUTES = 30;
const EARLIEST_OPEN_MINUTES = 11 * 60;
const LATEST_CLOSE_MINUTES = 23 * 60 + 45;

export const WEEKDAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAY_ORDER)[number];

export type DayHours = {
  closed: boolean;
  openMinutes: number;
  closeMinutes: number;
};

export type BusinessHours = {
  weekly: Record<Weekday, DayHours>;
  dates: Record<string, DayHours>;
};

export type HoursDayPayload = {
  closed: boolean;
  open: string;
  close: string;
};

export type HoursPayload = {
  weekly: Record<Weekday, HoursDayPayload>;
  dates: Record<string, HoursDayPayload>;
};

const WEEKDAY_FROM_SHORT: Record<string, Weekday> = {
  Sun: "sun",
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
};

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  mon: "週一",
  tue: "週二",
  wed: "週三",
  thu: "週四",
  fri: "週五",
  sat: "週六",
  sun: "週日",
};

function openDay(closeMinutes = DEFAULT_CLOSE_MINUTES): DayHours {
  return { closed: false, openMinutes: OPEN_MINUTES, closeMinutes };
}

export const DEFAULT_WEEKLY: Record<Weekday, DayHours> = {
  mon: { closed: true, openMinutes: OPEN_MINUTES, closeMinutes: DEFAULT_CLOSE_MINUTES },
  tue: openDay(),
  wed: openDay(),
  thu: openDay(),
  fri: openDay(),
  sat: openDay(),
  sun: openDay(),
};

export const DEFAULT_HOURS: BusinessHours = {
  weekly: DEFAULT_WEEKLY,
  dates: {},
};

export function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function closeTimeChoices(): { value: string; label: string }[] {
  const choices: { value: string; label: string }[] = [];
  for (let minutes = EARLIEST_OPEN_MINUTES; minutes <= LATEST_CLOSE_MINUTES; minutes += SLOT_MINUTES) {
    const label = formatClock(minutes);
    choices.push({ value: label, label });
  }
  return choices;
}

export function serializeDay(day: DayHours): HoursDayPayload {
  return { closed: day.closed, open: formatClock(day.openMinutes), close: formatClock(day.closeMinutes) };
}

export function serializeHours(hours: BusinessHours): HoursPayload {
  const weekly = {} as Record<Weekday, HoursDayPayload>;
  for (const key of WEEKDAY_ORDER) weekly[key] = serializeDay(hours.weekly[key]);
  const dates: Record<string, HoursDayPayload> = {};
  for (const [dateKey, day] of Object.entries(hours.dates)) dates[dateKey] = serializeDay(day);
  return { weekly, dates };
}

export function hoursFromPayload(value: unknown): BusinessHours | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const weeklySource = record.weekly ?? (record.mon ? record : null);
  const weekly = weeklyFromPayload(weeklySource);
  if (!weekly) return null;
  const dates: Record<string, DayHours> = {};
  if (record.dates !== undefined) {
    if (typeof record.dates !== "object" || record.dates === null || Array.isArray(record.dates)) return null;
    for (const [dateKey, raw] of Object.entries(record.dates as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
      const day = dayFromPayload(raw);
      if (!day) return null;
      dates[dateKey] = day;
    }
  }
  return { weekly, dates };
}

export function hoursFromResponse(payload: unknown): BusinessHours | null {
  if (typeof payload !== "object" || payload === null) return null;
  return hoursFromPayload((payload as { hours?: unknown }).hours);
}

export function dateKeyFromParts(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function taipeiDateKey(now: Date, day: PickupDay = "today"): string {
  const clock = targetClock(now, day);
  return dateKeyFromParts(clock.year, clock.month, clock.day);
}

export function hoursForDate(hours: BusinessHours, dateKey: string): DayHours {
  const override = hours.dates[dateKey];
  if (override) return override;
  return hours.weekly[weekdayFromDateKey(dateKey)];
}

export function taipeiDateLabel(now: Date, day: PickupDay): string {
  const clock = targetClock(now, day);
  const month = String(clock.month).padStart(2, "0");
  const date = String(clock.day).padStart(2, "0");
  return `${clock.year}/${month}/${date}`;
}

export function pickupPlan(
  now: Date,
  day: PickupDay,
  hours: BusinessHours,
): { slots: PickupSlot[]; notice: string } {
  const target = targetClock(now, day);
  const dateKey = dateKeyFromParts(target.year, target.month, target.day);
  const spec = hoursForDate(hours, dateKey);
  if (spec.closed) {
    const when = day === "today" ? "今日" : "隔日";
    return { slots: [], notice: `${when}公休，請改選其他取餐日` };
  }

  const close = spec.closeMinutes;
  const open = spec.openMinutes;
  if (day === "tomorrow") {
    return { slots: clockSlots(open, close), notice: "" };
  }

  if (target.minutes >= close - ORDER_CUTOFF_MINUTES) {
    return { slots: [], notice: `今日線上點餐已於 ${formatClock(close - ORDER_CUTOFF_MINUTES)} 截止` };
  }
  const lead = target.minutes + LEAD_MINUTES;
  if (lead > close) {
    return { slots: [], notice: "今日可取餐時段已結束，請改選隔日" };
  }

  const includeAsap = target.minutes >= open && lead <= close;
  const rounded = Math.ceil(lead / SLOT_MINUTES) * SLOT_MINUTES;
  const start = Math.max(open, rounded);
  const slots = clockSlots(start, close);
  if (includeAsap) slots.unshift({ ...ASAP_SLOT });
  if (slots.length === 0) {
    return { slots: [], notice: "今日可取餐時段已結束，請改選隔日" };
  }
  return { slots, notice: "" };
}

export const AUTO_CLOSED_REASON = "已過最後取餐時間";
export const AUTO_MORNING_REASON = "尚未到中午12點";
export const AUTO_OPEN_MINUTES = 12 * 60;

export function todayClosed(now: Date, hours: BusinessHours): boolean {
  return hoursForDate(hours, taipeiDateKey(now, "today")).closed;
}

export function pastLastPickup(now: Date, hours: BusinessHours): boolean {
  const clock = taipeiClock(now);
  const spec = hoursForDate(hours, dateKeyFromParts(clock.year, clock.month, clock.day));
  if (spec.closed) return false;
  return clock.minutes > spec.closeMinutes;
}

export function beforeAutoOpen(now: Date): boolean {
  return taipeiClock(now).minutes < AUTO_OPEN_MINUTES;
}

export function isAutoCloseReason(reason: string): boolean {
  return reason === AUTO_CLOSED_REASON || reason === AUTO_MORNING_REASON;
}

export function orderingWindow(now: Date, hours: BusinessHours): { open: boolean; notice: string } {
  const clock = taipeiClock(now);
  const spec = hoursForDate(hours, dateKeyFromParts(clock.year, clock.month, clock.day));
  if (spec.closed) return { open: false, notice: "今日公休，菜單僅供瀏覽" };
  if (clock.minutes < AUTO_OPEN_MINUTES) {
    return { open: false, notice: "今日中午 12:00 前暫停線上點餐，菜單僅供瀏覽" };
  }
  const cutoff = spec.closeMinutes - ORDER_CUTOFF_MINUTES;
  if (clock.minutes >= cutoff) {
    return { open: false, notice: `今日線上點餐已於 ${formatClock(cutoff)} 截止，菜單僅供瀏覽` };
  }
  return { open: true, notice: "" };
}

function weeklyFromPayload(value: unknown): Record<Weekday, DayHours> | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const next = {} as Record<Weekday, DayHours>;
  for (const key of WEEKDAY_ORDER) {
    const day = dayFromPayload(record[key]);
    if (!day) return null;
    next[key] = day;
  }
  return next;
}

function dayFromPayload(value: unknown): DayHours | null {
  if (typeof value !== "object" || value === null) return null;
  const day = value as { closed?: unknown; open?: unknown; close?: unknown };
  if (typeof day.closed !== "boolean") return null;
  const closeMinutes = parseClock(day.close);
  const openMinutes = day.open === undefined ? OPEN_MINUTES : parseClock(day.open);
  if (closeMinutes === null || openMinutes === null || openMinutes >= closeMinutes) return null;
  return { closed: day.closed, openMinutes, closeMinutes };
}

function parseClock(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  const minutes = hour * 60 + minute;
  if (minutes < EARLIEST_OPEN_MINUTES || minutes > LATEST_CLOSE_MINUTES || minutes % SLOT_MINUTES !== 0) return null;
  return minutes;
}

function clockSlots(startMinutes: number, closeMinutes: number): PickupSlot[] {
  const slots: PickupSlot[] = [];
  for (let minutes = startMinutes; minutes <= closeMinutes; minutes += SLOT_MINUTES) {
    const label = formatClock(minutes);
    slots.push({ value: label, label });
  }
  return slots;
}

function weekdayFromDateKey(dateKey: string): Weekday {
  const [yearText, monthText, dayText] = dateKey.split("-");
  const utc = Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText), 4, 0, 0);
  return taipeiClock(new Date(utc)).weekday;
}

type TaipeiClock = {
  weekday: Weekday;
  minutes: number;
  year: number;
  month: number;
  day: number;
};

function targetClock(now: Date, day: PickupDay): TaipeiClock {
  const instant = day === "tomorrow" ? new Date(now.getTime() + 24 * 60 * 60 * 1000) : now;
  return taipeiClock(instant);
}

function taipeiClock(now: Date): TaipeiClock {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(now)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  const hour = Number(bag.hour);
  const minute = Number(bag.minute);
  return {
    weekday: WEEKDAY_FROM_SHORT[bag.weekday ?? ""] ?? "sun",
    minutes: (Number.isFinite(hour) ? hour % 24 : 0) * 60 + (Number.isFinite(minute) ? minute : 0),
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
  };
}
