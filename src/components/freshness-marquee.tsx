const MESSAGE =
  "本店每日100% 電宰冷藏鮮雞限量供應，當日鮮肉額度售完即提早打烊，不以冷凍肉替補販售。";

export function FreshnessMarquee() {
  return (
    <div
      className="overflow-hidden border-b border-[#E7C3B0] bg-[#FFF8F2]"
      role="status"
      aria-label={MESSAGE}
    >
      <div className="freshness-marquee flex w-max whitespace-nowrap py-2.5 text-sm font-bold tracking-wide text-caramel">
        <span className="px-6">{MESSAGE}</span>
        <span className="px-6" aria-hidden="true">
          {MESSAGE}
        </span>
      </div>
    </div>
  );
}
