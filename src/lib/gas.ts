export class GasNotConfiguredError extends Error {
  constructor() {
    super("GAS_NOT_CONFIGURED");
    this.name = "GasNotConfiguredError";
  }
}

export function gasConfigured(): boolean {
  return Boolean(process.env.GAS_WEBAPP_URL?.trim());
}

export async function callGas(body: unknown): Promise<unknown> {
  const url = process.env.GAS_WEBAPP_URL?.trim();
  if (!url) throw new GasNotConfiguredError();

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(normalizeGasBody(body)),
    cache: "no-store",
    redirect: "follow",
  });
  const text = await response.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("GAS_BAD_RESPONSE");
  }
}

function normalizeGasBody(body: unknown): unknown {
  if (typeof body !== "object" || body === null) return body;
  const record = body as Record<string, unknown>;
  if (record.action !== "create_order" || !("total" in record)) return body;
  const amount = Number(record.total);
  return { ...record, total: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0 };
}
