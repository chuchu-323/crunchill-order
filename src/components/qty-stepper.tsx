import { Minus, Plus } from "lucide-react";

type QtyStepperProps = {
  quantity: number;
  min?: number;
  max?: number;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseLabel?: string;
  increaseLabel?: string;
};

export function QtyStepper({
  quantity,
  min = 0,
  max = 99,
  onDecrease,
  onIncrease,
  decreaseLabel = "減少數量",
  increaseLabel = "增加數量",
}: QtyStepperProps) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onDecrease}
        aria-label={decreaseLabel}
        disabled={quantity <= min}
        className="grid h-12 w-12 place-items-center rounded-xl border border-stroke bg-paper text-ink disabled:opacity-35"
      >
        <Minus className="h-5 w-5" aria-hidden="true" />
      </button>
      <span className="w-8 text-center text-lg font-bold tabular-nums text-ink">{quantity}</span>
      <button
        type="button"
        onClick={onIncrease}
        aria-label={increaseLabel}
        disabled={quantity >= max}
        className="grid h-12 w-12 place-items-center rounded-xl bg-caramel text-white disabled:opacity-35"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
