import { readPartnerId } from "@/lib/admin-auth";
import { gasConfigured } from "@/lib/gas";
import { isConfigured, isPartnerId, loadPartnerDirectory } from "@/lib/partners";

export type ActorGate =
  | { ok: true; name: string; role: "partner" | "staff" | "open" }
  | { ok: false; status: 401; error: "PARTNER_REQUIRED" }
  | { ok: false; status: 502; error: "GAS_ERROR" };

export async function requireActor(): Promise<ActorGate> {
  if (!gasConfigured()) return { ok: true, name: "", role: "open" };
  try {
    const directory = await loadPartnerDirectory();
    if (!directory.ready || !isConfigured(directory.partners)) return { ok: true, name: "", role: "open" };
    const id = await readPartnerId();
    if (id === "staff") return { ok: true, name: "STAFF", role: "staff" };
    if (!id || !isPartnerId(id)) return { ok: false, status: 401, error: "PARTNER_REQUIRED" };
    const partner = directory.partners.find((item) => item.id === id);
    if (!partner) return { ok: false, status: 401, error: "PARTNER_REQUIRED" };
    return { ok: true, name: partner.name, role: "partner" };
  } catch {
    return { ok: false, status: 502, error: "GAS_ERROR" };
  }
}
