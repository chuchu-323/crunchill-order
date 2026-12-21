import { connection } from "next/server";
import { clearPartnerCookie, isAdminAuthenticated, readPartnerId, setPartnerCookie } from "@/lib/admin-auth";
import { callGas, gasConfigured } from "@/lib/gas";
import { buildPartnerSave, isConfigured, isPartnerId, loadPartnerDirectory, replaceOwnPin, staffPinMatches, verifyPin } from "@/lib/partners";
import { requireActor } from "@/lib/partner-gate";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  await connection();
  if (!(await isAdminAuthenticated())) {
    return Response.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401, headers: NO_STORE });
  }
  if (!gasConfigured()) {
    return Response.json({ ok: true, scriptReady: false, configured: false, partners: [], actor: null }, { headers: NO_STORE });
  }
  try {
    const directory = await loadPartnerDirectory();
    if (!directory.ready) {
      return Response.json({ ok: true, scriptReady: false, configured: false, partners: [], actor: null }, { headers: NO_STORE });
    }
    const configured = isConfigured(directory.partners);
    const id = await readPartnerId();
    const partner = configured && id ? directory.partners.find((item) => item.id === id) : undefined;
    const actor = configured && id === "staff"
      ? { id: "staff", name: "STAFF", role: "staff" }
      : partner
        ? { id: partner.id, name: partner.name, role: "partner" }
        : null;
    return Response.json(
      {
        ok: true,
        scriptReady: true,
        configured,
        partners: directory.partners.map(({ id: partnerId, name }) => ({ id: partnerId, name })),
        actor,
      },
      { headers: NO_STORE },
    );
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return Response.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }
  let body: Record<string, unknown> = {};
  try {
    const parsed = (await request.json()) as unknown;
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }
  const action = typeof body.action === "string" ? body.action : "";
  if (action === "lock") {
    await clearPartnerCookie();
    return Response.json({ ok: true });
  }
  if (!gasConfigured()) {
    return Response.json({ ok: false, error: "GAS_NOT_CONFIGURED" }, { status: 503 });
  }

  try {
    if (action === "unlock") return await unlock(body);
    if (action === "unlock_staff") return await unlockStaff(body);
    if (action === "save") return await save(body);
    if (action === "change_pin") return await changePin(body);
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
  return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
}

async function unlock(body: Record<string, unknown>) {
  const id = typeof body.id === "string" ? body.id : "";
  const pin = typeof body.pin === "string" ? body.pin : "";
  if (!isPartnerId(id) || !/^\d{4}$/.test(pin)) {
    return Response.json({ ok: false, error: "INVALID_PIN" }, { status: 401 });
  }
  const directory = await loadPartnerDirectory();
  if (!directory.ready) return Response.json({ ok: false, error: "SCRIPT_OUTDATED" }, { status: 409 });
  const partner = directory.partners.find((item) => item.id === id);
  if (!partner || !verifyPin(pin, partner.pinHash)) {
    return Response.json({ ok: false, error: "INVALID_PIN" }, { status: 401 });
  }
  await setPartnerCookie(partner.id);
  try {
    await callGas({ action: "append_audit", actor: partner.name, label: "登入後台", summary: "以四位數密碼進入" });
  } catch {
    // The partner is already signed in. A missed log line should not block the door.
  }
  return Response.json({ ok: true, actor: { id: partner.id, name: partner.name, role: "partner" } });
}

async function unlockStaff(body: Record<string, unknown>) {
  const pin = typeof body.pin === "string" ? body.pin : "";
  if (!/^\d{4}$/.test(pin) || !staffPinMatches(pin)) {
    return Response.json({ ok: false, error: "INVALID_PIN" }, { status: 401 });
  }
  await setPartnerCookie("staff");
  try {
    await callGas({ action: "append_audit", actor: "STAFF", label: "登入後台", summary: "值班人員進入" });
  } catch {
    // Staff is already signed in. A missed log line should not block the door.
  }
  return Response.json({ ok: true, actor: { id: "staff", name: "STAFF", role: "staff" } });
}

async function save(body: Record<string, unknown>) {
  const directory = await loadPartnerDirectory();
  if (!directory.ready) return Response.json({ ok: false, error: "SCRIPT_OUTDATED" }, { status: 409 });
  const actor = await requireActor();
  if (!actor.ok) return Response.json({ ok: false, error: actor.error }, { status: actor.status });
  if (actor.role === "staff") return Response.json({ ok: false, error: "STAFF_FORBIDDEN" }, { status: 403 });
  if (isConfigured(directory.partners) && !actor.name) {
    return Response.json({ ok: false, error: "PARTNER_REQUIRED" }, { status: 401 });
  }
  const built = buildPartnerSave(body.partners, directory.partners);
  if ("error" in built) return Response.json({ ok: false, error: built.error }, { status: 400 });
  const payload = await callGas({
    action: "save_partners",
    actor: actor.name || "初始設定",
    partners: built.partners,
  });
  const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown }) : {};
  if (record.ok === false) return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  await clearPartnerCookie();
  return Response.json({ ok: true });
}

async function changePin(body: Record<string, unknown>) {
  const pin = typeof body.pin === "string" ? body.pin : "";
  const directory = await loadPartnerDirectory();
  if (!directory.ready) return Response.json({ ok: false, error: "SCRIPT_OUTDATED" }, { status: 409 });
  const actor = await requireActor();
  if (!actor.ok || !actor.name || actor.role === "staff") return Response.json({ ok: false, error: "PARTNER_REQUIRED" }, { status: 401 });
  const id = await readPartnerId();
  if (!id || !isPartnerId(id)) return Response.json({ ok: false, error: "PARTNER_REQUIRED" }, { status: 401 });
  const built = replaceOwnPin(directory.partners, id, pin);
  if ("error" in built) return Response.json({ ok: false, error: built.error }, { status: 400 });
  const payload = await callGas({
    action: "save_partners",
    actor: actor.name,
    summary: "更改自己的四位數密碼",
    partners: built.partners,
  });
  const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown }) : {};
  if (record.ok === false) return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  return Response.json({ ok: true });
}
