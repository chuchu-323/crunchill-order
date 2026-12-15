"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Trash, X } from "lucide-react";
import { copyText } from "@/lib/copy-text";
import { lineHitsSoldOut } from "@/lib/availability";
import {
  cartHasNonC,
  lineNotes,
  lineUnitPrice,
  orderCount,
  orderTotal,
  type CartLine,
  type CheckoutErrors,
  type PickupDay,
  type PickupSlot,
} from "@/lib/order";
import { QtyStepper } from "@/components/qty-stepper";
import { StoreNotices } from "@/components/store-notices";
import { useBodyScrollLock } from "@/components/use-body-scroll-lock";
import { loyaltyHint } from "@/lib/loyalty";

type CartDrawerProps = {
  open: boolean;
  lines: readonly CartLine[];
  soldOut: ReadonlySet<string>;
  name: string;
  phone: string;
  note: string;
  pickupDay: PickupDay;
  todayLabel: string;
  tomorrowLabel: string;
  pickup: string;
  slots: readonly PickupSlot[];
  slotNotice: string;
  errors: CheckoutErrors;
  submitError: string | null;
  failedText: string | null;
  submitting: boolean;
  onClose: () => void;
  onNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onPickupDayChange: (day: PickupDay) => void;
  onPickupChange: (value: string) => void;
  onQuantityChange: (lineId: string, quantity: number) => void;
  onSubmit: () => void;
};

export function CartDrawer(props: CartDrawerProps) {
  const { open, onClose } = props;
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return <CartDrawerPanel {...props} />;
}

function CartDrawerPanel({
  lines,
  soldOut,
  name,
  phone,
  note,
  pickupDay,
  todayLabel,
  tomorrowLabel,
  pickup,
  slots,
  slotNotice,
  errors,
  submitError,
  failedText,
  submitting,
  onClose,
  onNameChange,
  onPhoneChange,
  onNoteChange,
  onPickupDayChange,
  onPickupChange,
  onQuantityChange,
  onSubmit,
}: CartDrawerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameId = useId();
  const phoneId = useId();
  const pickupId = useId();
  const noteId = useId();
  const count = orderCount(lines);
  const total = orderTotal(lines);
  const pointsHint = loyaltyHint(total);
  const hasNonC = cartHasNonC(lines);
  const fieldHint = errors.name || errors.phone || errors.pickup;

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-ink/45" onClick={onClose} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-2xl outline-none"
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <div className="px-4 pt-3">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-stroke" />
            <div className="flex items-start justify-between gap-3 pb-3">
              <div>
                <h2 id="cart-title" className="text-lg font-bold text-ink">
                  確認預訂
                </h2>
                <p className="mt-1 text-sm text-muted">到店現場付款・{count} 件</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="關閉訂單"
                className="grid h-11 w-11 place-items-center rounded-full bg-sand text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            <StoreNotices />

            {lines.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-sand px-4 py-6 text-center text-sm text-muted">
                {errors.cart ?? "購物車是空的，請先選擇餐點。"}
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {lines.map((line) => {
                  const unit = lineUnitPrice(line, hasNonC);
                  const notes = lineNotes(line, hasNonC);
                  return (
                    <li key={line.lineId} className="rounded-2xl border border-stroke bg-paper p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold leading-6 text-ink">{line.name}</p>
                          {lineHitsSoldOut(line, soldOut) ? (
                            <p className="mt-1 text-xs font-bold text-[#9F2D12]">今日已售完，請先移除</p>
                          ) : null}
                          {notes.map((noteText, index) => (
                            <p key={`${line.lineId}-${index}`} className="mt-1 text-sm leading-5 text-muted">
                              {noteText}
                            </p>
                          ))}
                          {line.quantity > 1 ? (
                            <p className="mt-1 text-xs text-muted tabular-nums">單價 NT$ {unit}</p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuantityChange(line.lineId, 0)}
                          aria-label={`移除${line.name}`}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted"
                        >
                          <Trash className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <QtyStepper
                          quantity={line.quantity}
                          min={0}
                          onDecrease={() => onQuantityChange(line.lineId, line.quantity - 1)}
                          onIncrease={() => onQuantityChange(line.lineId, line.quantity + 1)}
                        />
                        <p className="text-base font-bold tabular-nums text-ink">NT$ {unit * line.quantity}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-5 space-y-4">
              <label className="block" htmlFor={nameId}>
                <span className="text-sm font-bold text-ink">訂購人稱呼</span>
                <input
                  id={nameId}
                  name="name"
                  autoComplete="name"
                  maxLength={40}
                  value={name}
                  onChange={(event) => onNameChange(event.target.value)}
                  aria-invalid={errors.name !== undefined}
                  placeholder="例如：王先生 / 陳小姐"
                  className={inputClass(errors.name !== undefined)}
                />
                {errors.name ? <FieldError>{errors.name}</FieldError> : null}
              </label>

              <label className="block" htmlFor={phoneId}>
                <span className="text-sm font-bold text-ink">聯絡手機</span>
                <input
                  id={phoneId}
                  name="tel"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(event) => onPhoneChange(event.target.value.replace(/\D/g, "").slice(0, 10))}
                  aria-invalid={errors.phone !== undefined}
                  placeholder="0912345678"
                  className={inputClass(errors.phone !== undefined)}
                />
                <span className="mt-1 block text-xs leading-5 text-muted">到店時以此號碼核對取餐</span>
                {errors.phone ? <FieldError>{errors.phone}</FieldError> : null}
              </label>

              <fieldset>
                <legend className="text-sm font-bold text-ink">取餐日期</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <DateChoice
                    selected={pickupDay === "today"}
                    title="當日預訂"
                    date={todayLabel}
                    onClick={() => onPickupDayChange("today")}
                  />
                  <DateChoice
                    selected={pickupDay === "tomorrow"}
                    title="隔日預訂"
                    date={tomorrowLabel}
                    onClick={() => onPickupDayChange("tomorrow")}
                  />
                </div>
              </fieldset>

              {slots.length === 0 ? (
                <p className="rounded-xl bg-sand px-3 py-3 text-sm font-bold leading-6 text-ink">
                  {slotNotice || "這個日期沒有可取餐時段"}
                </p>
              ) : (
                <label className="block" htmlFor={pickupId}>
                  <span className="text-sm font-bold text-ink">預計取餐時段</span>
                  <span className="relative block">
                    <select
                      id={pickupId}
                      name="pickup"
                      value={pickup}
                      onChange={(event) => onPickupChange(event.target.value)}
                      aria-invalid={errors.pickup !== undefined}
                      className={`${inputClass(errors.pickup !== undefined)} appearance-none pr-10`}
                    >
                      {slots.map((slot) => (
                        <option key={slot.value} value={slot.value}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-muted"
                      aria-hidden="true"
                    />
                  </span>
                  {errors.pickup ? <FieldError>{errors.pickup}</FieldError> : null}
                </label>
              )}

              <label className="block" htmlFor={noteId}>
                <span className="text-sm font-bold text-ink">備註（選填）</span>
                <textarea
                  id={noteId}
                  name="note"
                  rows={3}
                  maxLength={200}
                  value={note}
                  onChange={(event) => onNoteChange(event.target.value)}
                  placeholder="例如：不要洋蔥、兩人份分開裝"
                  className="mt-2 w-full resize-none rounded-xl border border-stroke bg-white px-3 py-3 text-base leading-6 text-ink outline-none focus:border-caramel"
                />
              </label>
            </div>

            {failedText ? <FailedOrder text={failedText} /> : null}
          </div>

          <div className="border-t border-stroke px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-muted">{count} 件・到店現場付款</span>
              <span className="text-xl font-bold tabular-nums text-ink">NT$ {total}</span>
            </div>
            {pointsHint ? (
              <p className="mb-3 rounded-xl bg-sand px-3 py-2 text-sm font-bold leading-5 text-caramel">
                {pointsHint}
              </p>
            ) : null}
            {submitError ? (
              <p role="alert" className="mb-2 text-sm font-medium text-[#9F2D12]">
                {submitError}
              </p>
            ) : null}
            {fieldHint ? (
              <p role="alert" className="mb-2 text-sm font-medium text-[#9F2D12]">
                請檢查取餐資料
              </p>
            ) : null}
            <button
              type="submit"
              disabled={submitting || lines.length === 0 || slots.length === 0}
              className="flex h-14 w-full items-center justify-center rounded-2xl bg-caramel px-3 text-base font-black tracking-wide text-white active:scale-[0.98] disabled:bg-[#F0C2A4] disabled:active:scale-100"
            >
              {submitting ? "送出中…" : "確認送出預訂（到店現場付款）"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function DateChoice({
  selected,
  title,
  date,
  onClick,
}: {
  selected: boolean;
  title: string;
  date: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-14 rounded-2xl border px-3 py-2 text-left ${
        selected ? "border-caramel bg-[#FFF4EC] ring-2 ring-caramel" : "border-stroke bg-white"
      }`}
    >
      <span className="block text-sm font-bold text-ink">{title}</span>
      <span className="mt-0.5 block text-xs text-muted tabular-nums">{date || " "}</span>
    </button>
  );
}

function FailedOrder({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="mt-5 rounded-2xl border border-dashed border-stroke bg-sand p-4">
      <p className="text-sm font-bold text-ink">這次沒有送到 LINE，可先複製明細</p>
      <pre className="mt-3 font-sans text-sm leading-6 whitespace-pre-wrap break-words text-ink">{text}</pre>
      <button
        type="button"
        onClick={() => {
          void copyText(text).then((ok) => setCopied(ok));
        }}
        className="mt-3 h-12 w-full rounded-xl border border-stroke bg-white text-sm font-bold text-ink"
      >
        {copied ? "已複製" : "複製訂單明細"}
      </button>
    </div>
  );
}

function FieldError({ children }: { children: string }) {
  return (
    <p role="alert" className="mt-1 text-sm font-medium text-[#9F2D12]">
      {children}
    </p>
  );
}

function inputClass(invalid: boolean): string {
  return `mt-2 h-12 w-full rounded-xl border bg-white px-3 text-base text-ink outline-none focus:border-caramel ${
    invalid ? "border-[#9F2D12]" : "border-stroke"
  }`;
}
