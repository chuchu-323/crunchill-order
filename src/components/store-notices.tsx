import { Star } from "lucide-react";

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
          <li className="flex items-start gap-2">
            <span className="mt-0.5 inline-flex shrink-0 items-center gap-px text-[#D63A1E]" aria-hidden="true">
              <ChiliGlyph className="h-4 w-3.5" />
              <ChiliGlyph className="h-4 w-3.5" />
            </span>
            <span>辣椒圖示代表沾醬帶辣感；辣椒愈多表示愈有存在感，半顆則偏溫和。</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 inline-flex shrink-0 text-[#E2A100]" aria-hidden="true">
              <Star className="h-4 w-4 fill-current" />
            </span>
            <span>金色星星為主廚推薦，店內常被點的熱門口味。</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 shrink-0 rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-black leading-none tracking-wide text-white">
              special
            </span>
            <span>special 為季節／限定品項，供應狀況可能較常變動。</span>
          </li>
        </ul>
      </div>
    </aside>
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
