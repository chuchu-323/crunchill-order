import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "crunchill_admin";
const PARTNER_COOKIE = "crunchill_partner";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export async function isAdminAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  return tokenIsValid(jar.get(COOKIE_NAME)?.value);
}

export async function setAdminCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, createToken(), cookieOptions());
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}

export async function clearAdminCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function setPartnerCookie(partnerId: string): Promise<void> {
  const jar = await cookies();
  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `p1.${partnerId}.${expires}`;
  jar.set(PARTNER_COOKIE, `${payload}.${sign(payload)}`, cookieOptions());
}

export async function clearPartnerCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(PARTNER_COOKIE);
}

export async function readPartnerId(): Promise<string | null> {
  const jar = await cookies();
  const token = jar.get(PARTNER_COOKIE)?.value;
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "p1") return null;
  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  if (!safeEqual(parts[3] ?? "", sign(payload))) return null;
  const expires = Number(parts[2]);
  if (!Number.isFinite(expires) || expires <= Date.now()) return null;
  return parts[1] ?? null;
}

export function credentialsMatch(username: string, password: string): boolean {
  const expectedUser = process.env.ADMIN_USERNAME ?? "";
  const expectedPassword = process.env.ADMIN_PASSWORD ?? "";
  if (!expectedUser || !expectedPassword) return false;
  return safeEqual(username, expectedUser) && safeEqual(password, expectedPassword);
}

export function adminConfigured(): boolean {
  return Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);
}

function createToken(): string {
  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `v1.${expires}`;
  return `${payload}.${sign(payload)}`;
}

function tokenIsValid(token: string | undefined): boolean {
  if (!token || !process.env.ADMIN_PASSWORD) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const signature = parts[2] ?? "";
  if (!safeEqual(signature, sign(payload))) return false;
  const expires = Number(parts[1]);
  return Number.isFinite(expires) && expires > Date.now();
}

function sign(payload: string): string {
  const secret = `${process.env.ADMIN_USERNAME ?? ""}:${process.env.ADMIN_PASSWORD ?? ""}`;
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
