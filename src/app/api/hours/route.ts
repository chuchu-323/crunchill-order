import { connection } from "next/server";
import { serializeHours } from "@/lib/business-hours";
import { readBusinessHours } from "@/lib/hours-store";

export async function GET() {
  await connection();
  const hours = await readBusinessHours();
  return Response.json({ ok: true, hours: serializeHours(hours) });
}
