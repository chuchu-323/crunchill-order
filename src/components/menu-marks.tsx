import { Star } from "lucide-react";
import { isChefPick, isSpecialItem, sauceHeat, type HeatLevel } from "@/data/menu";

export function MenuMarks({ id }: { id: string }) {
  const heat = sauceHeat(id);
  const chef = isChefPick(id);
  const special = isSpecialItem(id);
  if (heat === null && !chef && !special) return null;

  return (
    <span className="inline-flex items-center gap-1">
      {heat !== null ? <HeatMark level={heat} /> : null}
      {chef ? (
        <span className="inline-flex text-[#E2A100]" title="主廚推薦" role="img" aria-label="主廚推薦">
          <Star className="h-4 w-4 fill-current" aria-hidden="true" />
        </span>
      ) : null}
      {special ? (
        <span className="rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-black leading-none tracking-wide text-white">
          special
        </span>
      ) : null}
    </span>
  );
}

function HeatMark({ level }: { level: HeatLevel }) {
  const label = level === 2 ? "較有存在感" : level === 1 ? "帶點辣感" : "溫和微辣";
  return (
    <span className="inline-flex items-center gap-px text-[#D63A1E]" role="img" aria-label={label} title={label}>
      {level === 2 ? (
        <>
          <Chili />
          <Chili />
        </>
      ) : null}
      {level === 1 ? <Chili /> : null}
      {level === 0.5 ? <HalfChili /> : null}
    </span>
  );
}

function Chili() {
  return <ChiliGlyph className="h-4 w-3.5" />;
}

function HalfChili() {
  return (
    <span className="inline-flex items-center">
      <span className="inline-flex h-4 w-[7px] overflow-hidden">
        <ChiliGlyph className="h-4 w-3.5 max-w-none shrink-0" />
      </span>
      <span className="text-[11px] font-black leading-none" aria-hidden="true">
        ½
      </span>
    </span>
  );
}

function ChiliGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 20" className={className} aria-hidden="true">
      <path
        fill="#3F7D4E"
        d="M9.1 1.1c.3 1.2 1.2 2.1 2.4 2.4-.4.8-1.2 1.3-2.1 1.4C8.4 3.5 7.9 2 8.2 1c.2-.3.6-.2.9.1z"
      />
      <path
        fill="currentColor"
        d="M8.7 4.6c1.8.1 3.4 1.1 4.3 2.6 1.3 2.2 1.1 5.1-.4 7.2-1.6 2.2-4.4 3.1-6.8 2.2-2.1-.8-3.4-2.7-3.4-4.9-.1-1.6.5-2.7 1-4 .6-1.5 1.2-3.1 2.5-3.8.6-.3 1.7 0 2.8.7z"
      />
    </svg>
  );
}
