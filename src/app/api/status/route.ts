import { connection } from "next/server";
import { todayClosed } from "@/lib/business-hours";
import { readBusinessHours } from "@/lib/hours-store";
import { callGas, GasNotConfiguredError, gasConfigured } from "@/lib/gas";
import { readStatus } from "@/lib/shop-records";

const OPEN_SNAPSHOT = {
  ok: true,
  isOpen: true,
  closeReason: "",
  soldOutItems: [] as string[],
  itemNotes: {} as Record<string, string>,
  isBanned: false,
  updatedAt: "",
};

export async function POST(request: Request) {
  await connection();
  if (!gasConfigured()) return Response.json(OPEN_SNAPSHOT);

  let userId = "";
  let phone = "";
  try {
    const body = (await request.json()) as { userId?: unknown; phone?: unknown };
    userId = typeof body.userId === "string" ? body.userId.trim() : "";
    phone = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
  } catch {
    userId = "";
    phone = "";
  }

  try {
    const payload = await callGas({ action: "check_status", userId, phone });
    const status = readStatus(payload);
    const hours = await readBusinessHours();
    if (todayClosed(new Date(), hours)) {
      return Response.json({ ok: true, ...status, isOpen: false, closeReason: status.closeReason || "今日公休" });
    }
    if (status.closeReason === "今日公休") {
      return Response.json({ ok: true, ...status, isOpen: true, closeReason: "" });
    }
    return Response.json({ ok: true, ...status });
  } catch (error) {
    if (error instanceof GasNotConfiguredError) return Response.json(OPEN_SNAPSHOT);
    return Response.json(OPEN_SNAPSHOT);
  }
}
