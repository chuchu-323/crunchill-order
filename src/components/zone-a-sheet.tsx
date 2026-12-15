"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import {
  FREE_SAUCES,
  TRUFFLE_SAUCE,
  TRUFFLE_UPGRADE_PRICE,
  sauceFromValue,
  type SauceChoice,
  type ZoneAItem,
} from "@/data/menu";
import { MenuMarks } from "@/components/menu-marks";
import { QtyStepper } from "@/components/qty-stepper";
import { useBodyScrollLock } from "@/components/use-body-scroll-lock";

type ZoneASheetProps = {
  item: ZoneAItem | null;
  soldOut: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: (selection: { item: ZoneAItem; sauce: SauceChoice; quantity: number }) => void;
};

export function ZoneASheet({ item, soldOut, onClose, onConfirm }: ZoneASheetProps) {
  useBodyScrollLock(item !== null);
  if (!item) return null;
  return <ZoneAForm key={item.id} item={item} soldOut={soldOut} onClose={onClose} onConfirm={onConfirm} />;
}

function ZoneAForm({
  item,
  soldOut,
  onClose,
  onConfirm,
}: {
  item: ZoneAItem;
  soldOut: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: ZoneASheetProps["onConfirm"];
}) {
  const [sauceValue, setSauceValue] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const dialogRef = useRef<HTMLDivElement>(null);
  const sauce = sauceValue ? sauceFromValue(sauceValue) : null;
  const sauceReady = Boolean(sauce) && !soldOut.has(sauce?.name ?? "");
  const unit = item.price + (sauce?.kind === "truffle" ? TRUFFLE_UPGRADE_PRICE : 0);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="zone-a-title"
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-2xl outline-none"
      >
        <div className="px-4 pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stroke" />
          <div className="flex items-start justify-between gap-3 pb-3">
            <div>
              <h2 id="zone-a-title" className="flex flex-wrap items-center gap-1.5 text-lg font-bold text-ink">
                <span>{item.name}</span>
                <MenuMarks id={item.id} />
              </h2>
              <p className="mt-1 text-sm leading-5 text-muted">任選 1 款免費沾醬，或升級松露酸奶醬</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉沾醬選擇"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sand text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <div className="space-y-2" role="radiogroup" aria-label="沾醬">
            {FREE_SAUCES.map((option) => {
              const selected = sauceValue === option.id;
              const unavailable = soldOut.has(option.name);
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={unavailable}
                  onClick={() => setSauceValue(option.id)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-medium disabled:opacity-50 ${
                    selected ? "border-caramel bg-[#FFF4EC] ring-2 ring-caramel" : "border-stroke bg-white"
                  }`}
                >
                  <Mark selected={selected} />
                  <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                    <span>{option.name}</span>
                    <MenuMarks id={option.id} />
                  </span>
                  <span className="ml-auto text-xs font-semibold text-muted">{unavailable ? "已售完" : "免費"}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={sauceValue === TRUFFLE_SAUCE.id}
              disabled={soldOut.has(TRUFFLE_SAUCE.name)}
              onClick={() => setSauceValue(TRUFFLE_SAUCE.id)}
              className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-medium disabled:opacity-50 ${
                sauceValue === TRUFFLE_SAUCE.id
                  ? "border-caramel bg-[#FFF4EC] ring-2 ring-caramel"
                  : "border-stroke bg-white"
              }`}
            >
              <Mark selected={sauceValue === TRUFFLE_SAUCE.id} />
              <span>升級{TRUFFLE_SAUCE.name}</span>
              <span className="ml-auto text-xs font-bold text-caramel">
                {soldOut.has(TRUFFLE_SAUCE.name) ? "已售完" : "+$10"}
              </span>
            </button>
          </div>
          <div className="mt-5 flex items-center justify-between">
            <p className="text-sm font-bold text-ink">數量</p>
            <QtyStepper
              quantity={quantity}
              min={1}
              onDecrease={() => setQuantity((value) => Math.max(1, value - 1))}
              onIncrease={() => setQuantity((value) => Math.min(99, value + 1))}
            />
          </div>
        </div>

        <div className="border-t border-stroke px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          {sauceReady ? null : <p className="mb-2 text-center text-sm font-medium text-caramel">請先選擇沾醬</p>}
          <button
            type="button"
            disabled={!sauceReady}
            onClick={() => {
              if (!sauce || soldOut.has(sauce.name) || soldOut.has(item.name)) return;
              onConfirm({ item, sauce, quantity });
            }}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-caramel text-base font-black tracking-wide text-white active:scale-[0.98] disabled:bg-[#E7C3B0] disabled:active:scale-100"
          >
            加入購物車・NT$ {unit * quantity}
          </button>
        </div>
      </div>
    </div>
  );
}

function Mark({ selected }: { selected: boolean }) {
  return (
    <span
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
        selected ? "border-caramel bg-caramel text-white" : "border-stroke"
      }`}
    >
      {selected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
    </span>
  );
}
