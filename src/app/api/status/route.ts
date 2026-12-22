import { connection } from "next/server";
import { readBusinessHours } from "@/lib/hours-store";
import { applyDailyClose, syncDailyClose } from "@/lib/store-clock";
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
  if (!gasConfigured()) {
    try {
      const hours = await readBusinessHours();
      return Response.json({ ok: true, ...applyDailyClose({ ...OPEN_SNAPSHOT }, new Date(), hours) });
    } catch {
      return Response.json(OPEN_SNAPSHOT);
    }
  }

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
    const hours = await readBusinessHours();
    const status = await syncDailyClose(readStatus(payload), new Date(), hours);
    return Response.json({ ok: true, ...status });
  } catch (error) {
    if (error instanceof GasNotConfiguredError) return Response.json(OPEN_SNAPSHOT);
    try {
      const hours = await readBusinessHours();
      return Response.json({ ok: true, ...applyDailyClose({ ...OPEN_SNAPSHOT }, new Date(), hours) });
    } catch {
      return Response.json(OPEN_SNAPSHOT);
    }
  }
}
