"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { type CatalogSimple, type ComboDef, type ZoneAItem } from "@/data/menu";
import { collectItemCounts, collectItemNames, soldOutSet } from "@/lib/availability";
import { closeLiffWindow, deliverOrder, startLiff } from "@/lib/liff";
import {
  DEFAULT_HOURS,
  hoursFromResponse,
  orderingWindow,
  pickupPlan,
  taipeiDateLabel,
  type BusinessHours,
} from "@/lib/business-hours";
import {
  addSimpleItem,
  createComboLine,
  createPickupCode,
  createZoneALine,
  formatOrderText,
  hasCheckoutErrors,
  orderCount,
  orderAmount,
  orderTotal,
  setLineQuantity,
  upsertLine,
  validateCheckout,
  type CartLine,
  type CheckoutErrors,
  type PickupDay,
  type PickupSlot,
} from "@/lib/order";
import { CartDrawer } from "@/components/cart-drawer";
import { ComboSheet } from "@/components/combo-sheet";
import { FreshnessMarquee } from "@/components/freshness-marquee";
import { MenuBoard } from "@/components/menu-board";
import { OrderComplete } from "@/components/order-complete";
import { ShopGate } from "@/components/shop-gate";
import { SiteHeader, type HeaderProfile } from "@/components/site-header";
import { ZoneASheet } from "@/components/zone-a-sheet";

const NAME_KEY = "crunchill.customerName";
const PHONE_KEY = "crunchill.customerPhone";

type ShopAccess = "checking" | "open" | "closed" | "banned";

type CompletedOrder = {
  mode: "line" | "preview";
  pickupCode: string;
  orderText: string;
};

type Toast = {
  id: number;
  text: string;
};

export function OrderApp() {
  const [profile, setProfile] = useState<HeaderProfile>({ status: "loading" });
  const [lines, setLines] = useState<CartLine[]>([]);
  const [zoneAItem, setZoneAItem] = useState<ZoneAItem | null>(null);
  const [comboItem, setComboItem] = useState<ComboDef | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [pickupDay, setPickupDay] = useState<PickupDay>("today");
  const [hours, setHours] = useState<BusinessHours>(DEFAULT_HOURS);
  const [pickup, setPickup] = useState("");
  const [slots, setSlots] = useState<PickupSlot[]>([]);
  const [slotNotice, setSlotNotice] = useState("");
  const [todayLabel, setTodayLabel] = useState("");
  const [tomorrowLabel, setTomorrowLabel] = useState("");
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState<CompletedOrder | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [userId, setUserId] = useState("");
  const [access, setAccess] = useState<ShopAccess>("checking");
  const [closeReason, setCloseReason] = useState("");
  const [soldOutNames, setSoldOutNames] = useState<string[]>([]);
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});
  const [storeOpen, setStoreOpen] = useState(true);
  const [clock, setClock] = useState<number | null>(null);
  const [soldOutAlert, setSoldOutAlert] = useState<string[] | null>(null);
  const nameEdited = useRef(false);
  const pickupDayRef = useRef<PickupDay>("today");
  const toastId = useRef(0);
  const soldOut = useMemo(() => soldOutSet(soldOutNames), [soldOutNames]);

  const closeCart = useCallback(() => setCartOpen(false), []);
  const closeZoneA = useCallback(() => setZoneAItem(null), []);
  const closeCombo = useCallback(() => setComboItem(null), []);

  useEffect(() => {
    let active = true;
    const savedName = readStorage(NAME_KEY);
    const savedPhone = readStorage(PHONE_KEY);
    if (savedName) {
      nameEdited.current = true;
      setName(savedName);
    }
    if (savedPhone) setPhone(savedPhone);

    void (async () => {
      let nextUserId = "";
      try {
        const next = await startLiff();
        if (!active) return;
        if (!next) {
          setProfile({ status: "guest" });
        } else {
          nextUserId = next.userId;
          setUserId(next.userId);
          setProfile({
            status: "line",
            displayName: next.displayName,
            pictureUrl: next.pictureUrl,
          });
          if (!savedName && next.displayName.trim().length > 0) setName(next.displayName);
        }
      } catch {
        if (!active) return;
        setProfile({ status: "guest" });
      }
      try {
        const response = await fetch("/api/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: nextUserId, phone: savedPhone }),
        });
        const payload = (await response.json()) as {
          isOpen?: boolean;
          closeReason?: string;
          soldOutItems?: string[];
          itemNotes?: Record<string, string>;
          isBanned?: boolean;
        };
        if (!active) return;
        setSoldOutNames(Array.isArray(payload.soldOutItems) ? payload.soldOutItems : []);
        setItemNotes(payload.itemNotes && typeof payload.itemNotes === "object" ? payload.itemNotes : {});
        setCloseReason(typeof payload.closeReason === "string" ? payload.closeReason : "");
        setStoreOpen(payload.isOpen !== false);
        if (payload.isBanned) setAccess("banned");
        else setAccess("open");
      } catch {
        if (active) setAccess("open");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applySchedule("today", new Date(), false, DEFAULT_HOURS);
    let active = true;
    void fetch("/api/hours", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: unknown) => {
        if (!active) return;
        const next = hoursFromResponse(payload) ?? DEFAULT_HOURS;
        setHours(next);
        applySchedule(pickupDayRef.current, new Date(), true, next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const count = orderCount(lines);
  const total = orderTotal(lines);
  const sheetOpen = zoneAItem !== null || comboItem !== null;
  const windowState = clock === null ? { open: true, notice: "" } : orderingWindow(new Date(clock), hours);
  const browseOnly = access === "open" && (!storeOpen || (clock !== null && !windowState.open));
  const browseNotice = !storeOpen
    ? closeReason
      ? `目前門市休息中・${closeReason}。菜單僅供瀏覽。`
      : "目前門市休息中，菜單僅供瀏覽。"
    : windowState.notice;

  function clearFailure(field?: keyof CheckoutErrors) {
    setFailedText(null);
    setSubmitError(null);
    if (!field) return;
    setErrors((current) => {
      if (current[field] === undefined) return current;
      return { ...current, [field]: undefined };
    });
  }

  function applySchedule(day: PickupDay, now: Date, keepSelection: boolean, schedule: BusinessHours) {
    const plan = pickupPlan(now, day, schedule);
    pickupDayRef.current = day;
    setPickupDay(day);
    setSlots(plan.slots);
    setSlotNotice(plan.notice);
    setTodayLabel(taipeiDateLabel(now, "today"));
    setTomorrowLabel(taipeiDateLabel(now, "tomorrow"));
    setPickup((current) => {
      if (keepSelection && plan.slots.some((slot) => slot.value === current)) return current;
      return plan.slots[0]?.value ?? "";
    });
  }

  function openCart() {
    void refreshSchedule(pickupDay, true);
    setErrors({});
    setZoneAItem(null);
    setComboItem(null);
    setCartOpen(true);
  }

  function changePickupDay(day: PickupDay) {
    void refreshSchedule(day, false);
    clearFailure("pickup");
  }

  async function refreshSchedule(day: PickupDay, keepSelection: boolean) {
    let schedule = hours;
    try {
      const response = await fetch("/api/hours", { cache: "no-store" });
      const next = hoursFromResponse(await response.json());
      if (next) {
        schedule = next;
        setHours(next);
      }
    } catch {
      schedule = hours;
    }
    applySchedule(day, new Date(), keepSelection, schedule);
  }

  function showToast(text: string) {
    toastId.current += 1;
    setToast({ id: toastId.current, text });
  }

  async function submitOrder() {
    const nextErrors = validateCheckout({ name, phone, pickup, slots, items: lines });
    setErrors(nextErrors);
    if (browseOnly) {
      setSubmitError(browseNotice || "目前無法線上點餐。");
      return;
    }
    if (hasCheckoutErrors(nextErrors)) return;

    const now = new Date();
    const slot = slots.find((item) => item.value === pickup) ?? slots[0];
    if (!slot) return;
    const pickupCode = createPickupCode();
    const pickupDate = taipeiDateLabel(now, pickupDay);
    const orderText = formatOrderText({
      pickupCode,
      userId,
      name,
      phone,
      pickupDay,
      pickupDate,
      pickupLabel: slot.label,
      note,
      items: lines,
    });
    const itemNames = collectItemNames(lines);
    const itemCounts = collectItemCounts(lines);

    setSubmitting(true);
    setSubmitError(null);
    setFailedText(null);
    setSoldOutAlert(null);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          name,
          phone,
          pickupDay,
          pickupDate,
          pickupLabel: slot.label,
          note,
          pickupCode,
          orderText,
          itemNames,
          itemCounts,
          total: orderAmount(total),
          pieceCount: count,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        closeReason?: string;
        conflictItems?: string[];
      };
      if (!payload.ok) {
        if (payload.error === "BANNED") {
          setAccess("banned");
          setCartOpen(false);
          return;
        }
        if (payload.error === "STORE_CLOSED") {
          setCloseReason(payload.closeReason ?? "");
          setAccess("closed");
          setCartOpen(false);
          return;
        }
        if (payload.error === "ITEM_SOLD_OUT") {
          const conflicts = Array.isArray(payload.conflictItems) ? payload.conflictItems : [];
          setSoldOutNames((current) => [...new Set([...current, ...conflicts])]);
          setSoldOutAlert(conflicts);
          return;
        }
        setSubmitError(payload.error === "GAS_NOT_CONFIGURED" ? "線上預訂尚未完成設定，請稍後再試。" : "訂單沒有送出，請再試一次。");
        return;
      }
      const mode = await deliverOrder(orderText);
      setCompleted({ mode, pickupCode, orderText });
      setCartOpen(false);
      setLines([]);
      setNote("");
    } catch {
      setSubmitError("訂單沒有送出，請再試一次。");
      setFailedText(orderText);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <div className="mx-auto min-h-dvh max-w-lg">
        <SiteHeader profile={profile} />
        {!completed && access === "open" ? <FreshnessMarquee /> : null}
        <main className="px-4">
          {completed ? (
            <OrderComplete
              mode={completed.mode}
              pickupCode={completed.pickupCode}
              orderText={completed.orderText}
              onCloseWindow={() => {
                try {
                  closeLiffWindow();
                } catch {
                  setSubmitError(null);
                }
              }}
              onBack={() => setCompleted(null)}
            />
          ) : access !== "open" ? (
              <p className="px-2 py-16 text-center text-sm text-muted">
                {access === "checking" ? "正在確認門市狀態…" : ""}
              </p>
            ) : (
            <>
            {browseOnly ? (
              <p className="mt-4 rounded-2xl bg-[#FFF4EC] px-4 py-3 text-sm font-bold leading-6 text-caramel">{browseNotice}</p>
            ) : null}
            <MenuBoard
              lines={lines}
              soldOut={soldOut}
              notes={itemNotes}
              browseOnly={browseOnly}
              onChangeSimple={(item, delta) => {
                if (browseOnly) return;
                if (delta > 0 && soldOut.has(item.name)) return;
                setLines((current) => addSimpleItem(current, item, delta));
                clearFailure();
              }}
              onSelectZoneA={(item) => {
                if (browseOnly || soldOut.has(item.name)) return;
                setCartOpen(false);
                setComboItem(null);
                setZoneAItem(item);
              }}
              onSelectCombo={(combo) => {
                if (browseOnly || soldOut.has(combo.name)) return;
                setCartOpen(false);
                setZoneAItem(null);
                setComboItem(combo);
              }}
            />
            </>
          )}
        </main>
      </div>

      {toast && !completed ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] z-30 mx-auto max-w-lg px-4">
          <p role="status" className="rounded-full bg-caramel px-4 py-3 text-center text-sm font-black tracking-wide text-white shadow-lg">
            {toast.text}
          </p>
        </div>
      ) : null}

      {access === "banned" ? <ShopGate mode="banned" closeReason={closeReason} /> : null}

      {soldOutAlert ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <div role="alertdialog" aria-modal="true" aria-labelledby="sold-out-title" className="w-full max-w-lg rounded-3xl bg-white px-5 py-5">
            <h2 id="sold-out-title" className="text-lg font-bold text-ink">品項剛剛售完</h2>
            <p className="mt-2 text-sm leading-6 text-ink">
              抱歉，【{soldOutAlert.join("、")}】剛剛已售完，請從購物車移除後再送出
            </p>
            <button
              type="button"
              onClick={() => setSoldOutAlert(null)}
              className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white"
            >
              我知道了
            </button>
          </div>
        </div>
      ) : null}

      {count > 0 && access === "open" && !browseOnly && !completed && !cartOpen && !sheetOpen ? (
        <div className="fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto max-w-lg bg-paper/95 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-sm">
            <button
              type="button"
              onClick={openCart}
              className="flex w-full items-center gap-3 rounded-2xl bg-caramel px-3 py-3 text-left text-white shadow-[0_10px_30px_rgba(222,114,42,0.35)]"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-caramel">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-white/85">到店現場付款</span>
                <span className="block text-base font-bold tabular-nums">
                  {count} 件・NT$ {total}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-white px-3 py-2 text-sm font-black tracking-wide text-caramel">查看訂單</span>
            </button>
          </div>
        </div>
      ) : null}

      <ZoneASheet
        item={zoneAItem}
        soldOut={soldOut}
        onClose={closeZoneA}
        onConfirm={(selection) => {
          if (soldOut.has(selection.item.name) || soldOut.has(selection.sauce.name)) return;
          const line = createZoneALine({
            itemId: selection.item.id,
            name: selection.item.name,
            basePrice: selection.item.price,
            sauce: selection.sauce,
            quantity: selection.quantity,
          });
          setLines((current) => upsertLine(current, line));
          setZoneAItem(null);
          clearFailure();
          showToast(`已加入 ${selection.item.name}`);
        }}
      />
      <ComboSheet
        combo={comboItem}
        soldOut={soldOut}
        onClose={closeCombo}
        onConfirm={(selection) => {
          const line = createComboLine(selection);
          if (collectItemNames([line]).some((itemName) => soldOut.has(itemName))) return;
          setLines((current) => upsertLine(current, line));
          setComboItem(null);
          clearFailure();
          showToast(`已加入 ${selection.combo.name}`);
        }}
      />
      <CartDrawer
        open={cartOpen && !completed}
        lines={lines}
        soldOut={soldOut}
        name={name}
        phone={phone}
        note={note}
        pickupDay={pickupDay}
        todayLabel={todayLabel}
        tomorrowLabel={tomorrowLabel}
        pickup={pickup}
        slots={slots}
        slotNotice={slotNotice}
        errors={errors}
        submitError={submitError}
        failedText={failedText}
        submitting={submitting}
        onClose={closeCart}
        onNameChange={(value) => {
          nameEdited.current = true;
          setName(value);
          writeStorage(NAME_KEY, value);
          clearFailure("name");
        }}
        onPhoneChange={(value) => {
          setPhone(value);
          writeStorage(PHONE_KEY, value);
          clearFailure("phone");
        }}
        onNoteChange={(value) => {
          setNote(value);
          clearFailure();
        }}
        onPickupDayChange={changePickupDay}
        onPickupChange={(value) => {
          setPickup(value);
          clearFailure("pickup");
        }}
        onQuantityChange={(lineId, quantity) => {
          setLines((current) => setLineQuantity(current, lineId, quantity));
          clearFailure();
        }}
        onSubmit={() => {
          void submitOrder();
        }}
      />
    </div>
  );
}

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key)?.trim() ?? "";
  } catch {
    return "";
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 私密瀏覽可能拒絕寫入，訂購人仍可完成本次預訂。 */
  }
}
