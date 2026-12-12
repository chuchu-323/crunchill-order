"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ShoppingBag } from "lucide-react";
import { FLAVORS, SAUCES, type SignatureItem, type SimpleItem } from "@/data/menu";
import { closeLiffWindow, deliverOrder, startLiff } from "@/lib/liff";
import {
  ASAP_SLOT,
  addSimpleItem,
  buildPickupSlots,
  createPickupCode,
  createSignatureLine,
  formatOrderText,
  hasCheckoutErrors,
  orderCount,
  orderTotal,
  setLineQuantity,
  upsertLine,
  validateCheckout,
  type CartLine,
  type CheckoutErrors,
  type PickupSlot,
} from "@/lib/order";
import { CartDrawer } from "@/components/cart-drawer";
import { MenuBoard } from "@/components/menu-board";
import { OrderComplete } from "@/components/order-complete";
import { SpecSheet } from "@/components/spec-sheet";
import { SiteHeader, type HeaderProfile } from "@/components/site-header";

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
  const [specItem, setSpecItem] = useState<SignatureItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [pickup, setPickup] = useState<string>(ASAP_SLOT.value);
  const [slots, setSlots] = useState<PickupSlot[]>([ASAP_SLOT]);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState<CompletedOrder | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const nameEdited = useRef(false);
  const toastId = useRef(0);

  const closeCart = useCallback(() => setCartOpen(false), []);
  const closeSpec = useCallback(() => setSpecItem(null), []);

  useEffect(() => {
    let active = true;
    void startLiff()
      .then((next) => {
        if (!active) return;
        if (!next) {
          setProfile({ status: "guest" });
          return;
        }
        setProfile({
          status: "line",
          displayName: next.displayName,
          pictureUrl: next.pictureUrl,
        });
        setName((current) => {
          if (nameEdited.current || next.displayName.trim().length === 0) return current;
          return next.displayName;
        });
      })
      .catch(() => {
        if (!active) return;
        setProfile({ status: "guest" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSlots(buildPickupSlots(new Date()));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 1600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const count = orderCount(lines);
  const total = orderTotal(lines);

  function clearFailure(field?: keyof CheckoutErrors) {
    setFailedText(null);
    setSubmitError(null);
    if (!field) return;
    setErrors((current) => {
      if (current[field] === undefined) return current;
      return { ...current, [field]: undefined };
    });
  }

  function openCart() {
    const nextSlots = buildPickupSlots(new Date());
    setSlots(nextSlots);
    setPickup((current) =>
      nextSlots.some((slot) => slot.value === current) ? current : ASAP_SLOT.value,
    );
    setErrors({});
    setSpecItem(null);
    setCartOpen(true);
  }

  function changeSimple(item: SimpleItem, delta: number) {
    setLines((current) => addSimpleItem(current, item, delta));
    clearFailure();
  }

  function confirmSpec(selection: {
    item: SignatureItem;
    flavorId: (typeof FLAVORS)[number]["id"];
    sauceId: (typeof SAUCES)[number]["id"];
    quantity: number;
  }) {
    const flavor = FLAVORS.find((item) => item.id === selection.flavorId);
    const sauce = SAUCES.find((item) => item.id === selection.sauceId);
    if (!flavor || !sauce) return;
    const line = createSignatureLine({
      itemId: selection.item.id,
      name: selection.item.name,
      unitPrice: selection.item.price,
      flavor,
      sauceId: sauce.id,
      sauceName: sauce.name,
      quantity: selection.quantity,
    });
    setLines((current) => upsertLine(current, line));
    setSpecItem(null);
    clearFailure();
    toastId.current += 1;
    setToast({ id: toastId.current, text: `已加入 ${selection.item.name}` });
  }

  async function submitOrder() {
    const nextErrors = validateCheckout({ name, phone, pickup, slots, items: lines });
    setErrors(nextErrors);
    if (hasCheckoutErrors(nextErrors)) return;

    const slot = slots.find((item) => item.value === pickup) ?? ASAP_SLOT;
    const pickupCode = createPickupCode();
    const orderText = formatOrderText({
      pickupCode,
      name,
      phone,
      pickupLabel: slot.label,
      note,
      items: lines,
    });

    setSubmitting(true);
    setSubmitError(null);
    setFailedText(null);
    try {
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
          ) : (
            <MenuBoard
              lines={lines}
              onSelectSignature={(item) => {
                setCartOpen(false);
                setSpecItem(item);
              }}
              onChangeSimple={changeSimple}
            />
          )}
        </main>
      </div>

      {toast && !completed ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] z-30 mx-auto max-w-lg px-4">
          <p role="status" className="rounded-full bg-ink px-4 py-3 text-center text-sm font-medium text-paper shadow-lg">
            {toast.text}
          </p>
        </div>
      ) : null}

      {count > 0 && !completed && !cartOpen && !specItem ? (
        <div className="fixed inset-x-0 bottom-0 z-40">
          <div className="mx-auto max-w-lg bg-paper/95 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-sm">
            <button
              type="button"
              onClick={openCart}
              className="flex w-full items-center gap-3 rounded-2xl bg-ink px-3 py-3 text-left text-paper shadow-[0_10px_30px_rgba(28,25,23,0.28)]"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-caramel text-white">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-[#E7E0D6]">到店現場付款</span>
                <span className="block text-base font-bold tabular-nums">
                  {count} 件・NT$ {total}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-caramel px-3 py-2 text-sm font-bold">查看訂單</span>
            </button>
          </div>
        </div>
      ) : null}

      <SpecSheet item={specItem} onClose={closeSpec} onConfirm={confirmSpec} />
      <CartDrawer
        open={cartOpen && !completed}
        lines={lines}
        name={name}
        phone={phone}
        note={note}
        pickup={pickup}
        slots={slots}
        errors={errors}
        submitError={submitError}
        failedText={failedText}
        submitting={submitting}
        onClose={closeCart}
        onNameChange={(value) => {
          nameEdited.current = true;
          setName(value);
          clearFailure("name");
        }}
        onPhoneChange={(value) => {
          setPhone(value);
          clearFailure("phone");
        }}
        onNoteChange={(value) => {
          setNote(value);
          clearFailure();
        }}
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
