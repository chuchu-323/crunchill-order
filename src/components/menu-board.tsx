"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  ALA_CARTE_SAUCES,
  COMBOS,
  CUTLET,
  DRINKS,
  ZONE_A,
  ZONE_B,
  ZONE_C,
  type CatalogSimple,
  type ComboDef,
  type ZoneAItem,
} from "@/data/menu";
import { comboPartiallyBlocked, isNamedSoldOut } from "@/lib/availability";
import { comboQuantity, simpleQuantity, zoneAQuantity, type CartLine } from "@/lib/order";
import { MenuMarks } from "@/components/menu-marks";
import { QtyStepper } from "@/components/qty-stepper";
import { StoreNotices } from "@/components/store-notices";

type MenuBoardProps = {
  lines: readonly CartLine[];
  soldOut: ReadonlySet<string>;
  notes?: Readonly<Record<string, string>>;
  browseOnly?: boolean;
  onChangeSimple: (item: CatalogSimple, delta: number) => void;
  onSelectZoneA: (item: ZoneAItem) => void;
  onSelectCombo: (combo: ComboDef) => void;
};

export function MenuBoard({
  lines,
  soldOut,
  notes = {},
  browseOnly = false,
  onChangeSimple,
  onSelectZoneA,
  onSelectCombo,
}: MenuBoardProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  function toggle(id: string) {
    setOpenId((current) => (current === id ? null : id));
  }

  return (
    <div className="pb-[calc(env(safe-area-inset-bottom)+7.5rem)]">
      <div className="pt-4">
        <StoreNotices />
      </div>
      <div className="space-y-2 py-4">
        <Fold id="cutlet" label="招牌單點" hint="無附沾醬，可直接加入" open={openId === "cutlet"} onToggle={() => toggle("cutlet")}>
          <ul>
            <ItemRow
              name={CUTLET.name}
              detail={notes[CUTLET.name] || CUTLET.blurb}
              browseOnly={browseOnly}
              priceLabel={`NT$ ${CUTLET.price}`}
              quantity={simpleQuantity(lines, "cutlet", CUTLET.id)}
              actionLabel="加入"
              soldOut={isNamedSoldOut(CUTLET.name, soldOut)}
              onAdd={() => onChangeSimple(CUTLET, 1)}
              onDelta={(delta) => onChangeSimple(CUTLET, delta)}
            />
          </ul>
        </Fold>

        <Fold
          id="zone-a"
          label="Ａ區"
          hint="CRUNCHiLL 獨家炸雞・均價 180，選 1 款沾醬"
          open={openId === "zone-a"}
          onToggle={() => toggle("zone-a")}
        >
          <ul>
            {ZONE_A.map((item) => {
              const unavailable = isNamedSoldOut(item.name, soldOut);
              const count = zoneAQuantity(lines, item.id);
              return (
                <li key={item.id} className={`flex items-center gap-2 border-b border-stroke py-2 last:border-b-0 ${unavailable ? "opacity-60 grayscale" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="flex min-w-0 flex-wrap items-center gap-1 text-sm font-bold leading-5 text-ink">
                        <span>{item.name}</span>
                        <MenuMarks id={item.id} />
                      </h3>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-caramel">NT$ {item.price}</p>
                    </div>
                    {notes[item.name] ? <p className="mt-0.5 text-xs leading-4 text-muted">{notes[item.name]}</p> : null}
                    {unavailable ? <p className="text-xs font-bold text-[#9F2D12]">今日已售完</p> : null}
                    {count > 0 ? <p className="text-xs font-semibold text-caramel">已選 {count}</p> : null}
                  </div>
                  <SmallButton disabled={unavailable || browseOnly} onClick={() => onSelectZoneA(item)}>
                    {unavailable ? "售完" : "選沾醬"}
                  </SmallButton>
                </li>
              );
            })}
          </ul>
        </Fold>

        <Fold id="zone-b" label="Ｂ區" hint="CRUNCHiLL 快樂點心・均價 120" open={openId === "zone-b"} onToggle={() => toggle("zone-b")}>
          <ul>
            {ZONE_B.map((item) => (
              <ItemRow
                key={item.id}
                name={item.name}
                markId={item.id}
                detail={notes[item.name]}
                browseOnly={browseOnly}
                priceLabel={`NT$ ${item.price}`}
                quantity={simpleQuantity(lines, "zone-b", item.id)}
                actionLabel="加入"
                soldOut={isNamedSoldOut(item.name, soldOut)}
                onAdd={() => onChangeSimple(item, 1)}
                onDelta={(delta) => onChangeSimple(item, delta)}
              />
            ))}
          </ul>
        </Fold>

        <Fold
          id="zone-c"
          label="Ｃ區"
          hint="副食單點 80，購物車有其他餐點時加購 65"
          open={openId === "zone-c"}
          onToggle={() => toggle("zone-c")}
        >
          <ul>
            {ZONE_C.map((item) => (
              <ItemRow
                key={item.id}
                name={item.name}
                detail={notes[item.name]}
                browseOnly={browseOnly}
                priceLabel={`$80｜加購 $65`}
                quantity={simpleQuantity(lines, "zone-c", item.id)}
                actionLabel="加入"
                soldOut={isNamedSoldOut(item.name, soldOut)}
                onAdd={() => onChangeSimple(item, 1)}
                onDelta={(delta) => onChangeSimple(item, delta)}
              />
            ))}
          </ul>
        </Fold>

        <Fold id="drinks" label="飲品" hint="可直接加入" open={openId === "drinks"} onToggle={() => toggle("drinks")}>
          <ul>
            {DRINKS.map((item) => (
              <ItemRow
                key={item.id}
                name={item.name}
                detail={notes[item.name]}
                browseOnly={browseOnly}
                priceLabel={`NT$ ${item.price}`}
                quantity={simpleQuantity(lines, "drink", item.id)}
                actionLabel="加入"
                soldOut={isNamedSoldOut(item.name, soldOut)}
                onAdd={() => onChangeSimple(item, 1)}
                onDelta={(delta) => onChangeSimple(item, delta)}
              />
            ))}
          </ul>
        </Fold>

        <Fold
          id="combos"
          label="超爽套餐"
          hint="炸雞、薯條、副食與指定飲品"
          open={openId === "combos"}
          onToggle={() => toggle("combos")}
        >
          <ul>
            {COMBOS.map((combo) => {
              const count = comboQuantity(lines, combo.id);
              const soldOutCombo = isNamedSoldOut(combo.name, soldOut);
              const partial = !soldOutCombo && comboPartiallyBlocked(combo, soldOut);
              const blocked = soldOutCombo || partial;
              return (
                <li key={combo.id} className={`border-b border-stroke py-2 last:border-b-0 ${blocked ? "opacity-60 grayscale" : ""}`}>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-bold leading-5 text-ink">{combo.name}</h3>
                        <p className="shrink-0 text-sm font-bold tabular-nums text-caramel">NT$ {combo.price}</p>
                      </div>
                      {notes[combo.name] ? <p className="mt-0.5 text-xs leading-4 text-muted">{notes[combo.name]}</p> : null}
                      {count > 0 ? <p className="text-xs font-semibold text-caramel">已選 {count}</p> : null}
                      {soldOutCombo ? <p className="text-xs font-bold text-[#9F2D12]">今日已售完</p> : null}
                      {partial ? <p className="text-xs font-bold text-[#9F2D12]">部分配料已售完</p> : null}
                    </div>
                    <SmallButton disabled={blocked || browseOnly} onClick={() => onSelectCombo(combo)}>
                      {blocked ? "售完" : "選擇"}
                    </SmallButton>
                  </div>
                  <p className="mt-1 text-xs leading-4 text-muted">
                    炸雞 {combo.chickenCount}・{combo.friesLabel}・副食 {combo.sideCount}・飲品 {combo.drinkCount}・氣泡飲 +$10
                    {combo.extraSauceCount > 0 ? `・額外沾醬 ${combo.extraSauceCount}` : ""}
                    {combo.includesTruffle ? "・附松露酸奶醬" : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </Fold>

        <Fold id="sauces" label="美式醬料" hint="常態沾醬 30，松露酸奶醬 40" open={openId === "sauces"} onToggle={() => toggle("sauces")}>
          <ul>
            {ALA_CARTE_SAUCES.map((item) => (
              <ItemRow
                key={item.id}
                name={item.name}
                markId={item.id}
                detail={notes[item.name]}
                browseOnly={browseOnly}
                priceLabel={`NT$ ${item.price}`}
                quantity={simpleQuantity(lines, "sauce", item.id)}
                actionLabel="加購"
                soldOut={isNamedSoldOut(item.name, soldOut)}
                onAdd={() => onChangeSimple(item, 1)}
                onDelta={(delta) => onChangeSimple(item, delta)}
              />
            ))}
          </ul>
        </Fold>
      </div>
      <p className="px-2 pt-4 text-center text-xs leading-5 text-muted">
        本頁為預訂自取，不提供外送。請於取餐編號叫號後現場付款。
      </p>
    </div>
  );
}

function Fold({
  id,
  label,
  hint,
  open,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section id={id}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border-[3px] border-white bg-caramel px-4 py-2.5 text-left text-white shadow-sm active:scale-[0.98]"
        >
          <span className="min-w-0">
            <span className="block text-base font-black leading-6">{label}</span>
            <span className="mt-1 block text-sm font-bold leading-5 text-white">{hint}</span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h2>
      {open ? <div className="px-1 pt-1">{children}</div> : null}
    </section>
  );
}

function ItemRow({
  name,
  markId,
  detail,
  priceLabel,
  quantity,
  actionLabel,
  soldOut,
  browseOnly = false,
  onAdd,
  onDelta,
}: {
  name: string;
  markId?: string;
  detail?: string;
  priceLabel: string;
  quantity: number;
  actionLabel: string;
  soldOut: boolean;
  browseOnly?: boolean;
  onAdd: () => void;
  onDelta: (delta: number) => void;
}) {
  return (
    <li className={`flex items-center gap-2 border-b border-stroke py-2 last:border-b-0 ${soldOut ? "opacity-60 grayscale" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="flex min-w-0 flex-wrap items-center gap-1 text-sm font-bold leading-5 text-ink">
            <span>{name}</span>
            {markId ? <MenuMarks id={markId} /> : null}
          </h3>
          <p className="shrink-0 text-sm font-bold tabular-nums text-caramel">{priceLabel}</p>
        </div>
        {detail ? <p className="mt-0.5 text-xs leading-4 text-muted">{detail}</p> : null}
        {soldOut ? <p className="text-xs font-bold text-[#9F2D12]">今日已售完</p> : null}
      </div>
      <QuantityAction quantity={quantity} actionLabel={actionLabel} soldOut={soldOut} browseOnly={browseOnly} onAdd={onAdd} onDelta={onDelta} />
    </li>
  );
}

function QuantityAction({
  quantity,
  actionLabel,
  soldOut,
  browseOnly,
  onAdd,
  onDelta,
}: {
  quantity: number;
  actionLabel: string;
  soldOut: boolean;
  browseOnly: boolean;
  onAdd: () => void;
  onDelta: (delta: number) => void;
}) {
  if (browseOnly && quantity === 0) return null;
  if (soldOut && quantity === 0) {
    return (
      <button type="button" disabled className="h-8 shrink-0 rounded-full bg-[#D6D3D1] px-3 text-xs font-bold text-[#78716C]">
        售完
      </button>
    );
  }
  if (quantity > 0) {
    return (
      <QtyStepper
        compact
        quantity={quantity}
        min={0}
        max={soldOut || browseOnly ? quantity : 99}
        onDecrease={() => onDelta(-1)}
        onIncrease={() => onDelta(1)}
      />
    );
  }
  return <SmallButton onClick={onAdd}>{actionLabel}</SmallButton>;
}

function SmallButton({
  children,
  disabled = false,
  onClick,
}: {
  children: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-8 shrink-0 rounded-full bg-caramel px-3 text-xs font-black tracking-wide text-white active:scale-[0.98] disabled:bg-[#D6D3D1] disabled:text-[#78716C] disabled:active:scale-100"
    >
      {children}
    </button>
  );
}
