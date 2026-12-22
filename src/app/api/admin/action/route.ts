import { isAdminAuthenticated } from "@/lib/admin-auth";
import { hoursFromPayload, serializeHours, todayClosed } from "@/lib/business-hours";
import { callGas, gasConfigured } from "@/lib/gas";
import { writeBusinessHours } from "@/lib/hours-store";
import { requireActor } from "@/lib/partner-gate";

const ACTIONS = new Set(["set_store_status", "set_sold_out", "set_item_notes", "mark_noshow", "mark_complete", "update_order", "delete_order", "unban_user"]);
const STAFF_ACTIONS = new Set(["set_store_status", "set_sold_out", "mark_complete"]);

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return Response.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = (await request.json()) as unknown;
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }

  const actor = await requireActor();
  if (!actor.ok) return Response.json({ ok: false, error: actor.error }, { status: actor.status });

  const action = typeof body.action === "string" ? body.action : "";
  if (actor.role === "staff" && !STAFF_ACTIONS.has(action)) {
    return Response.json({ ok: false, error: "STAFF_FORBIDDEN" }, { status: 403 });
  }
  if (action === "set_business_hours") {
    const hours = hoursFromPayload(body.hours);
    if (!hours) return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
    try {
      await writeBusinessHours(hours, actor.name);
    } catch {
      return Response.json({ ok: false, error: "SAVE_FAILED" }, { status: 500 });
    }
    if (todayClosed(new Date(), hours) && gasConfigured()) {
      try {
        await callGas({ action: "set_store_status", isOpen: false, closeReason: "今日公休", actor: actor.name });
      } catch {
        // Hours are already saved. The next status read still treats a closed weekday as 休息中.
      }
    }
    if (actor.name) {
      try {
        await callGas({ action: "append_audit", actor: actor.name, label: "門市營運時間", summary: "更新每天最晚取餐" });
      } catch {
        return Response.json({ ok: true, hours: serializeHours(hours), audit: false });
      }
    }
    return Response.json({ ok: true, hours: serializeHours(hours) });
  }

  if (!gasConfigured()) {
    return Response.json({ ok: false, error: "GAS_NOT_CONFIGURED" }, { status: 503 });
  }
  if (!ACTIONS.has(action)) {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }

  if (action === "unban_user") {
    const phones = uniqueValues(body.phones, body.phone).map((value) => value.replace(/\D/g, "").slice(0, 20)).filter(Boolean);
    const userIds = uniqueValues(body.userIds, body.userId).map((value) => value.slice(0, 80)).filter(Boolean);
    if (phones.length === 0 && userIds.length === 0) return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
    try {
      for (const phone of phones) {
        const failed = await runGas({ action: "unban_user", phone, userId: "", actor: actor.name });
        if (failed) return failed;
      }
      for (const userId of userIds) {
        const failed = await runGas({ action: "unban_user", phone: "", userId, actor: actor.name });
        if (failed) return failed;
      }
    } catch {
      return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
    }
    return Response.json({ ok: true });
  }

  const forwarded = sanitize(action, body, actor.name);
  if (!forwarded) return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });

  try {
    const payload = await callGas(forwarded);
    const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown; error?: unknown; isOpen?: unknown; closeReason?: unknown; updatedAt?: unknown }) : {};
    if (record.ok === false) {
      return Response.json({ ok: false, error: typeof record.error === "string" ? record.error : "GAS_ERROR" }, { status: 502 });
    }
    if (action === "set_store_status" && typeof record.isOpen === "boolean") {
      return Response.json({
        ok: true,
        isOpen: record.isOpen,
        closeReason: typeof record.closeReason === "string" ? record.closeReason : "",
        updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
      });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
}

function sanitize(action: string, body: Record<string, unknown>, actor: string): Record<string, unknown> | null {
  if (action === "set_store_status") {
    const isOpen = body.isOpen === true;
    const closeReason = typeof body.closeReason === "string" ? body.closeReason.trim().slice(0, 80) : "";
    if (!isOpen && closeReason.length === 0) return null;
    return { action, isOpen, closeReason: isOpen ? "" : closeReason, actor };
  }
  if (action === "set_sold_out") {
    const names = Array.isArray(body.soldOutItems) ? body.soldOutItems : [];
    const soldOutItems = [...new Set(names.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, 200);
    return { action, soldOutItems, actor };
  }
  if (action === "set_item_notes") {
    const notes = cleanNotes(body.notes);
    return { action, notes, actor };
  }
  if (action === "update_order") {
    const orderId = typeof body.orderId === "string" ? body.orderId.trim().slice(0, 80) : "";
    const createdAt = typeof body.createdAt === "string" ? body.createdAt.trim().slice(0, 40) : "";
    const itemSummary = typeof body.itemSummary === "string" ? body.itemSummary.trim().slice(0, 500) : "";
    const total = Number(body.total);
    if (!orderId || !itemSummary || !Number.isFinite(total) || total < 0) return null;
    return { action, orderId, createdAt, itemSummary, total: Math.round(total), actor };
  }
  if (action === "mark_noshow" || action === "mark_complete" || action === "delete_order") {
    const orderId = typeof body.orderId === "string" ? body.orderId.trim().slice(0, 80) : "";
    const createdAt = typeof body.createdAt === "string" ? body.createdAt.trim().slice(0, 40) : "";
    if (!orderId) return null;
    return { action, orderId, createdAt, actor };
  }
  return null;
}

function cleanNotes(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const notes: Record<string, string> = {};
  for (const [name, note] of Object.entries(value as Record<string, unknown>)) {
    const label = name.trim().slice(0, 40);
    const text = typeof note === "string" ? note.trim().slice(0, 80) : "";
    if (!label || !text) continue;
    notes[label] = text;
  }
  return notes;
}

function uniqueValues(many: unknown, one: unknown): string[] {
  const source = Array.isArray(many) ? many : [];
  const values = [...source, one];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const text = value.trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
  }
  return [...seen].slice(0, 30);
}

async function runGas(body: Record<string, unknown>): Promise<Response | null> {
  const payload = await callGas(body);
  const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown; error?: unknown }) : {};
  if (record.ok === false) {
    return Response.json({ ok: false, error: typeof record.error === "string" ? record.error : "GAS_ERROR" }, { status: 502 });
  }
  return null;
}
