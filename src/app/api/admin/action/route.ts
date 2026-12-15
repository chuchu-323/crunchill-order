import { isAdminAuthenticated } from "@/lib/admin-auth";
import { hoursFromPayload, serializeHours } from "@/lib/business-hours";
import { callGas, gasConfigured } from "@/lib/gas";
import { writeBusinessHours } from "@/lib/hours-store";

const ACTIONS = new Set(["set_store_status", "set_sold_out", "mark_noshow", "mark_complete", "unban_user"]);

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

  const action = typeof body.action === "string" ? body.action : "";
  if (action === "set_business_hours") {
    const hours = hoursFromPayload(body.hours);
    if (!hours) return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
    try {
      await writeBusinessHours(hours);
    } catch {
      return Response.json({ ok: false, error: "SAVE_FAILED" }, { status: 500 });
    }
    return Response.json({ ok: true, hours: serializeHours(hours) });
  }

  if (!gasConfigured()) {
    return Response.json({ ok: false, error: "GAS_NOT_CONFIGURED" }, { status: 503 });
  }
  if (!ACTIONS.has(action)) {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }

  const forwarded = sanitize(action, body);
  if (!forwarded) return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });

  try {
    const payload = await callGas(forwarded);
    const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown; error?: unknown }) : {};
    if (record.ok === false) {
      return Response.json({ ok: false, error: typeof record.error === "string" ? record.error : "GAS_ERROR" }, { status: 502 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
}

function sanitize(action: string, body: Record<string, unknown>): Record<string, unknown> | null {
  if (action === "set_store_status") {
    const isOpen = body.isOpen === true;
    const closeReason = typeof body.closeReason === "string" ? body.closeReason.trim().slice(0, 80) : "";
    if (!isOpen && closeReason.length === 0) return null;
    return { action, isOpen, closeReason: isOpen ? "" : closeReason };
  }
  if (action === "set_sold_out") {
    const names = Array.isArray(body.soldOutItems) ? body.soldOutItems : [];
    const soldOutItems = [...new Set(names.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, 200);
    return { action, soldOutItems };
  }
  if (action === "mark_noshow" || action === "mark_complete") {
    const orderId = typeof body.orderId === "string" ? body.orderId.trim().slice(0, 80) : "";
    const createdAt = typeof body.createdAt === "string" ? body.createdAt.trim().slice(0, 40) : "";
    if (!orderId) return null;
    return { action, orderId, createdAt };
  }
  const userId = typeof body.userId === "string" ? body.userId.trim().slice(0, 80) : "";
  const phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "").slice(0, 20) : "";
  if (!userId && !phone) return null;
  return { action: "unban_user", userId, phone };
}
