"use client";

import { MENU_SECTIONS, type SignatureItem, type SimpleItem } from "@/data/menu";
import {
  signatureQuantity,
  simpleQuantity,
  type CartLine,
} from "@/lib/order";
import { QtyStepper } from "@/components/qty-stepper";

const NAV = [
  { id: "signature", label: "招牌主餐" },
  { id: "side", label: "炸物配菜" },
  { id: "sauce", label: "靈魂沾醬" },
] as const;

type MenuBoardProps = {
  lines: readonly CartLine[];
  onSelectSignature: (item: SignatureItem) => void;
  onChangeSimple: (item: SimpleItem, delta: number) => void;
};

export function MenuBoard({ lines, onSelectSignature, onChangeSimple }: MenuBoardProps) {
  return (
    <div className="pb-[calc(env(safe-area-inset-bottom)+7.5rem)]">
      <p className="pt-4 text-sm leading-6 text-muted">
        線上預訂、到店自取。主餐現點現炸，請先選口味與免費沾醬，餐點到店現場付款。
      </p>
      <nav aria-label="菜單分類" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-4">
        {NAV.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="inline-flex h-11 shrink-0 items-center rounded-full bg-ink px-4 text-sm font-semibold text-paper"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="space-y-8">
        {MENU_SECTIONS.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="scroll-mt-[calc(env(safe-area-inset-top)+7.25rem)]"
          >
            <div className="mb-3">
              <h2 className="text-lg font-bold text-ink">{section.title}</h2>
              <p className="mt-1 text-sm leading-5 text-muted">{section.hint}</p>
            </div>
            <ul className="space-y-3">
              {section.items.map((item) =>
                item.category === "signature" ? (
                  <li key={item.id}>
                    <SignatureCard
                      item={item}
                      count={signatureQuantity(lines, item.id)}
                      onSelect={() => onSelectSignature(item)}
                    />
                  </li>
                ) : (
                  <li key={item.id}>
                    <SimpleCard
                      item={item}
                      quantity={simpleQuantity(lines, item.category, item.id)}
                      onChange={(delta) => onChangeSimple(item, delta)}
                    />
                  </li>
                ),
              )}
            </ul>
          </section>
        ))}
      </div>
      <p className="px-2 pt-8 text-center text-xs leading-5 text-muted">
        本頁為預訂自取，不提供外送。請於取餐編號叫號後現場付款。
      </p>
    </div>
  );
}

function SignatureCard({
  item,
  count,
  onSelect,
}: {
  item: SignatureItem;
  count: number;
  onSelect: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-stroke bg-card shadow-[0_1px_0_rgba(28,25,23,0.04)]">
      <div className="border-l-4 border-caramel px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold leading-6 text-ink">{item.name}</h3>
              <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-semibold text-caramel">
                附醬 1 款
              </span>
            </div>
            <p className="mt-1 text-sm leading-5 text-muted">{item.blurb}</p>
          </div>
          <p className="shrink-0 text-base font-bold tabular-nums text-caramel">NT$ {item.price}</p>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={onSelect}
            className="h-12 flex-1 rounded-xl bg-caramel text-sm font-bold text-white active:scale-[0.98]"
          >
            選擇規格
          </button>
          {count > 0 ? (
            <span className="shrink-0 text-sm font-semibold text-caramel">已選 {count}</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function SimpleCard({
  item,
  quantity,
  onChange,
}: {
  item: SimpleItem;
  quantity: number;
  onChange: (delta: number) => void;
}) {
  const compact = item.category === "sauce";
  return (
    <article className="rounded-2xl border border-stroke bg-card px-4 py-3 shadow-[0_1px_0_rgba(28,25,23,0.04)]">
      <div className={compact ? "flex items-center justify-between gap-3" : ""}>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-bold leading-6 text-ink">{item.name}</h3>
            {compact ? null : (
              <p className="shrink-0 text-base font-bold tabular-nums text-caramel">NT$ {item.price}</p>
            )}
          </div>
          {item.blurb ? <p className="mt-1 text-sm leading-5 text-muted">{item.blurb}</p> : null}
          {compact ? (
            <p className="mt-1 text-sm font-bold tabular-nums text-caramel">NT$ {item.price}</p>
          ) : null}
        </div>
        <div className={compact ? "shrink-0" : "mt-3"}>
          {quantity > 0 ? (
            <QtyStepper
              quantity={quantity}
              min={0}
              onDecrease={() => onChange(-1)}
              onIncrease={() => onChange(1)}
            />
          ) : (
            <button
              type="button"
              onClick={() => onChange(1)}
              className={
                compact
                  ? "h-12 rounded-xl bg-caramel px-4 text-sm font-bold text-white active:scale-[0.98]"
                  : "h-12 w-full rounded-xl bg-caramel text-sm font-bold text-white active:scale-[0.98]"
              }
            >
              {compact ? "加購" : "加入"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
