import { promises as fs } from "fs";
import path from "path";
import { DEFAULT_HOURS, hoursFromPayload, serializeHours, type BusinessHours } from "@/lib/business-hours";

const FILE = path.join(process.cwd(), "data", "business-hours.json");

export async function readBusinessHours(): Promise<BusinessHours> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    return hoursFromPayload(JSON.parse(raw) as unknown) ?? DEFAULT_HOURS;
  } catch {
    return DEFAULT_HOURS;
  }
}

export async function writeBusinessHours(hours: BusinessHours): Promise<void> {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const temp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(serializeHours(hours), null, 2)}\n`, "utf8");
  await fs.rename(temp, FILE);
}
