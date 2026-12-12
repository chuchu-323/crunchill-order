"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { FLAVORS, SAUCES, type FlavorId, type SauceId, type SignatureItem } from "@/data/menu";
import { QtyStepper } from "@/components/qty-stepper";
import { useBodyScrollLock } from "@/components/use-body-scroll-lock";

type SpecSheetProps = {
  item: SignatureItem | null;
  onClose: () => void;
  onConfirm: (selection: {
    item: SignatureItem;
    flavorId: FlavorId;
    sauceId: SauceId;
    quantity: number;
  }) => void;
};

export function SpecSheet({ item, onClose, onConfirm }: SpecSheetProps) {
  useBodyScrollLock(item !== null);
  if (!item) return null;
  return <SpecSheetForm key={item.id} item={item} onClose={onClose} onConfirm={onConfirm} />;
}

function SpecSheetForm({
  item,
  onClose,
  onConfirm,
}: {
  item: SignatureItem;
  onClose: () => void;
  onConfirm: SpecSheetProps["onConfirm"];
}) {
  const [flavorId, setFlavorId] = useState<FlavorId | null>(null);
  const [sauceId, setSauceId] = useState<SauceId | null>(null);
  const [quantity, setQuantity] = useState(1);
  const dialogRef = useRef<HTMLDivElement>(null);
  const ready = flavorId !== null && sauceId !== null;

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
        aria-labelledby="spec-title"
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-2xl outline-none"
      >
        <div className="px-4 pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stroke" />
          <div className="flex items-start justify-between gap-3 pb-3">
            <div>
              <h2 id="spec-title" className="text-lg font-bold text-ink">
                {item.name}
              </h2>
              <p className="mt-1 text-sm leading-5 text-muted">必選口味，並免費任選 1 款沾醬</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉規格選擇"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sand text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <fieldset>
            <legend className="text-sm font-bold text-ink">口味</legend>
            <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="口味">
              {FLAVORS.map((flavor) => {
                const selected = flavorId === flavor.id;
                return (
                  <button
                    key={flavor.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setFlavorId(flavor.id)}
                    className={`min-h-14 rounded-2xl border px-2 py-3 text-sm font-semibold leading-5 ${
                      selected
                        ? "border-caramel bg-[#FFF4EC] text-ink ring-2 ring-caramel"
                        : "border-stroke bg-white text-ink"
                    }`}
                  >
                    {flavor.name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="text-sm font-bold text-ink">附贈沾醬</legend>
            <div className="mt-2 space-y-2" role="radiogroup" aria-label="附贈沾醬">
              {SAUCES.map((sauce) => {
                const selected = sauceId === sauce.id;
                return (
                  <button
                    key={sauce.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSauceId(sauce.id)}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left text-sm font-medium ${
                      selected
                        ? "border-caramel bg-[#FFF4EC] ring-2 ring-caramel"
                        : "border-stroke bg-white"
                    }`}
                  >
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                        selected ? "border-caramel bg-caramel text-white" : "border-stroke"
                      }`}
                    >
                      {selected ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                    </span>
                    <span className="leading-5">{sauce.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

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
          {ready ? null : (
            <p className="mb-2 text-center text-sm font-medium text-caramel">請先選擇口味與沾醬</p>
          )}
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              if (!flavorId || !sauceId) return;
              onConfirm({ item, flavorId, sauceId, quantity });
            }}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-caramel text-base font-bold text-white active:scale-[0.98] disabled:bg-[#E7C3B0] disabled:active:scale-100"
          >
            加入購物車・NT$ {item.price * quantity}
          </button>
        </div>
      </div>
    </div>
  );
}
