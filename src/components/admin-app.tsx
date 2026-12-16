"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { INVENTORY_GROUPS } from "@/data/menu";
import {
  closeTimeChoices,
  hoursFromResponse,
  serializeHours,
  WEEKDAY_LABEL,
  WEEKDAY_ORDER,
  type HoursPayload,
  type Weekday,
} from "@/lib/business-hours";
import type { ShopReport, StoredOrder, StrikeRecord } from "@/lib/reports";
import type { StoreStatus } from "@/lib/shop-records";

const CLOSE_REASONS = ["今日已打烊休息", "換油整理中", "今日鮮雞已售完，提早打烊"] as const;

type DashboardData = {
  store: StoreStatus;
  orders: StoredOrder[];
  strikes: StrikeRecord[];
  report: ShopReport;
};

export function AdminApp() {
  const [phase, setPhase] = useState<"loading" | "login" | "ready">("loading");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loadError, setLoadError] = useState("");

  async function load() {
    const response = await fetch("/api/admin/data", { cache: "no-store" });
    if (response.status === 401) {
      setPhase("login");
      setData(null);
      return;
    }
    const payload = (await response.json()) as { ok?: boolean; error?: string } & Partial<DashboardData>;
    if (!response.ok || !payload.ok || !payload.store || !payload.report) {
      setLoadError(errorText(payload.error));
      setPhase("ready");
      return;
    }
    setData({
      store: payload.store,
      orders: payload.orders ?? [],
      strikes: payload.strikes ?? [],
      report: payload.report,
    });
    setLoadError("");
    setPhase("ready");
  }

  useEffect(() => {
    void load().catch(() => {
      setLoadError("後台資料沒有載入，請再試一次。");
      setPhase("ready");
    });
  }, []);

  if (phase === "loading") {
    return <Shell><p className="text-sm text-muted">正在確認登入狀態…</p></Shell>;
  }
  if (phase === "login") {
    return (
      <Shell>
        <LoginCard
          onSuccess={() => {
            setPhase("loading");
            void load();
          }}
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-ink">營運後台</h1>
        <button
          type="button"
          onClick={() => {
            void fetch("/api/admin/logout", { method: "POST" }).then(() => {
              setData(null);
              setPhase("login");
            });
          }}
          className="h-11 rounded-xl border border-stroke bg-white px-4 text-sm font-bold text-ink"
        >
          登出
        </button>
      </div>
      {loadError ? <p className="mb-4 rounded-2xl bg-[#FFF4EC] px-4 py-3 text-sm font-medium text-[#9F2D12]">{loadError}</p> : null}
      <HoursPanel />
      {data ? <Dashboard data={data} onReload={load} /> : null}
    </Shell>
  );
}

function HoursPanel() {
  const [hours, setHours] = useState<HoursPayload | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const choices = useMemo(() => closeTimeChoices(), []);

  useEffect(() => {
    let active = true;
    void fetch("/api/hours", { cache: "no-store" })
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
  }, []);

  function updateDay(key: Weekday, patch: Partial<HoursPayload[Weekday]>) {
    setHours((current) => (current ? { ...current, [key]: { ...current[key], ...patch } } : current));
    setMessage("");
  }

  async function save() {
    if (!hours) return;
    setSaving(true);
    setError("");
    setMessage("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_business_hours", hours }),
    });
    setSaving(false);
    if (!response.ok) {
      setError(response.status === 401 ? "請重新登入後再儲存。" : "營業時間沒有存進去，請再試一次。");
      return;
    }
    setMessage("已更新，客人重新打開訂單就會看到新的取餐時段。");
  }

  return (
    <section className="mb-4 rounded-3xl border border-[#E7C3B0] bg-white p-4">
      <h2 className="text-base font-bold text-ink">每天最晚取餐</h2>
      <p className="mt-1 text-sm leading-6 text-muted">最早可取餐 14:15。公休當天沒有時段。預設週一公休，其餘開到 21:45。</p>
      {hours ? (
        <div className="mt-3 space-y-2">
          {WEEKDAY_ORDER.map((key) => {
            const day = hours[key];
            return (
              <div key={key} className="flex items-center gap-2">
                <span className="w-10 shrink-0 text-sm font-bold text-ink">{WEEKDAY_LABEL[key]}</span>
                <button
                  type="button"
                  onClick={() => updateDay(key, { closed: !day.closed })}
                  className={`h-10 shrink-0 rounded-xl px-3 text-sm font-bold ${day.closed ? "bg-ink text-white" : "border border-stroke bg-white text-ink"}`}
                >
                  {day.closed ? "公休" : "營業"}
                </button>
                <select
                  aria-label={`${WEEKDAY_LABEL[key]}最晚取餐`}
                  value={day.close}
                  disabled={day.closed}
                  onChange={(event) => updateDay(key, { close: event.target.value })}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-stroke bg-white px-3 text-sm font-bold text-ink disabled:bg-[#FFF4EC] disabled:text-muted"
                >
                  {choices.map((choice) => (
                    <option key={choice.value} value={choice.value}>
                      最晚 {choice.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="mt-2 flex h-12 w-full items-center justify-center rounded-2xl bg-caramel text-base font-black tracking-wide text-white disabled:bg-[#F0C2A4]"
          >
            {saving ? "儲存中…" : "儲存營業時間"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted">正在讀取營業時間…</p>
      )}
      {message ? <p className="mt-3 text-sm font-bold text-caramel">{message}</p> : null}
      {error ? <p className="mt-3 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </section>
  );
}

function Dashboard({ data, onReload }: { data: DashboardData; onReload: () => Promise<void> }) {
  return (
    <div className="space-y-4 pb-16">
      <StoreConsole store={data.store} onReload={onReload} />
      <OrderList orders={data.orders} onReload={onReload} />
      <InventoryPanel soldOutItems={data.store.soldOutItems} onReload={onReload} />
      <ReportPanel report={data.report} />
      <Blacklist orders={data.orders} strikes={data.strikes} onReload={onReload} />
    </div>
  );
}

function StoreConsole({ store, onReload }: { store: StoreStatus; onReload: () => Promise<void> }) {
  const [reason, setReason] = useState(store.closeReason);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nextReason = custom.trim() || reason;

  async function toggle(isOpen: boolean) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_store_status", isOpen, closeReason: isOpen ? "" : nextReason }),
    });
    setBusy(false);
    if (!response.ok) {
      setError("狀態沒有切換，請再試一次。");
      return;
    }
    await onReload();
  }

  return (
    <section className="rounded-3xl border border-[#E7C3B0] bg-white p-4">
      <h2 className="text-base font-bold text-ink">門市營業狀態控制台</h2>
      <p className="mt-3 text-lg font-bold text-ink">
        {store.isOpen ? "🟢 營業中｜開放線上預訂" : "🔴 休息中／已打烊｜已暫停線上預訂"}
      </p>
      {!store.isOpen && store.closeReason ? (
        <p className="mt-2 inline-flex rounded-full bg-[#FFF4EC] px-3 py-1 text-sm font-bold text-caramel">{store.closeReason}</p>
      ) : null}
      <p className="mt-2 text-sm text-muted">最後切換：{formatTaipei(store.updatedAt)}</p>
      {store.isOpen ? (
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
    </section>
  );
}

function InventoryPanel({ soldOutItems, onReload }: { soldOutItems: string[]; onReload: () => Promise<void> }) {
  const [draft, setDraft] = useState<string[]>(soldOutItems);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const savedKey = soldOutItems.join("\n");
  useEffect(() => {
    setDraft(soldOutItems);
  }, [savedKey, soldOutItems]);
  const dirty = useMemo(() => draft.join("\n") !== savedKey, [draft, savedKey]);

  async function save(names: string[]) {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_sold_out", soldOutItems: names }),
    });
    setBusy(false);
    if (!response.ok) {
      setError("庫存狀態沒有儲存，請再試一次。");
      return;
    }
    await onReload();
  }

  function toggle(name: string) {
    setDraft((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  }

  return (
    <section className="rounded-3xl border border-stroke bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-bold text-ink">品項庫存與今日售完管理</h2>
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
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </section>
  );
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

function OrderList({ orders, onReload }: { orders: StoredOrder[]; onReload: () => Promise<void> }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function update(order: StoredOrder, action: "mark_complete" | "mark_noshow") {
    setError("");
    setBusyId(order.id);
    const response = await fetch("/api/admin/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, orderId: order.id, createdAt: order.createdAt }),
    });
    setBusyId(null);
    if (!response.ok) {
      setError(action === "mark_complete" ? "沒有標記成已取餐，請再試一次。" : "棄單沒有標記，請再試一次。");
      return;
    }
    await onReload();
  }

  return (
    <section className="rounded-3xl border border-stroke bg-white p-4">
      <h2 className="text-base font-bold text-ink">訂單明細</h2>
      <p className="mt-1 text-sm leading-6 text-muted">最新的訂單在最上面。棄單按一次即可，電話和 LINE 算同一位客人。</p>
      {orders.length === 0 ? <p className="mt-3 text-sm text-muted">還沒有訂單。</p> : null}
      <ul className="mt-3 space-y-3 md:hidden">
        {orders.map((order) => (
          <li key={`${order.id}-${order.createdAt}`} className="rounded-2xl border border-stroke px-3 py-3">
            <OrderFacts order={order} />
            <OrderActions order={order} busyId={busyId} onUpdate={update} />
          </li>
        ))}
      </ul>
      {orders.length > 0 ? (
        <div className="mt-3 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                {["訂單編號", "下單時間", "訂購人", "聯絡電話", "取餐時間", "餐點明細", "總金額", "備註", "狀態", "操作"].map((label) => (
                  <th key={label} className="border-b border-stroke px-2 py-2 font-bold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={`${order.id}-${order.createdAt}`} className="align-top">
                  <td className="border-b border-stroke px-2 py-3 font-bold text-ink">{order.id}</td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">{formatTaipei(order.createdAt)}</td>
                  <td className="border-b border-stroke px-2 py-3 text-ink">{order.name || "未填稱呼"}</td>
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
                  <td className="border-b border-stroke px-2 py-3">
                    <OrderActions order={order} busyId={busyId} onUpdate={update} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </section>
  );
}

function OrderFacts({ order }: { order: StoredOrder }) {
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
      <p className="mt-1 text-sm font-bold text-ink">{order.name || "未填稱呼"}</p>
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
  onUpdate,
}: {
  order: StoredOrder;
  busyId: string | null;
  onUpdate: (order: StoredOrder, action: "mark_complete" | "mark_noshow") => Promise<void>;
}) {
  const busy = busyId === order.id;
  if (order.status === "已棄單") return <p className="mt-3 text-xs font-bold text-[#9F2D12] md:mt-0">已計入棄單</p>;
  if (order.status === "已完成" || order.status === "已取餐") {
    return <p className="mt-3 text-xs font-bold text-[#3F7D4E] md:mt-0">已取餐</p>;
  }
  return (
    <div className="mt-3 flex flex-wrap gap-2 md:mt-0">
      {order.status === "已完成" || order.status === "已取餐" ? null : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void onUpdate(order, "mark_complete")}
          className="h-11 rounded-xl bg-[#3F7D4E] px-3 text-xs font-bold text-white disabled:opacity-60"
        >
          {busy ? "更新中…" : "標記已取餐"}
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void onUpdate(order, "mark_noshow")}
        className="h-11 rounded-xl border border-[#E7B4A8] px-3 text-xs font-bold text-[#9F2D12] disabled:opacity-60"
      >
        標記棄單
      </button>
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
      body: JSON.stringify({ action: "unban_user", userId: person.userId, phone: person.phone }),
    });
    setBusyKey(null);
    if (!response.ok) {
      setError("沒有解除，請再試一次。");
      return;
    }
    await onReload();
  }

  return (
    <section className="rounded-3xl border border-stroke bg-white p-4">
      <h2 className="text-base font-bold text-ink">黑名單與異常紀錄</h2>
      <p className="mt-1 text-sm leading-6 text-muted">同一位客人只列一筆。按一次解除，電話和 LINE 一起歸零。滿 2 次棄單就不能再訂。</p>
      {people.length === 0 ? <p className="mt-3 text-sm text-muted">目前沒有棄單紀錄。</p> : null}
      <ul className="mt-3 space-y-3">
        {people.map((person) => (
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
      {error ? <p className="mt-2 text-sm font-medium text-[#9F2D12]">{error}</p> : null}
    </section>
  );
}

type CustomerBan = {
  key: string;
  label: string;
  phone: string;
  userId: string;
  count: number;
};

function groupBans(orders: readonly StoredOrder[], strikes: readonly StrikeRecord[]): CustomerBan[] {
  const active = strikes.filter((strike) => strike.count > 0 && strike.value.length > 0);
  const parent = active.map((_, position) => position);
  const find = (position: number): number => {
    let cursor = position;
    while (parent[cursor] !== cursor) {
      parent[cursor] = parent[parent[cursor] ?? cursor] ?? cursor;
      cursor = parent[cursor] ?? cursor;
    }
    return cursor;
  };
  const unite = (left: number, right: number) => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent[rightRoot] = leftRoot;
  };

  const phoneSlots = new Map<string, number[]>();
  const lineSlots = new Map<string, number[]>();
  active.forEach((strike, position) => {
    if (strike.kind === "phone") {
      const key = phoneKey(strike.value);
      if (!key) return;
      phoneSlots.set(key, [...(phoneSlots.get(key) ?? []), position]);
      return;
    }
    const key = strike.value.trim();
    if (!key) return;
    lineSlots.set(key, [...(lineSlots.get(key) ?? []), position]);
  });

  for (const order of orders) {
    const phones = phoneSlots.get(phoneKey(order.phone)) ?? [];
    const lines = lineSlots.get(order.userId.trim()) ?? [];
    const slots = [...phones, ...lines];
    for (let index = 1; index < slots.length; index += 1) {
      const first = slots[0];
      const next = slots[index];
      if (first !== undefined && next !== undefined) unite(first, next);
    }
  }

  const buckets = new Map<number, StrikeRecord[]>();
  active.forEach((strike, position) => {
    const root = find(position);
    const bucket = buckets.get(root) ?? [];
    bucket.push(strike);
    buckets.set(root, bucket);
  });

  const recent = [...orders].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return [...buckets.values()].map((bucket) => {
    const phoneStrike = bucket.find((strike) => strike.kind === "phone")?.value ?? "";
    const userId = bucket.find((strike) => strike.kind === "userId")?.value.trim() ?? "";
    const count = bucket.reduce((highest, strike) => Math.max(highest, strike.count), 0);
    const order = recent.find(
      (item) =>
        (phoneStrike && phoneKey(item.phone) === phoneKey(phoneStrike)) || (userId && item.userId.trim() === userId),
    );
    const phone = order?.phone || displayPhone(phoneStrike);
    const name = order?.name || "";
    const label = name && phone ? `${name} · ${phone}` : name || phone || "LINE 客人";
    return { key: `${phoneKey(phone)}|${userId}`, label, phone, userId, count };
  });
}

function phoneKey(value: string): string {
  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("886") ? digits.slice(3) : digits;
  return local.replace(/^0+/, "");
}

function displayPhone(value: string): string {
  const key = phoneKey(value);
  if (key.length === 9) return `0${key}`;
  return value.trim();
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
