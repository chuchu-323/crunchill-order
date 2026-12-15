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
    body: JSON.stringify(body),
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
