"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import {
  COMBO_DRINKS,
  DRINKS,
  FREE_SAUCES,
  SPARKLING_DRINKS,
  SPARKLING_UPGRADE_PRICE,
  TRUFFLE_SAUCE,
  TRUFFLE_UPGRADE_PRICE,
  ZONE_A,
  ZONE_C,
  isSparklingDrink,
  markedName,
  sauceFromValue,
  type ComboDef,
  type SauceChoice,
} from "@/data/menu";
import { QtyStepper } from "@/components/qty-stepper";
import { useBodyScrollLock } from "@/components/use-body-scroll-lock";

type ComboPick = {
  itemId: string;
  name: string;
  sauce: SauceChoice;
};

type NamedPick = {
  itemId: string;
  name: string;
};

type ComboSheetProps = {
  combo: ComboDef | null;
  soldOut: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: (selection: {
    combo: ComboDef;
    quantity: number;
    chickens: ComboPick[];
    sides: NamedPick[];
    drinks: NamedPick[];
    extraSauces: { id: string; name: string }[];
  }) => void;
};

export function ComboSheet({ combo, soldOut, onClose, onConfirm }: ComboSheetProps) {
  useBodyScrollLock(combo !== null);
  if (!combo) return null;
  return <ComboForm key={combo.id} combo={combo} soldOut={soldOut} onClose={onClose} onConfirm={onConfirm} />;
}

function ComboForm({
  combo,
  soldOut,
  onClose,
  onConfirm,
}: {
  combo: ComboDef;
  soldOut: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: ComboSheetProps["onConfirm"];
}) {
  const [chickenIds, setChickenIds] = useState<string[]>(() => blanks(combo.chickenCount));
  const [sauceIds, setSauceIds] = useState<string[]>(() => blanks(combo.chickenCount));
  const [sideIds, setSideIds] = useState<string[]>(() => blanks(combo.sideCount));
  const [drinkIds, setDrinkIds] = useState<string[]>(() => blanks(combo.drinkCount));
  const [extraIds, setExtraIds] = useState<string[]>(() => blanks(combo.extraSauceCount));
  const [quantity, setQuantity] = useState(1);
  const dialogRef = useRef<HTMLDivElement>(null);

  const upgradeCount = sauceIds.filter((id) => id === "truffle").length;
  const sparklingCount = drinkIds.filter((id) => isSparklingDrink(id)).length;
  const unit = combo.price + upgradeCount * TRUFFLE_UPGRADE_PRICE + sparklingCount * SPARKLING_UPGRADE_PRICE;
  const ready =
    chickenIds.every((id) => id !== "" && !soldOut.has(nameOf(ZONE_A, id))) &&
    sauceIds.every((id) => id !== "" && !soldOut.has(sauceFromValue(id)?.name ?? "")) &&
    sideIds.every((id) => id !== "" && !soldOut.has(nameOf(ZONE_C, id))) &&
    drinkIds.every((id) => id !== "" && !soldOut.has(nameOf(DRINKS, id))) &&
    extraIds.every((id) => id !== "" && !soldOut.has(nameOf(FREE_SAUCES, id)));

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

  function confirm() {
    const chickens = chickenIds.map((itemId, index) => {
      const item = ZONE_A.find((entry) => entry.id === itemId);
      const sauce = sauceFromValue(sauceIds[index] ?? "");
      if (!item || !sauce) return null;
      return { itemId: item.id, name: item.name, sauce };
    });
    const sides = sideIds.map((itemId) => {
      const item = ZONE_C.find((entry) => entry.id === itemId);
      return item ? { itemId: item.id, name: item.name } : null;
    });
    const drinks = drinkIds.map((itemId) => {
      const item = DRINKS.find((entry) => entry.id === itemId);
      if (!item || (!item.inCombo && !isSparklingDrink(item.id))) return null;
      return { itemId: item.id, name: item.name };
    });
    const extraSauces = extraIds.map((itemId) => {
      const item = FREE_SAUCES.find((entry) => entry.id === itemId);
      return item ? { id: item.id, name: item.name } : null;
    });
    if (
      chickens.some((item) => item === null) ||
      sides.some((item) => item === null) ||
      drinks.some((item) => item === null) ||
      extraSauces.some((item) => item === null)
    ) {
      return;
    }
    onConfirm({
      combo,
      quantity,
      chickens: chickens.filter(isPresent),
      sides: sides.filter(isPresent),
      drinks: drinks.filter(isPresent),
      extraSauces: extraSauces.filter(isPresent),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="combo-title"
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-2xl outline-none"
      >
        <div className="px-4 pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stroke" />
          <div className="flex items-start justify-between gap-3 pb-3">
            <div>
              <h2 id="combo-title" className="text-lg font-bold text-ink">
                {combo.name}
              </h2>
              <p className="mt-1 text-sm leading-5 text-muted">每份炸雞各自選沾醬，可重複品項</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉套餐選擇"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sand text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4">
          <ul className="rounded-2xl bg-sand px-4 py-3 text-sm leading-6 text-ink">
            <li>固定附：{combo.friesLabel}</li>
            {combo.includesTruffle ? <li>固定附：松露酸奶醬 1 份</li> : null}
            <li>套餐飲品：罐裝可樂、罐裝雪碧、無糖茶，可升級氣泡飲 +$10</li>
          </ul>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-ink">Ａ區獨家炸雞 {combo.chickenCount} 份</h3>
            {chickenIds.map((chickenId, index) => (
              <div key={`chicken-${index}`} className="space-y-2 rounded-2xl border border-stroke p-3">
                <FieldSelect
                  label={`炸雞 ${index + 1}`}
                  value={chickenId}
                  onChange={(value) => setChickenIds((current) => replaceAt(current, index, value))}
                >
                  <option value="">請選擇炸雞</option>
                  {ZONE_A.map((item) => (
                    <option key={item.id} value={item.id} disabled={soldOut.has(item.name)}>
                      {soldLabel(markedName(item.id, item.name), item.name, soldOut)}
                    </option>
                  ))}
                </FieldSelect>
                <FieldSelect
                  label={`沾醬 ${index + 1}`}
                  value={sauceIds[index] ?? ""}
                  onChange={(value) => setSauceIds((current) => replaceAt(current, index, value))}
                >
                  <option value="">請選擇沾醬</option>
                  <optgroup label="免費沾醬">
                    {FREE_SAUCES.map((sauce) => (
                      <option key={sauce.id} value={sauce.id} disabled={soldOut.has(sauce.name)}>
                        {soldLabel(markedName(sauce.id, sauce.name), sauce.name, soldOut)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="升級">
                    <option value="truffle" disabled={soldOut.has(TRUFFLE_SAUCE.name)}>
                      {soldOut.has(TRUFFLE_SAUCE.name) ? "升級松露酸奶醬（已售完）" : "升級松露酸奶醬（+$10）"}
                    </option>
                  </optgroup>
                </FieldSelect>
              </div>
            ))}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-ink">C區副食 {combo.sideCount} 份</h3>
            {sideIds.map((sideId, index) => (
              <FieldSelect
                key={`side-${index}`}
                label={`副食 ${index + 1}`}
                value={sideId}
                onChange={(value) => setSideIds((current) => replaceAt(current, index, value))}
              >
                <option value="">請選擇副食</option>
                {ZONE_C.map((item) => (
                  <option key={item.id} value={item.id} disabled={soldOut.has(item.name)}>
                    {soldLabel(item.name, item.name, soldOut)}
                  </option>
                ))}
              </FieldSelect>
            ))}
          </section>

          {combo.extraSauceCount > 0 ? (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-ink">額外沾醬 {combo.extraSauceCount} 種</h3>
              {extraIds.map((extraId, index) => (
                <FieldSelect
                  key={`extra-${index}`}
                  label={`額外沾醬 ${index + 1}`}
                  value={extraId}
                  onChange={(value) => setExtraIds((current) => replaceAt(current, index, value))}
                >
                  <option value="">請選擇沾醬</option>
                  {FREE_SAUCES.map((sauce) => (
                    <option key={sauce.id} value={sauce.id} disabled={soldOut.has(sauce.name)}>
                      {soldLabel(markedName(sauce.id, sauce.name), sauce.name, soldOut)}
                    </option>
                  ))}
                </FieldSelect>
              ))}
            </section>
          ) : null}

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-ink">套餐飲品 {combo.drinkCount} 杯</h3>
            {drinkIds.map((drinkId, index) => (
              <FieldSelect
                key={`drink-${index}`}
                label={`飲品 ${index + 1}`}
                value={drinkId}
                onChange={(value) => setDrinkIds((current) => replaceAt(current, index, value))}
              >
                <option value="">請選擇飲品</option>
                <optgroup label="含在套餐">
                  {COMBO_DRINKS.map((drink) => (
                    <option key={drink.id} value={drink.id} disabled={soldOut.has(drink.name)}>
                      {soldLabel(drink.name, drink.name, soldOut)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="升級氣泡飲 +$10">
                  {SPARKLING_DRINKS.map((drink) => (
                    <option key={drink.id} value={drink.id} disabled={soldOut.has(drink.name)}>
                      {soldLabel(`${drink.name}（+$10）`, drink.name, soldOut)}
                    </option>
                  ))}
                </optgroup>
              </FieldSelect>
            ))}
          </section>

          <div className="flex items-center justify-between">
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
          {ready ? null : <p className="mb-2 text-center text-sm font-medium text-caramel">請完成套餐內容</p>}
          <button
            type="button"
            disabled={!ready}
            onClick={confirm}
            className="flex h-14 w-full items-center justify-center rounded-2xl bg-caramel text-base font-black tracking-wide text-white active:scale-[0.98] disabled:bg-[#E7C3B0] disabled:active:scale-100"
          >
            加入購物車・NT$ {unit * quantity}
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label className="block" htmlFor={id}>
      <span className="text-sm font-semibold text-ink">{label}</span>
      <span className="relative mt-1 block">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-12 w-full appearance-none rounded-xl border border-stroke bg-white px-3 pr-10 text-base text-ink outline-none focus:border-caramel"
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </span>
    </label>
  );
}

function isPresent<T>(value: T | null): value is T {
  return value !== null;
}

function soldLabel(label: string, name: string, soldOut: ReadonlySet<string>): string {
  return soldOut.has(name) ? `${label}（已售完）` : label;
}

function nameOf(items: readonly { id: string; name: string }[], id: string): string {
  return items.find((item) => item.id === id)?.name ?? "";
}

function blanks(count: number): string[] {
  return Array.from({ length: count }, () => "");
}

function replaceAt(values: string[], index: number, next: string): string[] {
  return values.map((value, itemIndex) => (itemIndex === index ? next : value));
}
