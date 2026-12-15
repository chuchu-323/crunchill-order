import { ASAP_SLOT, type PickupDay, type PickupSlot } from "@/lib/order";

const LEAD_MINUTES = 15;
const SLOT_MINUTES = 15;
/** 最早可取餐 14:15。打烊時間由後台按星期設定，預設最晚 21:45。 */
export const OPEN_MINUTES = 14 * 60 + 15;
export const DEFAULT_CLOSE_MINUTES = 21 * 60 + 45;
const LATEST_CLOSE_MINUTES = 23 * 60 + 45;

export const WEEKDAY_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAY_ORDER)[number];

export type DayHours = {
  closed: boolean;
  closeMinutes: number;
};

export type BusinessHours = Record<Weekday, DayHours>;

export type HoursDayPayload = {
  closed: boolean;
  close: string;
};

export type HoursPayload = Record<Weekday, HoursDayPayload>;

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
  return { closed: false, closeMinutes };
}

export const DEFAULT_HOURS: BusinessHours = {
  mon: { closed: true, closeMinutes: DEFAULT_CLOSE_MINUTES },
  tue: openDay(),
  wed: openDay(),
  thu: openDay(),
  fri: openDay(),
  sat: openDay(),
  sun: openDay(),
};

export function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function closeTimeChoices(): { value: string; label: string }[] {
  const choices: { value: string; label: string }[] = [];
  for (let minutes = OPEN_MINUTES; minutes <= LATEST_CLOSE_MINUTES; minutes += SLOT_MINUTES) {
    const label = formatClock(minutes);
    choices.push({ value: label, label });
  }
  return choices;
}

export function serializeHours(hours: BusinessHours): HoursPayload {
  const payload = {} as HoursPayload;
  for (const key of WEEKDAY_ORDER) {
    const day = hours[key];
    payload[key] = { closed: day.closed, close: formatClock(day.closeMinutes) };
  }
  return payload;
}

export function hoursFromPayload(value: unknown): BusinessHours | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const next = {} as BusinessHours;
  for (const key of WEEKDAY_ORDER) {
    const raw = record[key];
    if (typeof raw !== "object" || raw === null) return null;
    const day = raw as { closed?: unknown; close?: unknown };
    if (typeof day.closed !== "boolean") return null;
    const closeMinutes = parseClose(day.close);
    if (closeMinutes === null) return null;
    next[key] = { closed: day.closed, closeMinutes };
  }
  return next;
}

export function hoursFromResponse(payload: unknown): BusinessHours | null {
  if (typeof payload !== "object" || payload === null) return null;
  return hoursFromPayload((payload as { hours?: unknown }).hours);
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
  const spec = hours[target.weekday];
  const label = WEEKDAY_LABEL[target.weekday];
  if (spec.closed) {
    const when = day === "today" ? "今日" : "隔日";
    return { slots: [], notice: `${when}${label}公休，請改選其他取餐日` };
  }

  const close = spec.closeMinutes;
  if (day === "tomorrow") {
    return { slots: clockSlots(OPEN_MINUTES, close), notice: "" };
  }

  const today = target;
  const lead = today.minutes + LEAD_MINUTES;
  if (lead > close) {
    return { slots: [], notice: "今日可取餐時段已結束，請改選隔日" };
  }

  const includeAsap = today.minutes >= OPEN_MINUTES && lead <= close;
  const rounded = Math.ceil(lead / SLOT_MINUTES) * SLOT_MINUTES;
  const start = Math.max(OPEN_MINUTES, rounded);
  const slots = clockSlots(start, close);
  if (includeAsap) slots.unshift({ ...ASAP_SLOT });
  if (slots.length === 0) {
    return { slots: [], notice: "今日可取餐時段已結束，請改選隔日" };
  }
  return { slots, notice: "" };
}

function parseClose(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hourText, minuteText] = value.split(":");
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  const minutes = hour * 60 + minute;
  if (minutes < OPEN_MINUTES || minutes > LATEST_CLOSE_MINUTES || minutes % SLOT_MINUTES !== 0) return null;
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
