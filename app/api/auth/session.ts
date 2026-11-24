import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const sessionCookie = "mks_session";

function secret() {
  const value = process.env.MKS_SESSION_SECRET;
  if (!value) throw new Error("MKS_SESSION_SECRET tanımlı değil.");
  return value;
}

export type Session = { userId: number; username: string; displayName: string; role: "admin" | "user"; expires: number };

function signature(payload: string) {
  return createHmac("sha256", secret()).update(`mks:${payload}`).digest("hex");
}

export function createSessionToken(user: Omit<Session, "expires">, hours: number) {
  const payload = Buffer.from(JSON.stringify({ ...user, expires: Date.now() + hours * 60 * 60 * 1000 })).toString("base64url");
  return `${payload}.${signature(payload)}`;
}

export function verifySessionToken(token?: string) {
  if (!token) return null;
  const [payload, supplied] = token.split(".");
  if (!payload || !supplied) return null;
  const expected = signature(payload);
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Session;
    return session.expires > Date.now() ? session : null;
  } catch { return null; }
}

export async function getSession() {
  const store = await cookies();
  return verifySessionToken(store.get(sessionCookie)?.value);
}

export async function isAuthenticated() { return Boolean(await getSession()); }
