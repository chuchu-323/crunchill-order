import type { StoredOrder, StrikeRecord } from "@/lib/reports";

export type StoreStatus = {
  isOpen: boolean;
  closeReason: string;
  updatedAt: string;
  soldOutItems: string[];
  itemNotes: Record<string, string>;
};

export type AuditEntry = {
  at: string;
  actor: string;
  action: string;
  summary: string;
};

export type StatusSnapshot = StoreStatus & {
  isBanned: boolean;
};

export function readStatus(payload: unknown): StatusSnapshot {
  const record = asRecord(payload);
  return {
    isOpen: record.isOpen !== false,
    closeReason: asString(record.closeReason),
    updatedAt: asString(record.updatedAt),
    soldOutItems: asStringList(record.soldOutItems),
    itemNotes: asNotes(record.itemNotes),
    isBanned: record.isBanned === true,
  };
}

export function readAdminPayload(payload: unknown): {
  store: StoreStatus;
  orders: StoredOrder[];
  strikes: StrikeRecord[];
  audits: AuditEntry[];
} {
  const record = asRecord(payload);
  const store = readStatus(record.store ?? record);
  return {
    store: {
      isOpen: store.isOpen,
      closeReason: store.closeReason,
      updatedAt: store.updatedAt,
      soldOutItems: store.soldOutItems,
      itemNotes: store.itemNotes,
    },
    orders: asList(record.orders).map(readOrder).filter((order) => order.id.length > 0),
    strikes: asList(record.strikes).map(readStrike).filter((strike) => strike.value.length > 0 && strike.count > 0),
    audits: asList(record.audits)
      .map(readAudit)
      .filter((entry) => entry.action.length > 0)
      .slice(0, 80),
  };
}

export function readOrderError(payload: unknown): {
  ok: boolean;
  error: string;
  closeReason: string;
  conflictItems: string[];
} {
  const record = asRecord(payload);
  return {
    ok: record.ok === true,
    error: asString(record.error),
    closeReason: asString(record.closeReason),
    conflictItems: asStringList(record.conflictItems),
  };
}

function readOrder(value: unknown): StoredOrder {
  const record = asRecord(value);
  const counts = asList(record.itemCounts)
    .map((item) => {
      const row = asRecord(item);
      return { name: asString(row.name), count: asCount(row.count) };
    })
    .filter((item) => item.name.length > 0 && item.count > 0);
  const fallback = asStringList(record.itemNames).map((name) => ({ name, count: 1 }));
  return {
    id: asString(record.id),
    createdAt: asString(record.createdAt),
    userId: asString(record.userId),
    name: asString(record.name),
    phone: asString(record.phone),
    pickupDate: asString(record.pickupDate),
    pickupLabel: asString(record.pickupLabel),
    itemSummary: asString(record.itemSummary),
    itemCounts: counts.length > 0 ? counts : fallback,
    total: asCount(record.total),
    pieceCount: asCount(record.pieceCount),
    status: normalizeStatus(asString(record.status)),
    note: asString(record.note),
  };
}

function readAudit(value: unknown): AuditEntry {
  const record = asRecord(value);
  return {
    at: asString(record.at),
    actor: asString(record.actor),
    action: asString(record.action),
    summary: asString(record.summary),
  };
}

function readStrike(value: unknown): StrikeRecord {
  const record = asRecord(value);
  const kind = record.kind === "phone" ? "phone" : "userId";
  return { kind, value: asString(record.value), count: asCount(record.count) };
}

function normalizeStatus(status: string): string {
  if (status === "已完成" || status === "已棄單" || status === "待取餐") return status;
  if (status === "正常" || status.length === 0) return "待取餐";
  return status;
}

function asNotes(value: unknown): Record<string, string> {
  const record = asRecord(value);
  const notes: Record<string, string> = {};
  for (const [name, note] of Object.entries(record)) {
    const label = name.trim();
    const text = typeof note === "string" ? note.trim().slice(0, 80) : "";
    if (!label || !text) continue;
    notes[label] = text;
  }
  return notes;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))];
}

function asCount(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number);
}
