import { orderingWindow } from "@/lib/business-hours";
import { readBusinessHours } from "@/lib/hours-store";
import { callGas, gasConfigured } from "@/lib/gas";
import { formatItemDetail, orderAmount } from "@/lib/order";
import { readOrderError } from "@/lib/shop-records";

export async function POST(request: Request) {
  if (!gasConfigured()) {
    return Response.json({ ok: false, error: "GAS_NOT_CONFIGURED" }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = (await request.json()) as unknown;
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }

  const itemNames = stringList(body.itemNames);
  const itemCounts = itemCountsFrom(body.itemCounts, itemNames);
  const phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
  const name = clip(body.name, 40);
  const pickupDate = clip(body.pickupDate, 20);
  const pickupLabel = clip(body.pickupLabel, 40);
  if (!name || !/^09\d{8}$/.test(phone) || itemNames.length === 0) {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }
  const hours = await readBusinessHours();
  if (!orderingWindow(new Date(), hours).open) {
    return Response.json({ ok: false, error: "STORE_CLOSED", closeReason: "線上點餐已截止" }, { status: 409 });
  }

  try {
    const payload = await callGas({
      action: "create_order",
      userId: clip(body.userId, 80),
      name,
      phone,
      pickupDay: body.pickupDay === "tomorrow" ? "tomorrow" : "today",
      pickupDate,
      pickupLabel,
      pickupTime: `${pickupDate} ${pickupLabel}`.trim().slice(0, 80),
      note: clip(body.note, 200),
      pickupCode: clip(body.pickupCode, 20),
      orderText: clip(body.orderText, 4000),
      itemNames,
      itemCounts,
      itemSummary: formatItemDetail(itemCounts).slice(0, 500),
      total: orderAmount(body.total),
      pieceCount: countOf(body.pieceCount),
    });
    const result = readOrderError(payload);
    if (!result.ok) {
      const status = result.error === "BANNED" || result.error === "STORE_CLOSED" || result.error === "ITEM_SOLD_OUT" ? 409 : 502;
      return Response.json(
        {
          ok: false,
          error: result.error || "GAS_ERROR",
          closeReason: result.closeReason,
          conflictItems: result.conflictItems,
        },
        { status },
      );
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
}

function itemCountsFrom(value: unknown, itemNames: string[]): { name: string; count: number }[] {
  if (!Array.isArray(value)) return itemNames.map((name) => ({ name, count: 1 }));
  const counts = value
    .map((item) => {
      const record = typeof item === "object" && item !== null ? (item as { name?: unknown; count?: unknown }) : {};
      const name = typeof record.name === "string" ? record.name.trim() : "";
      return { name, count: countOf(record.count) };
    })
    .filter((item) => item.name.length > 0 && item.count > 0);
  return counts.length > 0 ? counts : itemNames.map((name) => ({ name, count: 1 }));
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, 80);
}

function clip(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function countOf(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number);
}
