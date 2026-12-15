import { Star } from "lucide-react";
import { MenuMarks } from "@/components/menu-marks";

const NOTICES = [
  "提供當日或隔日預訂，如需團體大量訂單請直接聯絡官方 LINE。",
  "若遇不可抗力之因素，店家可能會通知訂單取消或延後取餐時間。",
] as const;

export function StoreNotices() {
  return (
    <aside className="rounded-2xl border border-[#E7C3B0] bg-[#FFF4EC] px-4 py-3">
      <p className="text-sm font-bold text-caramel">訂餐須知</p>
      <ol className="mt-2 space-y-2">
        {NOTICES.map((notice, index) => (
          <li key={notice} className="flex gap-2 text-sm leading-6 text-ink">
            <span className="mt-0.5 font-bold text-caramel tabular-nums">{index + 1}.</span>
            <span>{notice}</span>
          </li>
        ))}
      </ol>

      <div className="mt-3 border-t border-[#E7C3B0] pt-3">
        <p className="text-sm font-bold text-caramel">菜單圖示說明</p>
        <ul className="mt-2 space-y-2 text-sm leading-6 text-ink">
          <li className="flex items-center gap-2">
            <MenuMarks id="buffalo" />
            <span>辣椒越多代表越辣</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-flex shrink-0 text-[#E2A100]" aria-hidden="true">
              <Star className="h-4 w-4 fill-current" />
            </span>
            <span>星星是主廚推薦</span>
          </li>
        </ul>
      </div>
    </aside>
  );
}
