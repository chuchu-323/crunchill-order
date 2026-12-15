import { connection } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { callGas, gasConfigured } from "@/lib/gas";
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
    return Response.json({
      ok: true,
      store: data.store,
      orders: data.orders,
      strikes: data.strikes,
      report: buildReport(data.orders),
    });
  } catch {
    return Response.json({ ok: false, error: "GAS_ERROR" }, { status: 502 });
  }
}
