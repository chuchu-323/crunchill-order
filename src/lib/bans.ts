import type { StoredOrder, StrikeRecord } from "@/lib/reports";
import { phoneKey } from "@/lib/regulars";

export type CustomerBan = {
  key: string;
  label: string;
  phones: string[];
  userIds: string[];
  count: number;
  dateKey: string;
};

export function orderDayKey(order: Pick<StoredOrder, "pickupDate" | "createdAt">): string {
  const pickup = order.pickupDate.trim();
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(pickup)) return pickup;
  const created = new Date(order.createdAt);
  if (Number.isNaN(created.getTime())) return "0000/00/00";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(created);
  return parts.replaceAll("-", "/");
}

export function groupBans(orders: readonly StoredOrder[], strikes: readonly StrikeRecord[]): CustomerBan[] {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    const current = parent.get(key);
    if (!current || current === key) {
      parent.set(key, key);
      return key;
    }
    const root = find(current);
    parent.set(key, root);
    return root;
  };
  const unite = (left: string, right: string) => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent.set(rightRoot, leftRoot);
  };

  for (const order of orders) {
    const ids = identityKeys(order.phone, order.userId);
    for (let index = 1; index < ids.length; index += 1) {
      const first = ids[0];
      const next = ids[index];
      if (first && next) unite(first, next);
    }
  }

  const active = strikes.filter((strike) => strike.count > 0 && strikeKey(strike).length > 0);
  for (const strike of active) find(strikeKey(strike));

  const buckets = new Map<string, BanBucket>();
  const bucketFor = (key: string) => {
    const root = find(key);
    const existing = buckets.get(root);
    if (existing) return existing;
    const created: BanBucket = { phones: new Map(), userIds: new Set(), count: 0, name: "", dateKey: "" };
    buckets.set(root, created);
    return created;
  };

  for (const strike of active) {
    const key = strikeKey(strike);
    const bucket = bucketFor(key);
    bucket.count = Math.max(bucket.count, strike.count);
    if (key.startsWith("p:")) bucket.phones.set(key.slice(2), displayPhone(strike.value));
    if (key.startsWith("l:")) bucket.userIds.add(key.slice(2));
  }

  const recent = [...orders].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  for (const order of recent) {
    const ids = identityKeys(order.phone, order.userId);
    if (ids.length === 0) continue;
    const root = find(ids[0] ?? "");
    const bucket = buckets.get(root);
    if (!bucket || !ids.every((id) => find(id) === root)) continue;
    const phone = phoneKey(order.phone);
    const line = order.userId.trim();
    if (phone) bucket.phones.set(phone, order.phone.trim() || displayPhone(order.phone));
    if (line) bucket.userIds.add(line);
    if (!bucket.dateKey) bucket.dateKey = orderDayKey(order);
    if (!bucket.name && order.name.trim()) bucket.name = order.name.trim();
  }

  return [...buckets.values()]
    .filter((bucket) => bucket.count > 0 && (bucket.phones.size > 0 || bucket.userIds.size > 0))
    .map((bucket) => {
      const phones = [...bucket.phones.values()];
      const userIds = [...bucket.userIds];
      const phoneText = phones.join("、");
      const label = bucket.name && phoneText ? `${bucket.name} · ${phoneText}` : bucket.name || phoneText || "LINE 客人";
      const key = `${[...bucket.phones.keys()].sort().join(",")}|${[...userIds].sort().join(",")}`;
      return { key, label, phones, userIds, count: bucket.count, dateKey: bucket.dateKey || "0000/00/00" };
    });
}

type BanBucket = {
  phones: Map<string, string>;
  userIds: Set<string>;
  count: number;
  name: string;
  dateKey: string;
};

function identityKeys(phone: string, userId: string): string[] {
  const ids: string[] = [];
  const normalized = phoneKey(phone);
  const line = userId.trim();
  if (normalized) ids.push(`p:${normalized}`);
  if (line) ids.push(`l:${line}`);
  return ids;
}

function strikeKey(strike: StrikeRecord): string {
  if (strike.kind === "phone") {
    const normalized = phoneKey(strike.value);
    return normalized ? `p:${normalized}` : "";
  }
  const line = strike.value.trim();
  return line ? `l:${line}` : "";
}

function displayPhone(value: string): string {
  const normalized = phoneKey(value);
  if (normalized.length === 9) return `0${normalized}`;
  return value.trim();
}
