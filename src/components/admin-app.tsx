"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { INVENTORY_GROUPS } from "@/data/menu";
import {
  closeTimeChoices,
  dateKeyFromParts,
  hoursForDate,
  hoursFromResponse,
  serializeDay,
  serializeHours,
  taipeiDateKey,
  type HoursDayPayload,
  type HoursPayload,
} from "@/lib/business-hours";
import type { ShopReport, StoredOrder, StrikeRecord } from "@/lib/reports";
import { groupBans, orderDayKey, type CustomerBan } from "@/lib/bans";
import { orderKey, regularMarks, type RegularMark } from "@/lib/regulars";
import type { AuditEntry, StoreStatus } from "@/lib/shop-records";

const CLOSE_REASONS = ["今日已打烊休息", "換油整理中", "今日鮮雞已售完，提早打烊"] as const;

type PartnerPublic = { id: string; name: string; role?: "partner" | "staff" };

type SessionState = {
  scriptReady: boolean;
  configured: boolean;
  partners: PartnerPublic[];
  actor: PartnerPublic | null;
};

type DashboardData = {
  store: StoreStatus;
  orders: StoredOrder[];
  strikes: StrikeRecord[];
  report: ShopReport;
  audits: AuditEntry[];
};

const EMPTY_SESSION: SessionState = { scriptReady: false, configured: false, partners: [], actor: null };

export function AdminApp() {
  const [phase, setPhase] = useState<"loading" | "login" | "setup" | "pin" | "staff" | "ready">("loading");
  const [data, setData] = useState<DashboardData | null>(null);
  const [session, setSession] = useState<SessionState>(EMPTY_SESSION);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const loadRef = useRef<(mode?: "initial" | "refresh") => Promise<void>>(async () => {});
  const busyRef = useRef(false);
  const reloadAgainRef = useRef(false);
  const trustActorRef = useRef<PartnerPublic | null>(null);

  async function load(mode: "initial" | "refresh" = "refresh") {
    if (busyRef.current) {
      reloadAgainRef.current = true;
      return;
    }
    busyRef.current = true;
    if (mode === "initial") setPhase("loading");
    else setRefreshing(true);
    try {
      const stamp = Date.now();
      const [dataResponse, sessionResponse] = await Promise.all([
        fetch(`/api/admin/data?t=${stamp}`, { cache: "no-store" }),
        fetch(`/api/admin/partner?t=${stamp}`, { cache: "no-store" }),
      ]);
      if (dataResponse.status === 401 || sessionResponse.status === 401) {
        setPhase("login");
        setData(null);
        setSession(EMPTY_SESSION);
        return;
      }
      const sessionPayload = (await sessionResponse.json()) as SessionState & { ok?: boolean; actor?: PartnerPublic | null };
      const trusted = trustActorRef.current;
      trustActorRef.current = null;
      const nextSession: SessionState = sessionResponse.ok
        ? {
            scriptReady: sessionPayload.scriptReady === true,
            configured: sessionPayload.configured === true,
            partners: Array.isArray(sessionPayload.partners) ? sessionPayload.partners : [],
            actor: sessionPayload.actor ?? trusted,
          }
        : { ...EMPTY_SESSION, actor: trusted };
      setSession(nextSession);
      const payload = (await dataResponse.json()) as { ok?: boolean; error?: string } & Partial<DashboardData>;
      if (!dataResponse.ok || !payload.ok || !payload.store || !payload.report) {
        setLoadError(errorText(payload.error));
        if (mode === "initial") setData(null);
      } else {
        setData({
          store: payload.store,
          orders: payload.orders ?? [],
          strikes: payload.strikes ?? [],
          report: payload.report,
          audits: payload.audits ?? [],
        });
        setLoadError("");
        setRevision((current) => current + 1);
      }
      if (!sessionResponse.ok && dataResponse.ok) setLoadError("合夥人資料沒有載入，請按重新整理。");
      if (nextSession.scriptReady && !nextSession.configured) {
        setPhase("setup");
        return;
      }
      if (nextSession.scriptReady && nextSession.configured && !nextSession.actor) {
        setPhase("pin");
        return;
      }
      setPhase("ready");
    } catch {
      setLoadError("後台資料沒有載入，請再試一次。");
      setPhase((current) => (current === "loading" ? "ready" : current));
    } finally {
      busyRef.current = false;
      setRefreshing(false);
      if (reloadAgainRef.current) {
        reloadAgainRef.current = false;
        void load("refresh");
      }
    }
  }

  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    void loadRef.current("initial");
  }, []);

  const pull = usePullToRefresh(phase === "ready", () => loadRef.current("refresh"));

  function enterWith(actor: PartnerPublic) {
    trustActorRef.current = actor;
    setSession((current) => ({ ...current, actor }));
    setPhase("ready");
    void load("refresh");
  }

  async function logout() {
    trustActorRef.current = null;
    await fetch("/api/admin/logout", { method: "POST" });
    setData(null);
    setSession(EMPTY_SESSION);
    setPhase("login");
  }

  async function switchPartner() {
    trustActorRef.current = null;
    await fetch("/api/admin/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "lock" }),
    });
    setSession((current) => ({ ...current, actor: null }));
    setPhase("pin");
  }

  if (phase === "loading") {
    return (
      <Shell>
        <p className="text-sm text-muted">正在確認登入狀態…</p>
      </Shell>
    );
  }
  if (phase === "login") {
    return (
      <Shell>
        <LoginCard
          onSuccess={() => {
            void load("initial");
          }}
        />
      </Shell>
    );
  }
  if (phase === "setup") {
    return (
      <Shell>
        <PartnerEditor mode="create" partners={session.partners} onDone={() => void load("refresh")} onLogout={() => void logout()} />
      </Shell>
    );
  }
  if (phase === "pin") {
    return (
      <Shell>
        <PinCard partners={session.partners} onDone={enterWith} onStaff={() => setPhase("staff")} onLogout={() => void logout()} />
      </Shell>
    );
  }
  if (phase === "staff") {
    return (
      <Shell>
        <StaffCard onDone={enterWith} onBack={() => setPhase(session.actor ? "ready" : "pin")} onLogout={() => void logout()} />
      </Shell>
    );
  }

  return (
    <Shell>
      {pull > 0 ? (
        <p className="mb-3 text-center text-sm font-bold text-caramel">{pull >= 72 ? "放開以重新整理" : "往下拉重新整理"}</p>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink">營運後台</h1>
          {session.actor ? <p className="mt-1 text-sm font-bold text-caramel">操作人 {session.actor.name}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void load("refresh")}
            className="h-11 rounded-xl bg-caramel px-4 text-sm font-bold text-white disabled:opacity-60"
          >
            {refreshing ? "更新中…" : "重新整理"}
          </button>
          {session.actor ? (
            <button type="button" onClick={() => void switchPartner()} className="h-11 rounded-xl border border-stroke bg-white px-4 text-sm font-bold text-ink">
              切換合夥人
            </button>
          ) : null}
          {session.scriptReady && session.configured ? (
            <button type="button" onClick={() => setPhase("staff")} className="h-11 rounded-xl border border-stroke bg-white px-4 text-sm font-bold text-ink">
              值班登入
            </button>
          ) : null}
          <button type="button" onClick={() => void logout()} className="h-11 rounded-xl border border-stroke bg-white px-4 text-sm font-bold text-ink">
            登出
          </button>
        </div>
      </div>
      {loadError ? <p className="mb-4 rounded-2xl bg-[#FFF4EC] px-4 py-3 text-sm font-medium text-[#9F2D12]">{loadError}</p> : null}
      {!session.scriptReady ? (
        <p className="mb-4 rounded-2xl border border-[#E7C3B0] bg-white px-4 py-3 text-sm leading-6 text-ink">
          版面和重新整理已經可用。四位數密碼和操作紀錄要等試算表程式更新後才會啟動：把 gas/Code.gs 貼回 Apps Script，部署成新版本，再按重新整理。
        </p>
      ) : null}
      <div className="space-y-3 pb-16">
        {session.actor?.role === "staff" ? null : (
          <Fold title="門市營運時間" meta="點日期修改">
            <HoursPanel revision={revision} onSaved={() => load("refresh")} />
          </Fold>
        )}
        {data ? (
          <Dashboard
            data={data}
            session={session}
            onReload={() => load("refresh")}
            onPatchOrder={(orderId, createdAt, patch) => {
              setData((current) =>
                current
                  ? {
                      ...current,
                      orders: current.orders.map((order) =>
                        order.id === orderId && order.createdAt === createdAt ? { ...order, ...patch } : order,
                      ),
                    }
                  : current,
              );
            }}
            onPatchStore={(patch) => {
              setData((current) => (current ? { ...current, store: { ...current.store, ...patch } } : current));
            }}
          />
        ) : null}
      </div>
    </Shell>
  );
}

function HoursPanel({ revision, onSaved }: { revision: number; onSaved: () => Promise<void> }) {
  const todayKey = taipeiDateKey(new Date());
  const [hours, setHours] = useState<HoursPayload | null>(null);
  const [selected, setSelected] = useState(todayKey);
  const [cursor, setCursor] = useState(() => monthFromKey(todayKey));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const choices = useMemo(() => closeTimeChoices(), []);
  const parsed = hours ? hoursFromResponse({ hours }) : null;
  const selectedDay = parsed ? serializeDay(hoursForDate(parsed, selected)) : null;
  const cells = useMemo(() => monthCells(cursor.year, cursor.month), [cursor.year, cursor.month]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/hours?t=${Date.now()}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload: unknown) => {
        if (!active) return;
        const next = hoursFromResponse(payload);
        setHours(next ? serializeHours(next) : null);
      })
      .catch(() => {
        if (active) setError("營業時間讀取失敗");
      });
    return () => {
      active = false;
    };
  }, [revision]);

  function updateSelected(patch: Partial<HoursDayPayload>) {
    if (!selectedDay) return;
    setHours((current) =>
      current ? { ...current, dates: { ...current.dates, [selected]: { ...selectedDay, ...patch } } } : current,
    );
    setMessage("");
  }

  function shiftMonth(delta: number) {
    setCursor((current) => {
      const next = current.month + delta;
      if (next < 1) return { year: current.year - 1, month: 12 };
      if (next > 12) return { year: current.year + 1, month: 1 };
      return { year: current.year, month: next };
    });
  }

  async function save() {
    if (!hours || !selectedDay) return;
    if (!selectedDay.closed && selectedDay.open >= selectedDay.close) {
      setError("最早取餐必須早於最晚取餐。");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_business_hours", hours }),
    });
    setSaving(false);
    const problem = await actionError(response, "營業時間沒有存進去，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    setMessage("已更新這一天的營業時間。若今天改成公休，營業狀態會一起改成休息中。");
    await onSaved();
  }

  return (
    <div>
      <p className="text-sm leading-6 text-muted">點選日期後修改當天是否公休，以及最早、最晚取餐。沒有單獨設定的日期，仍沿用原本的每週預設。預設最早 14:15、最晚 21:45，線上點餐在最晚取餐前 30 分鐘截止。</p>
      {hours && parsed && selectedDay ? (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => shiftMonth(-1)} className="h-10 rounded-xl border border-stroke px-3 text-sm font-bold text-ink">
              上個月
            </button>
            <p className="text-sm font-black text-ink">
              {cursor.year} 年 {cursor.month} 月
            </p>
            <button type="button" onClick={() => shiftMonth(1)} className="h-10 rounded-xl border border-stroke px-3 text-sm font-bold text-ink">
              下個月
            </button>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted">
            {["日", "一", "二", "三", "四", "五", "六"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((dateKey, index) => {
              if (!dateKey) return <span key={`empty-${index}`} />;
              const day = serializeDay(hoursForDate(parsed, dateKey));
              const active = dateKey === selected;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelected(dateKey)}
                  className={`min-h-14 rounded-xl px-1 py-1 text-left ${
                    active ? "bg-caramel text-white" : day.closed ? "bg-ink text-white" : "border border-stroke bg-white text-ink"
                  }`}
                >
                  <span className="block text-sm font-black">{Number(dateKey.slice(8))}</span>
                  <span className="block text-[10px] font-bold leading-3">{day.closed ? "公休" : `${day.open}`}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-2xl border border-stroke px-3 py-3">
            <p className="text-sm font-black text-ink">{selected.replaceAll("-", "/")} {weekdayLabel(selected)}</p>
            <button
              type="button"
              onClick={() => updateSelected({ closed: !selectedDay.closed })}
              className={`mt-3 h-10 rounded-xl px-3 text-sm font-bold ${selectedDay.closed ? "bg-ink text-white" : "border border-stroke bg-white text-ink"}`}
            >
              {selectedDay.closed ? "公休" : "營業"}
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <select
                aria-label="最早取餐"
                value={selectedDay.open}
                disabled={selectedDay.closed}
                onChange={(event) => updateSelected({ open: event.target.value })}
                className="h-10 min-w-0 rounded-xl border border-stroke bg-white px-2 text-sm font-bold text-ink disabled:bg-[#FFF4EC] disabled:text-muted"
              >
                {choices.map((choice) => (
                  <option key={`open-${choice.value}`} value={choice.value}>
                    最早 {choice.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="最晚取餐"
                value={selectedDay.close}
                disabled={selectedDay.closed}
                onChange={(event) => updateSelected({ close: event.target.value })}
                className="h-10 min-w-0 rounded-xl border border-stroke bg-white px-2 text-sm font-bold text-ink disabled:bg-[#FFF4EC] disabled:text-muted"
              >
                {choices.map((choice) => (
                  <option key={`close-${choice.value}`} value={choice.value}>
                    最晚 {choice.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-caramel text-base font-black tracking-wide text-white disabled:bg-[#F0C2A4]"
          >
            {saving ? "儲存中…" : "儲存這一天"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">正在讀取營業時間…</p>
      )}
      {message ? <p className="mt-3 text-sm font-bold text-caramel">{message}</p> : null}
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </div>
  );
}

function monthFromKey(dateKey: string): { year: number; month: number } {
  return { year: Number(dateKey.slice(0, 4)), month: Number(dateKey.slice(5, 7)) };
}

function monthCells(year: number, month: number): (string | null)[] {
  const firstKey = dateKeyFromParts(year, month, 1);
  const weekday = ["日", "一", "二", "三", "四", "五", "六"].indexOf(weekdayLabel(firstKey).replace("週", ""));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: Math.max(weekday, 0) }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(dateKeyFromParts(year, month, day));
  return cells;
}

function weekdayLabel(dateKey: string): string {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", weekday: "short" }).format(
    new Date(`${dateKey}T12:00:00+08:00`),
  );
  return `週${ { Sun: "日", Mon: "一", Tue: "二", Wed: "三", Thu: "四", Fri: "五", Sat: "六" }[weekday] ?? "" }`;
}

function Dashboard({
  data,
  session,
  onReload,
  onPatchOrder,
  onPatchStore,
}: {
  data: DashboardData;
  session: SessionState;
  onReload: () => Promise<void>;
  onPatchOrder: (orderId: string, createdAt: string, patch: Partial<StoredOrder>) => void;
  onPatchStore: (patch: Partial<StoreStatus>) => void;
}) {
  const staff = session.actor?.role === "staff";
  const marks = useMemo(() => regularMarks(data.orders, data.strikes), [data.orders, data.strikes]);
  const pending = data.orders.filter((order) => order.status !== "已棄單" && order.status !== "已完成" && order.status !== "已取餐");
  const dropped = data.orders.filter((order) => order.status === "已棄單");
  const pickedUp = data.orders.filter((order) => order.status === "已完成" || order.status === "已取餐");
  const soldOut = data.store.soldOutItems.length;

  return (
    <>
      <Fold title="營業狀態" meta={data.store.isOpen ? "營業中" : "休息中"}>
        <StoreConsole store={data.store} onReload={onReload} onPatchStore={onPatchStore} />
      </Fold>
      <Fold title="訂單列表" meta={pending.length > 0 ? `${pending.length} 筆未標記` : "沒有未標記"} nudge={pending.length}>
        <OrderList
          orders={pending}
          marks={marks}
          onReload={onReload}
          onPatchOrder={onPatchOrder}
          showActions
          allowNoshow={!staff}
          allowEdit={!staff}
          empty="沒有未標記的訂單。"
          hint="同一位客人，本週超過 4 次且沒有棄單，或本月滿 15 次，會標成常客。"
        />
      </Fold>
      <Fold title="商品列表" meta={soldOut > 0 ? `${soldOut} 項售完` : "供應中"}>
        <InventoryPanel soldOutItems={data.store.soldOutItems} itemNotes={data.store.itemNotes} allowNotes={!staff} onReload={onReload} />
      </Fold>
      {staff ? null : (
      <Fold title="棄單列表" meta={dropped.length > 0 ? `${dropped.length} 筆` : "沒有棄單"}>
        <OrderList
          orders={dropped}
          marks={marks}
          onReload={onReload}
          onPatchOrder={onPatchOrder}
          showActions={false}
          allowDelete
          empty="沒有棄單。"
          hint="這裡是訂單明細裡的已棄單紀錄。刪掉只會移除這一筆，不會再改黑名單次數。"
        />
      </Fold>
      )}
      <Fold title="已取餐列表" meta={pickedUp.length > 0 ? `${pickedUp.length} 筆` : "還沒有"}>
        <OrderList
          orders={pickedUp}
          marks={marks}
          onReload={onReload}
          onPatchOrder={onPatchOrder}
          showActions={false}
          allowEdit={!staff}
          empty="還沒有已取餐的訂單。"
          hint={staff ? "值班人員可以查看已取餐訂單。" : "現場餐點和訂單不同時，可在這裡改餐點明細和總金額。"}
        />
      </Fold>
      {staff ? null : (
      <Fold title="黑名單" meta={data.strikes.length > 0 ? "有紀錄" : "沒有"}>
        <Blacklist orders={data.orders} strikes={data.strikes} onReload={onReload} />
      </Fold>
      )}
      {staff ? null : (
      <Fold title="營收報表" meta={`本月 ${data.report.month.orders} 單`}>
        <ReportPanel report={data.report} />
      </Fold>
      )}
      {staff ? null : (
      <Fold title="操作紀錄" meta={data.audits[0] ? data.audits[0].actor : "還沒有"}>
        <AuditList audits={data.audits} />
      </Fold>
      )}
      {session.actor && !staff ? (
        <Fold title="我的四位數密碼" meta={session.actor.name}>
          <OwnPinForm name={session.actor.name} />
        </Fold>
      ) : null}
    </>
  );
}

function StoreConsole({
  store,
  onReload,
  onPatchStore,
}: {
  store: StoreStatus;
  onReload: () => Promise<void>;
  onPatchStore: (patch: Partial<StoreStatus>) => void;
}) {
  const [reason, setReason] = useState(store.closeReason || CLOSE_REASONS[0]);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nextReason = custom.trim() || reason;

  async function toggle(isOpen: boolean) {
    setBusy(true);
    setError("");
    const previous = { isOpen: store.isOpen, closeReason: store.closeReason };
    onPatchStore({ isOpen, closeReason: isOpen ? "" : nextReason });
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_store_status", isOpen, closeReason: isOpen ? "" : nextReason }),
    });
    setBusy(false);
    const payload = (await response.clone().json().catch(() => ({}))) as { isOpen?: unknown; closeReason?: unknown; updatedAt?: unknown };
    const problem = await actionError(response, "狀態沒有切換，請再試一次。");
    if (problem) {
      onPatchStore(previous);
      setError(problem);
      return;
    }
    if (typeof payload.isOpen === "boolean") {
      onPatchStore({
        isOpen: payload.isOpen,
        closeReason: typeof payload.closeReason === "string" ? payload.closeReason : "",
        updatedAt: typeof payload.updatedAt === "string" ? payload.updatedAt : store.updatedAt,
      });
    }
    void onReload();
  }

  return (
    <div>
      <p className="text-lg font-bold text-ink">
        {store.isOpen ? "🟢 營業中｜開放線上預訂" : "🔴 休息中／已打烊｜已暫停線上預訂"}
      </p>
      {!store.isOpen && store.closeReason ? (
        <p className="mt-2 inline-flex rounded-full bg-[#FFF4EC] px-3 py-1 text-sm font-bold text-caramel">{store.closeReason}</p>
      ) : null}
      <p className="mt-2 text-sm text-muted">最後切換：{formatTaipei(store.updatedAt)}</p>
      {store.closeReason === "今日公休" || store.closeReason === "已過最後取餐時間" || store.closeReason === "尚未到中午12點" ? (
        <p className="mt-3 text-sm leading-6 text-ink">
          {store.closeReason === "今日公休"
            ? "今天是公休日，營業狀態已改為休息中。若要恢復接單，請先在門市營運時間把今天改回營業。"
            : store.closeReason === "尚未到中午12點"
              ? "尚未到中午 12:00，營業狀態維持休息中。中午 12:00 後會再開放。"
              : "已過今天最後取餐時間，營業狀態已自動改為休息中。隔天中午 12:00 前會維持休息中。"}
        </p>
      ) : store.isOpen ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {CLOSE_REASONS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={reason === item && custom.trim().length === 0}
                onClick={() => {
                  setReason(item);
                  setCustom("");
                }}
                className={`rounded-full border px-3 py-2 text-sm font-semibold ${
                  reason === item && custom.trim().length === 0
                    ? "border-caramel bg-[#FFF4EC] text-caramel"
                    : "border-stroke bg-paper text-ink"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <input
            value={custom}
            onChange={(event) => setCustom(event.target.value.slice(0, 80))}
            placeholder="或輸入自訂原因"
            className="h-12 w-full rounded-xl border border-stroke bg-white px-3 text-base text-ink outline-none focus:border-caramel"
          />
          <button
            type="button"
            disabled={busy || nextReason.length === 0}
            onClick={() => void toggle(false)}
            className="h-12 w-full rounded-xl bg-[#9F2D12] text-sm font-bold text-white disabled:opacity-40"
          >
            切換為休息中（暫停預訂）
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void toggle(true)}
          className="mt-4 h-12 w-full rounded-xl bg-[#3F7D4E] text-sm font-bold text-white disabled:opacity-40"
        >
          切換為營業中（開放預訂）
        </button>
      )}
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </div>
  );
}

function InventoryPanel({
  soldOutItems,
  itemNotes,
  allowNotes,
  onReload,
}: {
  soldOutItems: string[];
  itemNotes: Record<string, string>;
  allowNotes: boolean;
  onReload: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<string[]>(soldOutItems);
  const [notes, setNotes] = useState<Record<string, string>>(itemNotes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [noteMessage, setNoteMessage] = useState("");
  const savedKey = soldOutItems.join("\n");
  const notesKey = JSON.stringify(itemNotes);
  useEffect(() => {
    setDraft(soldOutItems);
  }, [savedKey, soldOutItems]);
  useEffect(() => {
    setNotes(itemNotes);
  }, [notesKey, itemNotes]);
  const dirty = useMemo(() => draft.join("\n") !== savedKey, [draft, savedKey]);
  const notesDirty = useMemo(() => JSON.stringify(notes) !== notesKey, [notes, notesKey]);

  async function save(names: string[]) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_sold_out", soldOutItems: names }),
    });
    setBusy(false);
    const problem = await actionError(response, "庫存狀態沒有儲存，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    await onReload();
  }

  function toggle(name: string) {
    setDraft((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  return (
    <div>
      <div className="flex items-start justify-end gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void save([])}
          className="shrink-0 rounded-xl border border-[#3F7D4E] px-3 py-2 text-xs font-bold text-[#3F7D4E] disabled:opacity-40"
        >
          全部恢復供應（開店重置）
        </button>
      </div>
      <div className="mt-4 space-y-5">
        {INVENTORY_GROUPS.map((group) => (
          <div key={group.title}>
            <h3 className="text-sm font-bold text-muted">{group.title}</h3>
            <ul className="mt-2 grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
              {group.names.map((name) => {
                const sold = draft.includes(name);
                return (
                  <li key={name}>
                    <button
                      type="button"
                      aria-pressed={sold}
                      onClick={() => toggle(name)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3 py-3 text-left ${
                        sold ? "border-[#E7B4A8] bg-[#FFF4EC]" : "border-[#CDE5D3] bg-[#F3FAF5]"
                      }`}
                    >
                      <span className="text-sm font-bold text-ink">{name}</span>
                      <span className={`text-xs font-bold ${sold ? "text-[#9F2D12]" : "text-[#3F7D4E]"}`}>
                        {sold ? "已售完" : "供應中"}
                      </span>
                    </button>
                    {allowNotes ? (
                      <label className="mt-2 block">
                        <span className="sr-only">{name}商品說明</span>
                        <input
                          value={notes[name] ?? ""}
                          onChange={(event) => {
                            const value = event.target.value.slice(0, 80);
                            setNotes((current) => ({ ...current, [name]: value }));
                            setNoteMessage("");
                          }}
                          placeholder="商品說明，會顯示在點餐頁"
                          className="h-10 w-full rounded-xl border border-stroke bg-white px-3 text-sm text-ink outline-none focus:border-caramel"
                        />
                        {notes[name]?.trim() ? <p className="mt-1 text-xs leading-4 text-muted">預覽：{notes[name].trim()}</p> : null}
                      </label>
                    ) : notes[name] ? (
                      <p className="mt-1 text-xs leading-4 text-muted">{notes[name]}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !dirty}
        onClick={() => void save(draft)}
        className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40"
      >
        儲存庫存狀態
      </button>
      {allowNotes ? (
        <button
          type="button"
          disabled={busy || !notesDirty}
          onClick={() => void saveNotes()}
          className="mt-2 h-12 w-full rounded-xl border border-caramel text-sm font-black tracking-wide text-caramel disabled:opacity-40"
        >
          儲存商品說明
        </button>
      ) : null}
      {noteMessage ? <p className="mt-2 text-sm font-medium text-[#3F7D4E]">{noteMessage}</p> : null}
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </div>
  );

  async function saveNotes() {
    setBusy(true);
    setError("");
    setNoteMessage("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_item_notes", notes }),
    });
    setBusy(false);
    const problem = await actionError(response, "商品說明沒有存進去，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    setNoteMessage("已儲存。客人重新打開點餐頁就會看到新的說明。");
    await onReload();
  }
}

function ReportPanel({ report }: { report: ShopReport }) {
  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
        <MetricCard title="當週銷貨總金額" amount={report.week.revenue} count={report.week.orders} />
        <MetricCard title="當月銷貨總金額" amount={report.month.revenue} count={report.month.orders} />
      </div>
      <div className="rounded-3xl border border-stroke bg-white p-4">
        <h2 className="text-base font-bold text-ink">隔月對比（本月 vs 上月）</h2>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <MomCell label="營收" current={report.month.revenue} previous={report.previousMonth.revenue} pct={report.mom.revenuePct} money />
          <MomCell label="單數" current={report.month.orders} previous={report.previousMonth.orders} pct={report.mom.ordersPct} />
          <MomCell label="件數" current={report.month.pieces} previous={report.previousMonth.pieces} pct={report.mom.piecesPct} />
        </dl>
      </div>
      <div className="rounded-3xl border border-stroke bg-white p-4">
        <h2 className="text-base font-bold text-ink">各品項本月與上月銷量</h2>
        {report.itemCompare.length === 0 ? (
          <p className="mt-3 text-sm text-muted">這個月和上個月都還沒有可計入的訂單。</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[24rem] text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-2 font-semibold">品項</th>
                  <th className="py-2 font-semibold">本月</th>
                  <th className="py-2 font-semibold">上月</th>
                  <th className="py-2 font-semibold">增減</th>
                </tr>
              </thead>
              <tbody>
                {report.itemCompare.map((item) => (
                  <tr key={item.name} className="border-t border-stroke">
                    <td className="py-2 font-medium text-ink">{item.name}</td>
                    <td className="py-2 tabular-nums">{item.current}</td>
                    <td className="py-2 tabular-nums">{item.previous}</td>
                    <td className="py-2 tabular-nums">{item.current - item.previous}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ChartCard title="各品項銷量排行">
        <BarList rows={report.itemRanking.map((item) => ({ label: item.name, value: item.count }))} />
      </ChartCard>
      <ChartCard title="訂單訂購時間分布（24 小時制）">
        <HourBars hours={report.orderHours} />
      </ChartCard>
      <ChartCard title="訂單領取時間分布">
        <HourBars hours={report.pickupHours} />
      </ChartCard>
    </section>
  );
}

function OrderList({
  orders,
  marks,
  onReload,
  onPatchOrder,
  showActions,
  allowDelete = false,
  allowNoshow = true,
  allowEdit = false,
  empty,
  hint,
}: {
  orders: StoredOrder[];
  marks: Map<string, RegularMark>;
  onReload: () => Promise<void>;
  onPatchOrder: (orderId: string, createdAt: string, patch: Partial<StoredOrder>) => void;
  showActions: boolean;
  allowDelete?: boolean;
  allowNoshow?: boolean;
  allowEdit?: boolean;
  empty: string;
  hint?: string;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<StoredOrder | null>(null);

  async function update(order: StoredOrder, action: "mark_complete" | "mark_noshow") {
    setError("");
    setBusyId(order.id);
    const previous = order.status;
    if (action === "mark_complete") onPatchOrder(order.id, order.createdAt, { status: "已完成" });
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, orderId: order.id, createdAt: order.createdAt }),
    });
    setBusyId(null);
    const problem = await actionError(response, action === "mark_complete" ? "沒有標記成已取餐，請再試一次。" : "棄單沒有標記，請再試一次。");
    if (problem) {
      if (action === "mark_complete") onPatchOrder(order.id, order.createdAt, { status: previous });
      setError(problem);
      return;
    }
    void onReload();
  }

  async function saveEdit(order: StoredOrder, itemSummary: string, total: number) {
    setError("");
    setBusyId(order.id);
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_order", orderId: order.id, createdAt: order.createdAt, itemSummary, total }),
    });
    setBusyId(null);
    const problem = await actionError(response, "訂單沒有改成功，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    onPatchOrder(order.id, order.createdAt, { status: "已完成", itemSummary, total });
    setEditing(null);
    void onReload();
  }

  async function remove(order: StoredOrder) {
    setError("");
    setBusyId(order.id);
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_order", orderId: order.id, createdAt: order.createdAt }),
    });
    setBusyId(null);
    const problem = await actionError(response, "這筆棄單紀錄沒有刪掉，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    await onReload();
  }

  const groups = groupByDate(orders, (order) => orderDayKey(order));

  return (
    <div>
      {hint ? <p className="text-sm leading-6 text-muted">{hint}</p> : null}
      {showActions ? <p className="mt-1 text-sm leading-6 text-muted">依取餐日期排列，最新的日期在最上面。清單內可上下捲動。</p> : null}
      {orders.length === 0 ? <p className="mt-3 text-sm text-muted">{empty}</p> : null}
      {orders.length > 0 ? (
        <ScrollPane>
          {groups.map((group) => (
            <section key={group.key}>
              <h3 className="sticky top-0 z-10 bg-white py-2 text-sm font-black text-ink">{dayLabel(group.key)} · {group.items.length} 筆</h3>
              <ul className="space-y-3 md:hidden">
                {group.items.map((order) => (
                  <li key={`${order.id}-${order.createdAt}`} className="rounded-2xl border border-stroke px-3 py-3">
                    <OrderFacts order={order} mark={marks.get(orderKey(order))} />
                    <OrderActions order={order} busyId={busyId} showActions={showActions} allowNoshow={allowNoshow} allowEdit={allowEdit} onUpdate={update} onEdit={setEditing} />
                    {allowDelete ? <DeleteOrderButton order={order} busyId={busyId} onDelete={remove} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </ScrollPane>
      ) : null}
      {orders.length > 0 ? (
        <div className="mt-3 hidden max-h-[70vh] overflow-auto overscroll-contain md:block">
          <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                {(showActions || allowDelete || allowEdit
                  ? ["訂單編號", "下單時間", "訂購人", "聯絡電話", "取餐時間", "餐點明細", "總金額", "備註", "狀態", "操作"]
                  : ["訂單編號", "下單時間", "訂購人", "聯絡電話", "取餐時間", "餐點明細", "總金額", "備註", "狀態"]
                ).map((label) => (
                  <th key={label} className="sticky top-0 z-20 border-b border-stroke bg-white px-2 py-2 font-bold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.flatMap((group) => [
                <tr key={`day-${group.key}`}>
                  <td colSpan={showActions || allowDelete || allowEdit ? 10 : 9} className="sticky top-8 z-10 bg-[#FFF4EC] px-2 py-2 text-sm font-black text-ink">
                    {dayLabel(group.key)} · {group.items.length} 筆
                  </td>
                </tr>,
                ...group.items.map((order) => (
                <tr key={`${order.id}-${order.createdAt}`} className="align-top">
                  <td className="border-b border-stroke px-2 py-3 font-bold text-ink">{order.id}</td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">{formatTaipei(order.createdAt)}</td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">
                    {order.name || "未填稱呼"}
                    <RegularBadge mark={marks.get(orderKey(order))} />
                  </td>
                  <td className="border-b border-stroke px-2 py-3">
                    <PhoneLink phone={order.phone} />
                  </td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">
                    {order.pickupDate} {order.pickupLabel}
                  </td>
                  <td className="border-b border-stroke px-2 py-3 whitespace-pre-line text-ink">{order.itemSummary || "—"}</td>
                  <td className="border-b border-stroke px-2 py-3 font-bold tabular-nums text-caramel">NT$ {order.total.toLocaleString("zh-TW")}</td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">{order.note || "無"}</td>
                  <td className="border-b border-stroke px-2 py-3">
                    <StatusBadge status={order.status} />
                  </td>
                  {showActions || allowDelete || allowEdit ? (
                    <td className="border-b border-stroke px-2 py-3">
                      <OrderActions order={order} busyId={busyId} showActions={showActions} allowNoshow={allowNoshow} allowEdit={allowEdit} onUpdate={update} onEdit={setEditing} />
                      {allowDelete ? <DeleteOrderButton order={order} busyId={busyId} onDelete={remove} /> : null}
                    </td>
                  ) : null}
                </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      {editing ? <OrderEditor order={editing} busy={busyId === editing.id} onCancel={() => setEditing(null)} onSave={saveEdit} /> : null}
    </div>
  );
}

function OrderEditor({
  order,
  busy,
  onCancel,
  onSave,
}: {
  order: StoredOrder;
  busy: boolean;
  onCancel: () => void;
  onSave: (order: StoredOrder, itemSummary: string, total: number) => Promise<void>;
}) {
  const [summary, setSummary] = useState(order.itemSummary);
  const [total, setTotal] = useState(String(order.total));
  const amount = Number(total);
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/45 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div role="dialog" aria-modal="true" aria-labelledby="order-edit-title" className="w-full max-w-lg rounded-3xl bg-white px-5 py-5">
        <h2 id="order-edit-title" className="text-lg font-bold text-ink">已取餐並修改訂單</h2>
        <p className="mt-1 text-sm text-muted">{order.id} · {order.name || "未填稱呼"}</p>
        <label className="mt-4 block text-sm font-bold text-ink">
          餐點明細
          <textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value.slice(0, 500))}
            rows={5}
            className="mt-2 w-full rounded-xl border border-stroke px-3 py-2 text-sm font-medium text-ink outline-none focus:border-caramel"
          />
        </label>
        <label className="mt-3 block text-sm font-bold text-ink">
          總金額
          <input
            inputMode="numeric"
            value={total}
            onChange={(event) => setTotal(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="mt-2 h-12 w-full rounded-xl border border-stroke px-3 text-base font-bold text-ink outline-none focus:border-caramel"
          />
        </label>
        <button
          type="button"
          disabled={busy || summary.trim().length === 0 || !Number.isFinite(amount)}
          onClick={() => void onSave(order, summary.trim(), amount)}
          className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40"
        >
          {busy ? "儲存中…" : "儲存並標成已取餐"}
        </button>
        <button type="button" onClick={onCancel} className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-muted">
          取消
        </button>
      </div>
    </div>
  );
}

function ScrollPane({ children }: { children: ReactNode }) {
  return <div className="mt-3 max-h-[70vh] space-y-4 overflow-y-auto overscroll-contain pr-1">{children}</div>;
}

function groupByDate<T>(items: readonly T[], keyOf: (item: T) => string): { key: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  }
  return [...map.entries()]
    .sort((left, right) => right[0].localeCompare(left[0]))
    .map(([key, grouped]) => ({ key, items: grouped }));
}

const WEEKDAY_NAME: Record<string, string> = { Sun: "日", Mon: "一", Tue: "二", Wed: "三", Thu: "四", Fri: "五", Sat: "六" };

function dayLabel(key: string): string {
  if (!/^\d{4}\/\d{2}\/\d{2}$/.test(key) || key === "0000/00/00") return "日期不明";
  const [year, month, day] = key.split("/").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 4, 0, 0));
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", weekday: "short" }).format(date);
  const name = WEEKDAY_NAME[weekday];
  return name ? `${key} 週${name}` : key;
}

function DeleteOrderButton({
  order,
  busyId,
  onDelete,
}: {
  order: StoredOrder;
  busyId: string | null;
  onDelete: (order: StoredOrder) => Promise<void>;
}) {
  const busy = busyId === order.id;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void onDelete(order)}
      className="mt-3 h-11 rounded-xl border border-[#E7B4A8] px-3 text-xs font-bold text-[#9F2D12] disabled:opacity-60 md:mt-0"
    >
      {busy ? "刪除中…" : "刪除這筆紀錄"}
    </button>
  );
}

function OrderFacts({ order, mark }: { order: StoredOrder; mark?: RegularMark }) {
  return (
    <div className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold text-ink">{order.id}</p>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-2 text-sm text-ink">
        <span className="text-muted">下單 </span>
        {formatTaipei(order.createdAt)}
      </p>
      <p className="mt-1 text-sm font-bold text-ink">
        {order.name || "未填稱呼"}
        <RegularBadge mark={mark} />
      </p>
      <p className="mt-1 text-sm">
        <PhoneLink phone={order.phone} />
      </p>
      <p className="mt-1 text-sm text-ink">
        <span className="text-muted">取餐 </span>
        {order.pickupDate} {order.pickupLabel}
      </p>
      <p className="mt-2 whitespace-pre-line text-sm leading-5 text-ink">{order.itemSummary || "—"}</p>
      <p className="mt-2 text-sm font-bold tabular-nums text-caramel">NT$ {order.total.toLocaleString("zh-TW")}</p>
      <p className="mt-1 text-sm text-ink">
        <span className="text-muted">備註 </span>
        {order.note || "無"}
      </p>
    </div>
  );
}

function OrderActions({
  order,
  busyId,
  showActions,
  allowNoshow,
  allowEdit,
  onUpdate,
  onEdit,
}: {
  order: StoredOrder;
  busyId: string | null;
  showActions: boolean;
  allowNoshow: boolean;
  allowEdit: boolean;
  onUpdate: (order: StoredOrder, action: "mark_complete" | "mark_noshow") => Promise<void>;
  onEdit: (order: StoredOrder) => void;
}) {
  const busy = busyId === order.id;
  if (order.status === "已棄單") return <p className="mt-3 text-xs font-bold text-[#9F2D12] md:mt-0">已計入棄單</p>;
  const picked = order.status === "已完成" || order.status === "已取餐";
  if (!showActions && !(allowEdit && picked)) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2 md:mt-0">
      {picked ? <p className="text-xs font-bold text-[#3F7D4E]">已取餐</p> : null}
      {showActions && !picked ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onUpdate(order, "mark_complete")}
          className="h-11 rounded-xl bg-[#3F7D4E] px-3 text-xs font-bold text-white disabled:opacity-60"
        >
          {busy ? "更新中…" : "標記已取餐"}
        </button>
      ) : null}
      {allowEdit && (showActions || picked) ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onEdit(order)}
          className="h-11 rounded-xl border border-stroke px-3 text-xs font-bold text-ink disabled:opacity-60"
        >
          {picked ? "修改訂單" : "已取餐並改單"}
        </button>
      ) : null}
      {showActions && allowNoshow && !picked ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onUpdate(order, "mark_noshow")}
          className="h-11 rounded-xl border border-[#E7B4A8] px-3 text-xs font-bold text-[#9F2D12] disabled:opacity-60"
        >
          標記棄單
        </button>
      ) : null}
    </div>
  );
}

function PhoneLink({ phone }: { phone: string }) {
  if (!phone) return <span className="text-muted">未填電話</span>;
  return (
    <a href={`tel:${phone}`} className="font-bold text-caramel underline">
      {phone}
    </a>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "已棄單" ? "bg-[#FDE8E4] text-[#9F2D12]" : status === "已完成" || status === "已取餐" ? "bg-[#E5F2E8] text-[#3F7D4E]" : "bg-sand text-caramel";
  const label = status === "已完成" ? "已取餐" : status;
  return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-bold ${tone}`}>{label}</span>;
}

function RegularBadge({ mark }: { mark?: RegularMark }) {
  if (!mark?.regular) return null;
  const detail = mark.month >= 15 ? `本月 ${mark.month} 次` : `本週 ${mark.week} 次`;
  return <span className="ml-2 inline-flex rounded-full bg-[#FFF4EC] px-2 py-0.5 align-middle text-[11px] font-black text-caramel">常客 · {detail}</span>;
}

function Blacklist({
  orders,
  strikes,
  onReload,
}: {
  orders: readonly StoredOrder[];
  strikes: readonly StrikeRecord[];
  onReload: () => Promise<void>;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const people = groupBans(orders, strikes);

  async function unban(person: CustomerBan) {
    setError("");
    setBusyKey(person.key);
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unban_user", userIds: person.userIds, phones: person.phones }),
    });
    setBusyKey(null);
    const problem = await actionError(response, "沒有解除，請再試一次。");
    if (problem) {
      setError(problem);
      return;
    }
    await onReload();
  }

  return (
    <div>
      <p className="text-sm leading-6 text-muted">同一組 LINE 的不同電話，或同一支電話的不同 LINE，都綁成同一位客人。按一次解除，相關的電話和 LINE 一起歸零。</p>
      {people.length === 0 ? <p className="mt-3 text-sm text-muted">目前沒有棄單紀錄。</p> : null}
      {people.length > 0 ? (
        <ScrollPane>
          {groupByDate(people, (person) => person.dateKey).map((group) => (
            <section key={group.key}>
              <h3 className="sticky top-0 z-10 bg-white py-2 text-sm font-black text-ink">{dayLabel(group.key)} · {group.items.length} 人</h3>
              <ul className="space-y-3">
                {group.items.map((person) => (
                  <li key={person.key} className="flex items-center justify-between gap-3 rounded-2xl border border-stroke px-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{person.label}</p>
                      <p className="mt-1 text-xs font-semibold text-[#9F2D12]">
                        棄單 {person.count} 次{person.count >= 2 ? " · 已鎖定" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === person.key}
                      onClick={() => void unban(person)}
                      className="h-11 shrink-0 rounded-xl border border-stroke px-3 text-xs font-bold text-ink disabled:opacity-60"
                    >
                      {busyKey === person.key ? "解除中…" : "解除"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </ScrollPane>
      ) : null}
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </div>
  );
}

function LoginCard({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    setBusy(false);
    if (response.ok) {
      onSuccess();
      return;
    }
    const payload = (await response.json()) as { error?: string };
    setError(payload.error === "ADMIN_NOT_CONFIGURED" ? "尚未設定 ADMIN_USERNAME 與 ADMIN_PASSWORD。" : "帳號或密碼不正確。");
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mx-auto max-w-sm rounded-3xl border border-[#E7C3B0] bg-white p-5">
      <h1 className="text-xl font-bold text-ink">合夥人登入</h1>
      <label className="mt-4 block text-sm font-bold text-ink">
        帳號
        <input
          name="username"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-stroke px-3 text-base font-medium outline-none focus:border-caramel"
        />
      </label>
      <label className="mt-3 block text-sm font-bold text-ink">
        密碼
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="mt-2 h-12 w-full rounded-xl border border-stroke px-3 text-base font-medium outline-none focus:border-caramel"
        />
      </label>
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      <button type="submit" disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40">
        登入
      </button>
    </form>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-paper px-4 py-6 text-ink">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex h-12 items-center rounded-full bg-caramel px-5 text-sm font-black tracking-wide text-white"
          >
            回到點餐
          </a>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-on-white.jpg" alt="CRUNCHiLL" className="h-16 w-auto object-contain" />
        </div>
        {children}
      </div>
    </main>
  );
}

function MetricCard({ title, amount, count }: { title: string; amount: number; count: number }) {
  return (
    <article className="rounded-3xl border border-stroke bg-white p-4">
      <h2 className="text-sm font-bold text-muted">{title}</h2>
      <p className="mt-2 text-2xl font-bold tabular-nums text-ink">NT$ {amount.toLocaleString("zh-TW")}</p>
      <p className="mt-1 text-sm text-muted">{count} 單</p>
    </article>
  );
}

function MomCell({
  label,
  current,
  previous,
  pct,
  money = false,
}: {
  label: string;
  current: number;
  previous: number;
  pct: number | null;
  money?: boolean;
}) {
  const format = (value: number) => (money ? `NT$ ${value.toLocaleString("zh-TW")}` : String(value));
  return (
    <div className="rounded-2xl bg-sand px-2 py-3">
      <dt className="text-xs font-bold text-muted">{label}</dt>
      <dd className="mt-1 text-sm font-bold tabular-nums text-ink">{format(current)}</dd>
      <dd className="text-xs tabular-nums text-muted">上月 {format(previous)}</dd>
      <dd className={`mt-1 text-xs font-bold ${pct !== null && pct < 0 ? "text-[#9F2D12]" : "text-caramel"}`}>{formatPct(pct)}</dd>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-stroke bg-white p-4">
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function BarList({ rows }: { rows: { label: string; value: number }[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">本月還沒有可計入的品項。</p>;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-ink">{row.label}</span>
            <span className="tabular-nums text-muted">{row.value}</span>
          </div>
          <div className="h-2.5 rounded-full bg-sand">
            <div className="h-2.5 rounded-full bg-caramel" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function HourBars({ hours }: { hours: number[] }) {
  const max = Math.max(...hours, 1);
  const total = hours.reduce((sum, value) => sum + value, 0);
  if (total === 0) return <p className="text-sm text-muted">本月還沒有可分布的訂單。</p>;
  return (
    <div className="flex h-40 items-end gap-1">
      {hours.map((value, hour) => (
        <div key={hour} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
          <div
            className="w-full rounded-t bg-caramel"
            style={{ height: value === 0 ? "0px" : `${Math.max((value / max) * 100, 8)}%` }}
            title={`${hour}:00 ${value} 單`}
          />
          <span className="mt-1 text-[10px] tabular-nums text-muted">{hour}</span>
        </div>
      ))}
    </div>
  );
}

function formatPct(value: number | null): string {
  if (value === null) return "上月無資料";
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)}%`;
}

function formatTaipei(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "尚無紀錄";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function errorText(code: string | undefined): string {
  if (code === "GAS_NOT_CONFIGURED") return "尚未設定 GAS_WEBAPP_URL，後台還無法讀寫試算表。";
  if (code === "UNAUTHORIZED") return "請重新登入。";
  return "試算表沒有回應，請確認 Apps Script 已部署。";
}

async function actionError(response: Response, fallback: string): Promise<string> {
  if (response.ok) return "";
  let code = "";
  try {
    const payload = (await response.json()) as { error?: string };
    code = payload.error ?? "";
  } catch {
    code = "";
  }
  if (code === "PARTNER_REQUIRED") return "請先輸入四位數密碼，確認是哪一位合夥人。";
  if (code === "ORDER_CLOSED") return "這張訂單已經取餐，不能再改成棄單。";
  if (code === "SAVE_FAILED") return "營業時間沒有存進試算表，請確認 Apps Script 已部署成新版本。";
  if (response.status === 401) return "請重新登入後再操作。";
  return fallback;
}

function usePullToRefresh(enabled: boolean, onRefresh: () => Promise<void>): number {
  const [pull, setPull] = useState(0);
  const onRefreshRef = useRef(onRefresh);
  useEffect(() => {
    onRefreshRef.current = onRefresh;
  });

  useEffect(() => {
    if (!enabled) return;
    let startY = 0;
    let tracking = false;
    let distance = 0;

    const onStart = (event: TouchEvent) => {
      if (window.scrollY > 8) return;
      const target = event.target;
      if (target instanceof Element && target.closest("input, textarea, select")) return;
      startY = event.touches[0]?.clientY ?? 0;
      tracking = true;
      distance = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      if (window.scrollY > 8) {
        tracking = false;
        distance = 0;
        setPull(0);
        return;
      }
      const next = (event.touches[0]?.clientY ?? 0) - startY;
      if (next <= 0) {
        distance = 0;
        setPull(0);
        return;
      }
      distance = Math.min(next, 120);
      setPull(distance);
      if (distance > 12 && event.cancelable) event.preventDefault();
    };
    const onEnd = () => {
      if (!tracking) return;
      tracking = false;
      const shouldRefresh = distance >= 72;
      distance = 0;
      setPull(0);
      if (shouldRefresh) void onRefreshRef.current();
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [enabled]);

  return pull;
}

function Fold({
  title,
  meta,
  nudge = 0,
  children,
}: {
  title: string;
  meta?: string;
  nudge?: number;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(nudge > 0);
  const lastNudge = useRef(nudge);
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (nudge > lastNudge.current) setOpen(true);
    lastNudge.current = nudge;
  }, [nudge]);

  return (
    <section ref={sectionRef} className="rounded-3xl border border-[#E7C3B0] bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
      >
        <span className="text-base font-bold text-ink">{title}</span>
        <span className="flex items-center gap-2">
          {meta ? <span className="rounded-full bg-[#FFF4EC] px-2 py-1 text-xs font-bold text-caramel">{meta}</span> : null}
          <span className="text-sm font-bold text-muted">{open ? "收合" : "展開"}</span>
        </span>
      </button>
      {open ? (
        <>
          <div className="border-t border-stroke px-4 py-4">{children}</div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              sectionRef.current?.scrollIntoView({ block: "start" });
            }}
            className="flex h-12 w-full items-center justify-center border-t border-stroke text-sm font-bold text-ink"
          >
            收合{title}
          </button>
        </>
      ) : null}
    </section>
  );
}

function AuditList({ audits }: { audits: AuditEntry[] }) {
  if (audits.length === 0) return <p className="text-sm text-muted">還沒有操作紀錄。更新試算表程式並用四位數密碼登入後，每次改動都會記在這裡。</p>;
  return (
    <ul className="space-y-3">
      {audits.map((entry) => (
        <li key={`${entry.at}-${entry.actor}-${entry.action}-${entry.summary}`} className="rounded-2xl border border-stroke px-3 py-3">
          <p className="text-sm font-bold text-ink">
            {entry.actor || "未署名"} · {entry.action}
          </p>
          <p className="mt-1 text-sm text-ink">{entry.summary || "—"}</p>
          <p className="mt-1 text-xs text-muted">{formatTaipei(entry.at)}</p>
        </li>
      ))}
    </ul>
  );
}

function PinCard({
  partners,
  onDone,
  onStaff,
  onLogout,
}: {
  partners: PartnerPublic[];
  onDone: (actor: PartnerPublic) => void;
  onStaff: () => void;
  onLogout: () => void;
}) {
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? "1");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || pin.length !== 4) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unlock", id: partnerId, pin }),
    });
    if (response.ok) {
      const payload = (await response.json()) as { actor?: PartnerPublic };
      const actor = payload.actor ?? partners.find((partner) => partner.id === partnerId);
      if (actor) {
        onDone(actor);
        return;
      }
    }
    submitting.current = false;
    setBusy(false);
    setError("四位數密碼不正確。");
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mx-auto max-w-sm rounded-3xl border border-[#E7C3B0] bg-white p-5">
      <h1 className="text-xl font-bold text-ink">確認是哪一位合夥人</h1>
      <p className="mt-2 text-sm leading-6 text-muted">輸入自己的四位數密碼後才能改後台。之後的每筆操作都會記在這個名字下面。</p>
      <div className="mt-4 grid grid-cols-1 gap-2">
        {partners.map((partner) => (
          <button
            key={partner.id}
            type="button"
            aria-pressed={partnerId === partner.id}
            onClick={() => setPartnerId(partner.id)}
            className={`h-11 rounded-xl border px-3 text-sm font-bold ${partnerId === partner.id ? "border-caramel bg-[#FFF4EC] text-caramel" : "border-stroke bg-white text-ink"}`}
          >
            {partner.name}
          </button>
        ))}
      </div>
      <label className="mt-4 block text-sm font-bold text-ink">
        四位數密碼
        <input
          inputMode="numeric"
          type="password"
          autoComplete="off"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className="mt-2 h-12 w-full rounded-xl border border-stroke px-3 text-center text-lg font-bold tracking-[0.4em] outline-none focus:border-caramel"
        />
      </label>
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || pin.length !== 4}
        onMouseDown={(event) => event.preventDefault()}
        className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40"
      >
        {busy ? "確認中…" : "進入後台"}
      </button>
      <button type="button" onClick={onLogout} className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-muted">
        登出
      </button>
      <button type="button" onClick={onStaff} className="mt-2 h-11 w-full rounded-xl border border-stroke text-sm font-bold text-ink">
        值班人員登入
      </button>
    </form>
  );
}

function StaffCard({
  onDone,
  onBack,
  onLogout,
}: {
  onDone: (actor: PartnerPublic) => void;
  onBack: () => void;
  onLogout: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current || pin.length !== 4) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "unlock_staff", pin }),
    });
    if (response.ok) {
      const payload = (await response.json()) as { actor?: PartnerPublic };
      if (payload.actor) {
        onDone(payload.actor);
        return;
      }
    }
    submitting.current = false;
    setBusy(false);
    setError("四位數密碼不正確。");
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mx-auto max-w-sm rounded-3xl border border-[#E7C3B0] bg-white p-5">
      <h1 className="text-xl font-bold text-ink">值班人員登入</h1>
      <p className="mt-2 text-sm leading-6 text-muted">STAFF 只能切換供應、營業狀態，以及標記已取餐。不能改密碼，也不能看報表或黑名單。</p>
      <label className="mt-4 block text-sm font-bold text-ink">
        四位數密碼
        <input
          inputMode="numeric"
          type="password"
          autoComplete="off"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className="mt-2 h-12 w-full rounded-xl border border-stroke px-3 text-center text-lg font-bold tracking-[0.4em] outline-none focus:border-caramel"
        />
      </label>
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || pin.length !== 4}
        onMouseDown={(event) => event.preventDefault()}
        className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40"
      >
        {busy ? "確認中…" : "進入值班後台"}
      </button>
      <button type="button" onClick={onBack} className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-muted">
        返回
      </button>
      <button type="button" onClick={onLogout} className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-muted">
        登出
      </button>
    </form>
  );
}

function OwnPinForm({ name }: { name: string }) {
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!/^\d{4}$/.test(pin)) {
      setError("密碼要是四位數字。");
      return;
    }
    if (pin !== again) {
      setError("兩次密碼不一樣。");
      return;
    }
    setBusy(true);
    const response = await fetch("/api/admin/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "change_pin", pin }),
    });
    setBusy(false);
    if (response.ok) {
      setPin("");
      setAgain("");
      setMessage("已更新。下次用新的四位數密碼進入。");
      return;
    }
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (payload.error === "PIN_TAKEN") setError("這組密碼和另一位合夥人相同，請換一組。");
    else if (payload.error === "SCRIPT_OUTDATED") setError("試算表程式還沒更新，請先貼上新的 gas/Code.gs 並部署新版本。");
    else setError("沒有儲存，請再試一次。");
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <p className="text-sm leading-6 text-muted">只改 {name} 自己的四位數密碼。其他合夥人的名字和密碼不會出現在這裡。</p>
      <label className="mt-3 block text-sm font-bold text-ink">
        新的四位數密碼
        <input
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className="mt-2 h-11 w-full rounded-xl border border-stroke px-3 text-base font-bold tracking-[0.3em] outline-none focus:border-caramel"
        />
      </label>
      <label className="mt-3 block text-sm font-bold text-ink">
        再輸入一次
        <input
          inputMode="numeric"
          autoComplete="off"
          value={again}
          onChange={(event) => setAgain(event.target.value.replace(/\D/g, "").slice(0, 4))}
          className="mt-2 h-11 w-full rounded-xl border border-stroke px-3 text-base font-bold tracking-[0.3em] outline-none focus:border-caramel"
        />
      </label>
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      {message ? <p className="mt-3 text-sm font-bold text-caramel">{message}</p> : null}
      <button type="submit" disabled={busy || pin.length !== 4} className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40">
        {busy ? "儲存中…" : "更新我的密碼"}
      </button>
    </form>
  );
}

function PartnerEditor({
  mode,
  partners,
  onDone,
  onLogout,
}: {
  mode: "create" | "update";
  partners: PartnerPublic[];
  onDone: () => void;
  onLogout?: () => void;
}) {
  const [drafts, setDrafts] = useState(() =>
    ["1", "2", "3"].map((id) => ({
      id,
      name: partners.find((partner) => partner.id === id)?.name ?? "",
      pin: "",
      again: "",
    })),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function updateDraft(id: string, patch: Partial<(typeof drafts)[number]>) {
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    for (const draft of drafts) {
      if (!draft.name.trim()) {
        setError("請填三位合夥人的姓名。");
        return;
      }
      if (draft.pin !== draft.again) {
        setError(`${draft.name.trim() || "合夥人"} 的兩次密碼不一樣。`);
        return;
      }
      if (mode === "create" && draft.pin.length !== 4) {
        setError("請為三位合夥人都設定四位數密碼。");
        return;
      }
      if (draft.pin && draft.pin.length !== 4) {
        setError("密碼要是四位數字。");
        return;
      }
    }
    const pins = drafts.map((draft) => draft.pin).filter((pin) => pin.length === 4);
    if (new Set(pins).size !== pins.length) {
      setError("三位的四位數密碼不能相同。");
      return;
    }
    setBusy(true);
    const response = await fetch("/api/admin/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save",
        partners: drafts.map((draft) => ({ id: draft.id, name: draft.name.trim(), pin: draft.pin })),
      }),
    });
    setBusy(false);
    if (response.ok) {
      onDone();
      return;
    }
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    if (payload.error === "PIN_TAKEN") setError("三位的四位數密碼不能相同。");
    else if (payload.error === "PIN_REQUIRED") setError("請為三位合夥人都設定四位數密碼。");
    else if (payload.error === "SCRIPT_OUTDATED") setError("試算表程式還沒更新，請先貼上新的 gas/Code.gs 並部署新版本。");
    else if (payload.error === "PARTNER_REQUIRED") setError("請先用自己的四位數密碼進入後台，再改密碼。");
    else setError("沒有儲存，請再試一次。");
  }

  return (
    <form onSubmit={(event) => void submit(event)} className={mode === "create" ? "mx-auto max-w-sm rounded-3xl border border-[#E7C3B0] bg-white p-5" : ""}>
      {mode === "create" ? (
        <>
          <h1 className="text-xl font-bold text-ink">設定三位合夥人</h1>
          <p className="mt-2 text-sm leading-6 text-muted">各自取一個名字和四位數密碼。之後每次進後台都要輸入自己的密碼，改動會記在這個人名下。</p>
        </>
      ) : (
        <p className="text-sm leading-6 text-muted">留白的密碼會維持原樣。改完後要重新輸入自己的四位數密碼。</p>
      )}
      <div className="mt-4 space-y-4">
        {drafts.map((draft, index) => (
          <fieldset key={draft.id} className="rounded-2xl border border-stroke px-3 py-3">
            <legend className="px-1 text-xs font-bold text-muted">合夥人 {index + 1}</legend>
            <label className="block text-sm font-bold text-ink">
              姓名
              <input
                value={draft.name}
                onChange={(event) => updateDraft(draft.id, { name: event.target.value.slice(0, 20) })}
                className="mt-2 h-11 w-full rounded-xl border border-stroke px-3 text-base font-medium outline-none focus:border-caramel"
              />
            </label>
            <label className="mt-3 block text-sm font-bold text-ink">
              四位數密碼
              <input
                inputMode="numeric"
                autoComplete="off"
                value={draft.pin}
                placeholder={mode === "update" ? "不改就留白" : ""}
                onChange={(event) => updateDraft(draft.id, { pin: event.target.value.replace(/\D/g, "").slice(0, 4) })}
                className="mt-2 h-11 w-full rounded-xl border border-stroke px-3 text-base font-bold tracking-[0.3em] outline-none focus:border-caramel"
              />
            </label>
            <label className="mt-3 block text-sm font-bold text-ink">
              再輸入一次
              <input
                inputMode="numeric"
                autoComplete="off"
                value={draft.again}
                onChange={(event) => updateDraft(draft.id, { again: event.target.value.replace(/\D/g, "").slice(0, 4) })}
                className="mt-2 h-11 w-full rounded-xl border border-stroke px-3 text-base font-bold tracking-[0.3em] outline-none focus:border-caramel"
              />
            </label>
          </fieldset>
        ))}
      </div>
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
      <button type="submit" disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-caramel text-sm font-black tracking-wide text-white disabled:opacity-40">
        {busy ? "儲存中…" : mode === "create" ? "儲存並繼續" : "更新合夥人密碼"}
      </button>
      {onLogout ? (
        <button type="button" onClick={onLogout} className="mt-2 h-11 w-full rounded-xl text-sm font-bold text-muted">
          登出
        </button>
      ) : null}
    </form>
  );
}
