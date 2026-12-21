import { promises as fs } from "fs";
import path from "path";
import { DEFAULT_HOURS, hoursFromPayload, serializeHours, type BusinessHours } from "@/lib/business-hours";
import { callGas, gasConfigured } from "@/lib/gas";

const FILE = path.join(process.cwd(), "data", "business-hours.json");

export async function readBusinessHours(): Promise<BusinessHours> {
  if (gasConfigured()) {
    try {
      const payload = await callGas({ action: "get_business_hours" });
      const record = typeof payload === "object" && payload !== null ? (payload as { ok?: unknown; hours?: unknown; error?: unknown }) : {};
      if (record.ok !== false) {
        const hours = hoursFromPayload(record.hours);
        if (hours) return hours;
      }
    } catch {
      // Fall through to the local file when the sheet has no hours yet.
    }
  }
  return readHoursFile();
}

export async function writeBusinessHours(hours: BusinessHours, actor: string): Promise<void> {
  const payload = serializeHours(hours);
  if (gasConfigured()) {
    const result = await callGas({ action: "set_business_hours", hours: payload, actor });
    const record = typeof result === "object" && result !== null ? (result as { ok?: unknown; error?: unknown }) : {};
    if (record.ok !== false) {
      await writeHoursFile(hours).catch(() => undefined);
      return;
    }
    if (record.error !== "UNKNOWN_ACTION") throw new Error("SAVE_FAILED");
  }
  await writeHoursFile(hours);
}

async function readHoursFile(): Promise<BusinessHours> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    return hoursFromPayload(JSON.parse(raw) as unknown) ?? DEFAULT_HOURS;
  } catch {
    return DEFAULT_HOURS;
  }
}

async function writeHoursFile(hours: BusinessHours): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const temp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(serializeHours(hours), null, 2)}\n`, "utf8");
  await fs.rename(temp, FILE);
}
