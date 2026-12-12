"use client";

import { useState } from "react";
import { Flame, UserRound } from "lucide-react";

export type HeaderProfile =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "line"; displayName: string; pictureUrl: string | null };

export function SiteHeader({ profile }: { profile: HeaderProfile }) {
  return (
    <header className="sticky top-0 z-40">
      <div className="bg-ink px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 text-paper">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-caramel text-white">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="truncate text-[13px] font-bold leading-5 tracking-tight min-[360px]:text-base">
              Crunchill 美式炸雞
            </h1>
          </div>
          <ProfileBadge profile={profile} />
        </div>
      </div>
      <p className="bg-caramel px-4 py-2 text-center text-[13px] font-semibold leading-5 text-white">
        現炸現做・預計等候 10–15 分鐘
      </p>
    </header>
  );
}

function ProfileBadge({ profile }: { profile: HeaderProfile }) {
  return (
    <div className="flex shrink-0 items-center gap-2" aria-live="polite">
      {profile.status === "line" ? (
        <LineAvatar name={profile.displayName} pictureUrl={profile.pictureUrl} />
      ) : (
        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-[#E7E0D6]">
          <UserRound className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <p className="max-w-[4.75rem] truncate text-right text-[11px] font-medium leading-4 text-[#E7E0D6] min-[360px]:max-w-[5.5rem] min-[360px]:text-xs">
        {profile.status === "loading"
          ? "連線中"
          : profile.status === "guest"
            ? "訪客預覽模式"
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
        width={40}
        height={40}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-9 w-9 rounded-full object-cover ring-2 ring-caramel"
      />
    );
  }

  const initial = name.trim().slice(0, 1) || "客";
  return (
    <span className="grid h-9 w-9 place-items-center rounded-full bg-caramel text-sm font-bold text-white ring-2 ring-caramel">
      {initial}
    </span>
  );
}
