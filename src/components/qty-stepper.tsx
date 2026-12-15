import { Minus, Plus } from "lucide-react";

type QtyStepperProps = {
  quantity: number;
  min?: number;
  max?: number;
  compact?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseLabel?: string;
  increaseLabel?: string;
};

export function QtyStepper({
  quantity,
  min = 0,
  max = 99,
  compact = false,
  onDecrease,
  onIncrease,
  decreaseLabel = "減少數量",
  increaseLabel = "增加數量",
}: QtyStepperProps) {
  const button = compact
    ? "grid h-8 w-8 place-items-center rounded-lg"
    : "grid h-12 w-12 place-items-center rounded-xl";
  const icon = compact ? "h-4 w-4" : "h-5 w-5";
  return (
    <div className={`flex items-center ${compact ? "gap-1" : "gap-2"}`}>
      <button
        type="button"
        onClick={onDecrease}
        aria-label={decreaseLabel}
        disabled={quantity <= min}
        className={`${button} border border-stroke bg-paper text-ink disabled:opacity-35`}
      >
        <Minus className={icon} aria-hidden="true" />
      </button>
      <span className={`text-center font-bold tabular-nums text-ink ${compact ? "w-5 text-sm" : "w-8 text-lg"}`}>
        {quantity}
      </span>
      <button
        type="button"
        onClick={onIncrease}
        aria-label={increaseLabel}
        disabled={quantity >= max}
        className={`${button} bg-caramel text-white disabled:opacity-35`}
      >
        <Plus className={icon} aria-hidden="true" />
      </button>
    </div>
  );
}
