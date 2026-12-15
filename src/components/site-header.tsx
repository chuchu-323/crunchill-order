"use client";

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";

export type HeaderProfile =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "line"; displayName: string; pictureUrl: string | null };

const FLOAT_THRESHOLD = 220;

export function SiteHeader({ profile }: { profile: HeaderProfile }) {
  const [showDot, setShowDot] = useState(false);

  useEffect(() => {
    function update() {
      setShowDot(window.scrollY > FLOAT_THRESHOLD);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <header className="bg-caramel">
        <div className="px-2 pt-[env(safe-area-inset-top)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-banner.png"
            alt="CRUNCHiLL 美式沾醬炸雞專賣店"
            className="mx-auto block h-auto w-full"
          />
        </div>
        <div className="flex items-center justify-between gap-2 px-3 pb-3">
          <p className="min-w-0 text-sm font-black tracking-wide text-white">現炸現做・約 10–15 分鐘</p>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href="/admin"
              className="inline-flex h-9 items-center rounded-full border border-white/80 px-3 text-sm font-black tracking-wide text-white active:scale-[0.98]"
            >
              後台
            </a>
            <ProfileBadge profile={profile} />
          </div>
        </div>
      </header>

      <button
        type="button"
        onClick={scrollToTop}
        aria-label="回到頂端"
        aria-hidden={!showDot}
        tabIndex={showDot ? 0 : -1}
        className={`fixed top-[max(0.55rem,env(safe-area-inset-top))] right-3 z-[45] grid h-11 w-11 place-items-center rounded-full bg-white shadow-[0_8px_22px_rgba(44,33,28,0.28)] ring-2 ring-white transition-all duration-300 active:scale-95 ${
          showDot ? "pointer-events-auto scale-100 opacity-100" : "pointer-events-none scale-75 opacity-0"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-square.jpg" alt="" className="h-9 w-9 rounded-full object-cover" />
      </button>
    </>
  );
}

function ProfileBadge({ profile }: { profile: HeaderProfile }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2 py-1 text-caramel shadow-sm" aria-live="polite">
      {profile.status === "line" ? (
        <LineAvatar name={profile.displayName} pictureUrl={profile.pictureUrl} />
      ) : (
        <span className="grid h-7 w-7 place-items-center rounded-full bg-sand text-caramel">
          <UserRound className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      <p className="truncate text-[11px] font-black leading-4 min-[360px]:text-xs">
        {profile.status === "loading"
          ? "連線中"
          : profile.status === "guest"
            ? "訪客預覽"
            : profile.displayName}
      </p>
    </div>
  );
}

function LineAvatar({ name, pictureUrl }: { name: string; pictureUrl: string | null }) {
  const [broken, setBroken] = useState(false);
  if (pictureUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={pictureUrl}
        alt=""
        width={28}
        height={28}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-7 w-7 rounded-full object-cover ring-2 ring-caramel"
      />
    );
  }

  const initial = name.trim().slice(0, 1) || "客";
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full bg-caramel text-xs font-black text-white">
      {initial}
    </span>
  );
}
