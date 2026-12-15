import { useId } from "react";
import { Star } from "lucide-react";
import { isChefPick, sauceHeat, type HeatLevel } from "@/data/menu";

export function MenuMarks({ id }: { id: string }) {
  const heat = sauceHeat(id);
  const chef = isChefPick(id);
  if (heat === null && !chef) return null;

  return (
    <span className="inline-flex items-center gap-1">
      {heat !== null ? <HeatMark level={heat} /> : null}
      {chef ? (
        <span className="inline-flex text-[#E2A100]" title="主廚推薦" role="img" aria-label="主廚推薦">
          <Star className="h-4 w-4 fill-current" aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}

function HeatMark({ level }: { level: HeatLevel }) {
  const label = level === 2 ? "較有存在感" : level === 1 ? "帶點辣感" : "溫和微辣";
  return (
    <span className="inline-flex items-center gap-0.5 text-[#D63A1E]" role="img" aria-label={label} title={label}>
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
  return (
    <svg viewBox="0 0 22 34" className="h-6 w-[15px]" aria-hidden="true">
      <Stem />
      <Pepper fill="currentColor" />
    </svg>
  );
}

function HalfChili() {
  const clipId = `chili-half-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 22 34" className="h-6 w-[15px]" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <rect width="12.4" height="34" />
        </clipPath>
      </defs>
      <Pepper fill="#F0C2B4" />
      <g clipPath={`url(#${clipId})`}>
        <Pepper fill="#D63A1E" />
      </g>
      <Stem />
    </svg>
  );
}

function Stem() {
  return <path fill="#3F7D4E" d="M11.2 1.5c1.8 1.4 4 .3 4.8-1.3-1.4 2.1-3.3 2.7-4.9 1.9.5 1.2-.2 2.3-1.6 2.7-.7-1.6-.2-2.8 1.7-3.3z" />;
}

function Pepper({ fill }: { fill: string }) {
  return (
    <path
      fill={fill}
      d="M11 7c4.5-.6 7.5 2.5 7.8 7 .4 5-1.3 10.5-3.6 14.5-1 1.9-1.4 3.7-2.6 4.7-1 .8-2.2 0-2-1.2-1.2-2.5-3-6.5-4-11.5-.8-4.5 0-9.5 2.4-11.9.8-1 1.4-1.4 2-1.6z"
    />
  );
}
