import { adminConfigured, clearPartnerCookie, credentialsMatch, setAdminCookie } from "@/lib/admin-auth";

export async function POST(request: Request) {
  if (!adminConfigured()) {
    return Response.json({ ok: false, error: "ADMIN_NOT_CONFIGURED" }, { status: 503 });
  }
  let username = "";
  let password = "";
  try {
    const body = (await request.json()) as { username?: unknown; password?: unknown };
    username = typeof body.username === "string" ? body.username : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return Response.json({ ok: false, error: "BAD_REQUEST" }, { status: 400 });
  }
  if (!credentialsMatch(username, password)) {
    return Response.json({ ok: false, error: "INVALID_LOGIN" }, { status: 401 });
  }
  await clearPartnerCookie();
  await setAdminCookie();
  return Response.json({ ok: true });
}
