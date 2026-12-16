import { clearAdminCookie, clearPartnerCookie } from "@/lib/admin-auth";

export async function POST() {
  await clearPartnerCookie();
  await clearAdminCookie();
  return Response.json({ ok: true });
}
