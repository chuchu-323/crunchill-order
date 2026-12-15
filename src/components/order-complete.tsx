"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/lib/copy-text";

type OrderCompleteProps = {
  mode: "line" | "preview";
  pickupCode: string;
  orderText: string;
  onCloseWindow: () => void;
  onBack: () => void;
};

export function OrderComplete({
  mode,
  pickupCode,
  orderText,
  onCloseWindow,
  onBack,
}: OrderCompleteProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  return (
    <div className="px-1 pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-caramel text-white">
        <Check className="h-8 w-8" aria-hidden="true" />
      </div>
      {mode === "line" ? (
        <h2 className="mt-5 text-center text-xl font-bold leading-8 text-ink">
          預訂已送出！請準時到店報編號取餐
        </h2>
      ) : (
        <>
          <h2 className="mt-5 text-center text-xl font-bold leading-8 text-ink">訂單明細</h2>
          <p className="mt-2 text-center text-sm leading-6 text-muted">
            目前為訪客預覽模式，訂單尚未發送到 LINE 官方帳號。
          </p>
        </>
      )}
      <p className="mt-6 text-center text-sm font-medium text-muted">取餐編號</p>
      <p className="mt-1 text-center text-4xl font-bold tracking-wide text-caramel tabular-nums">
        {pickupCode}
      </p>
      <pre className="mt-6 rounded-2xl border border-dashed border-stroke bg-sand p-4 font-sans text-sm leading-6 whitespace-pre-wrap break-words text-ink">
        {orderText}
      </pre>
      {mode === "line" ? (
        <button
          type="button"
          onClick={onCloseWindow}
          className="mt-6 flex h-14 w-full items-center justify-center rounded-2xl bg-caramel text-base font-black tracking-wide text-white active:scale-[0.98]"
        >
          關閉視窗
        </button>
      ) : (
        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => {
              void copyText(orderText).then((ok) => {
                setCopied(ok);
                setCopyFailed(!ok);
              });
            }}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-caramel text-base font-black tracking-wide text-white active:scale-[0.98]"
          >
            <Copy className="h-5 w-5" aria-hidden="true" />
            一鍵複製訂單明細
          </button>
          {copied ? (
            <p role="status" className="text-center text-sm font-medium text-caramel">
              已複製到剪貼簿
            </p>
          ) : null}
          {copyFailed ? (
            <p role="alert" className="text-center text-sm font-medium text-[#9F2D12]">
              複製失敗，請手動選取上方明細
            </p>
          ) : null}
          <button
            type="button"
            onClick={onBack}
            className="flex h-12 w-full items-center justify-center rounded-2xl border border-stroke bg-white text-base font-semibold text-ink"
          >
            返回菜單
          </button>
        </div>
      )}
    </div>
  );
}
