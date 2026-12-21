import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { callGas } from "@/lib/gas";

export type PartnerId = "1" | "2" | "3";

export type PartnerPublic = {
  id: PartnerId;
  name: string;
};

export type PartnerStored = PartnerPublic & {
  pinHash: string;
};

const IDS: readonly PartnerId[] = ["1", "2", "3"];

const STAFF_PIN = "1218";

export function staffPinMatches(pin: string): boolean {
  const left = Buffer.from(pin);
  const right = Buffer.from(STAFF_PIN);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function isPartnerId(value: string): value is PartnerId {
  return value === "1" || value === "2" || value === "3";
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  try {
    const actual = scryptSync(pin, salt, 32);
    const expected = Buffer.from(hash, "hex");
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function isConfigured(partners: readonly PartnerStored[]): boolean {
  const ids = new Set(partners.map((partner) => partner.id));
  return IDS.every((id) => ids.has(id));
}

export async function loadPartnerDirectory(): Promise<{ ready: true; partners: PartnerStored[] } | { ready: false }> {
  const payload = await callGas({ action: "get_partners" });
  const record = asRecord(payload);
  if (record.error === "UNKNOWN_ACTION") return { ready: false };
  if (record.ok === false) throw new Error("GAS_ERROR");
  return { ready: true, partners: parseStored(record.partners) };
}

export function replaceOwnPin(
  existing: readonly PartnerStored[],
  id: PartnerId,
  pin: string,
): { partners: PartnerStored[] } | { error: "PIN_TAKEN" | "BAD_REQUEST" } {
  if (!/^\d{4}$/.test(pin) || !isConfigured(existing)) return { error: "BAD_REQUEST" };
  if (staffPinMatches(pin)) return { error: "PIN_TAKEN" };
  const self = existing.find((partner) => partner.id === id);
  if (!self) return { error: "BAD_REQUEST" };
  for (const partner of existing) {
    if (partner.id !== id && verifyPin(pin, partner.pinHash)) return { error: "PIN_TAKEN" };
  }
  const pinHash = hashPin(pin);
  return {
    partners: existing.map((partner) => (partner.id === id ? { ...partner, pinHash } : { id: partner.id, name: partner.name, pinHash: partner.pinHash })),
  };
}

export function buildPartnerSave(
  input: unknown,
  existing: readonly PartnerStored[],
): { partners: PartnerStored[] } | { error: "PIN_REQUIRED" | "PIN_TAKEN" | "BAD_REQUEST" } {
  if (!Array.isArray(input)) return { error: "BAD_REQUEST" };
  const slots: { id: PartnerId; name: string; pin: string | null }[] = [];
  for (const id of IDS) {
    const row = input.find((item) => asRecord(item).id === id);
    if (!row) return { error: "BAD_REQUEST" };
    const record = asRecord(row);
    const name = asString(record.name).slice(0, 20);
    if (!name) return { error: "BAD_REQUEST" };
    const pinRaw = typeof record.pin === "string" ? record.pin.trim() : "";
    if (pinRaw.length === 0) {
      slots.push({ id, name, pin: null });
      continue;
    }
    if (!/^\d{4}$/.test(pinRaw)) return { error: "BAD_REQUEST" };
    if (staffPinMatches(pinRaw)) return { error: "PIN_TAKEN" };
    slots.push({ id, name, pin: pinRaw });
  }

  const freshPins = slots.flatMap((slot) => (slot.pin ? [slot.pin] : []));
  if (new Set(freshPins).size !== freshPins.length) return { error: "PIN_TAKEN" };

  const next: { id: PartnerId; name: string; pinHash: string; pin: string | null }[] = [];
  for (const slot of slots) {
    const previous = existing.find((partner) => partner.id === slot.id);
    if (!slot.pin) {
      if (!previous) return { error: "PIN_REQUIRED" };
      next.push({ id: slot.id, name: slot.name, pinHash: previous.pinHash, pin: null });
      continue;
    }
    next.push({ id: slot.id, name: slot.name, pinHash: hashPin(slot.pin), pin: slot.pin });
  }

  for (const slot of next) {
    if (!slot.pin) continue;
    for (const other of next) {
      if (other.id === slot.id || other.pin) continue;
      if (verifyPin(slot.pin, other.pinHash)) return { error: "PIN_TAKEN" };
    }
  }

  return { partners: next.map(({ id, name, pinHash }) => ({ id, name, pinHash })) };
}

function parseStored(value: unknown): PartnerStored[] {
  if (!Array.isArray(value)) return [];
  const partners: PartnerStored[] = [];
  for (const item of value) {
    const record = asRecord(item);
    const id = asString(record.id);
    const name = asString(record.name).slice(0, 20);
    const pinHash = asString(record.pinHash);
    if (!isPartnerId(id) || !name || !pinHash.startsWith("scrypt$")) continue;
    if (partners.some((partner) => partner.id === id)) continue;
    partners.push({ id, name, pinHash });
  }
  return partners;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
