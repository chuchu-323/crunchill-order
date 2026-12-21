import { connection } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { callGas, gasConfigured } from "@/lib/gas";
import { todayClosed } from "@/lib/business-hours";
import { readBusinessHours } from "@/lib/hours-store";
import { buildReport } from "@/lib/reports";
import { readAdminPayload } from "@/lib/shop-records";

export async function GET() {
  await connection();
  if (!(await isAdminAuthenticated())) {
    return Response.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
  }
  if (!gasConfigured()) {
    return Response.json({ ok: false, error: "GAS_NOT_CONFIGURED" }, { status: 503 });
  }
  try {
    const payload = await callGas({ action: "get_admin_data" });
    const data = readAdminPayload(payload);
    const hours = await readBusinessHours();
    const holiday = todayClosed(new Date(), hours);
    const store = holiday
      ? { ...data.store, isOpen: false, closeReason: data.store.closeReason || "今日公休" }
      : data.store.closeReason === "今日公休"
        ? { ...data.store, isOpen: true, closeReason: "" }
        : data.store;
    const orders = [...data.orders].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    return Response.json(
      {
        ok: true,
        store,
        orders,
        strikes: data.strikes,
        audits: data.audits,
        report: buildReport(orders),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
}
