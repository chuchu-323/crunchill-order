import { AUTO_CLOSED_REASON, pastLastPickup, todayClosed, type BusinessHours } from "@/lib/business-hours";
import { callGas, gasConfigured } from "@/lib/gas";
import type { StoreStatus } from "@/lib/shop-records";

export function applyDailyClose(store: StoreStatus, now: Date, hours: BusinessHours): StoreStatus {
  if (todayClosed(now, hours)) {
    return { ...store, isOpen: false, closeReason: store.closeReason || "今日公休" };
  }
  if (pastLastPickup(now, hours)) {
    if (!store.isOpen && store.closeReason && store.closeReason !== AUTO_CLOSED_REASON) return store;
    return { ...store, isOpen: false, closeReason: AUTO_CLOSED_REASON };
  }
  if (store.closeReason === AUTO_CLOSED_REASON) {
    return { ...store, isOpen: true, closeReason: "" };
  }
  return store;
}

export async function syncDailyClose(store: StoreStatus, now: Date, hours: BusinessHours): Promise<StoreStatus> {
  const next = applyDailyClose(store, now, hours);
  if ((next.isOpen !== store.isOpen || next.closeReason !== store.closeReason) && gasConfigured()) {
    try {
      await callGas({
        action: "set_store_status",
        isOpen: next.isOpen,
        closeReason: next.isOpen ? "" : next.closeReason,
        actor: "系統",
      });
    } catch {
      return next;
    }
  }
  return next;
}
