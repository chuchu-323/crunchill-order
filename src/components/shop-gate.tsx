type ShopGateProps = {
  mode: "closed" | "banned";
  closeReason: string;
};

export function ShopGate({ mode, closeReason }: ShopGateProps) {
  const closed = mode === "closed";
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-paper px-5" role="dialog" aria-modal="true" aria-labelledby="shop-gate-title">
      <section className="w-full max-w-md rounded-3xl border border-[#E7C3B0] bg-white px-6 py-8 text-center shadow-[0_16px_40px_rgba(217,93,30,0.12)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-on-white.jpg" alt="CRUNCHiLL" className="mx-auto h-28 w-auto object-contain" />
        <h1 id="shop-gate-title" className="mt-3 text-2xl font-bold leading-snug text-ink">
          {closed ? "目前門市休息中・暫停線上預訂" : "線上預訂功能已暫停"}
        </h1>
        {closed && closeReason ? (
          <p className="mt-4 inline-flex rounded-full bg-[#FFF4EC] px-3 py-1 text-sm font-bold text-caramel">{closeReason}</p>
        ) : null}
        <p className="mt-4 text-sm leading-7 text-ink">
          {closed
            ? "本店目前為非營業／打烊時段，請於營業時間再行預訂取餐；如有任何疑問或預訂需求，請直接聯絡官方 LINE 詢問！"
            : "系統偵測您的帳號或聯絡電話累計達 2 次未取餐（棄單）紀錄，目前無法使用線上預訂自取功能。如需購買餐點請直接至門市現場點餐，若有特殊原因請私訊官方 LINE 聯繫申訴。"}
        </p>
      </section>
    </div>
  );
}
