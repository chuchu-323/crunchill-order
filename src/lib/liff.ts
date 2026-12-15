"use client";

export type LineProfile = {
  displayName: string;
  pictureUrl: string | null;
  userId: string;
};

type LiffClient = (typeof import("@line/liff"))["default"];

let liffClient: LiffClient | null = null;
let inClient = false;
let startup: Promise<LineProfile | null> | null = null;

export function startLiff(): Promise<LineProfile | null> {
  startup ??= boot();
  return startup;
}

export async function deliverOrder(text: string): Promise<"line" | "preview"> {
  await startLiff();
  if (!liffClient || !inClient || !liffClient.isInClient()) return "preview";
  if (!liffClient.isLoggedIn()) {
    liffClient.login();
    return new Promise<"line">(() => {
      /* 導向 LINE 登入，這次送單會在回來後由顧客重新確認。 */
    });
  }
  await liffClient.sendMessages([{ type: "text", text }]);
  return "line";
}

export function closeLiffWindow(): void {
  liffClient?.closeWindow();
}

async function boot(): Promise<LineProfile | null> {
  if (typeof window === "undefined") return null;
  const liffId = process.env.NEXT_PUBLIC_LIFF_ID?.trim();
  if (!liffId) return null;

  try {
    const liffModule = await import("@line/liff");
    const liff = liffModule.default;
    await liff.init({ liffId, withLoginOnExternalBrowser: false });
    liffClient = liff;
    inClient = liff.isInClient();

    if (!liff.isLoggedIn()) {
      if (inClient) liff.login();
      return null;
    }

    const profile = await liff.getProfile();
    const pictureUrl = profile.pictureUrl?.trim();
    return {
      displayName: profile.displayName.trim() || "LINE 好友",
      pictureUrl: pictureUrl ? pictureUrl : null,
      userId: profile.userId.trim(),
    };
  } catch {
    liffClient = null;
    inClient = false;
    return null;
  }
}
