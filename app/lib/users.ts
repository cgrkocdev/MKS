import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { database } from "./database";

export type AppUser = { id: number; username: string; displayName: string; role: "admin" | "user"; active: boolean };

function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password: string, stored: string) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const supplied = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function ensureUsers() {
  const sql = database();
  await sql`CREATE TABLE IF NOT EXISTS mks_users (
    id BIGSERIAL PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  const username = (process.env.MKS_USERNAME ?? "admin").trim().toLowerCase();
  const existing = await sql`SELECT id FROM mks_users WHERE username = ${username}`;
  if (!existing.length) {
    const passwordHash = hashPassword(process.env.MKS_PASSWORD ?? "MKS2026");
    const displayName = process.env.MKS_DISPLAY_NAME ?? "ARAFAT ŞİMŞEK";
    await sql`INSERT INTO mks_users (username, display_name, password_hash, role) VALUES (${username}, ${displayName}, ${passwordHash}, 'admin')`;
  }
  return sql;
}

export async function authenticateUser(username: string, password: string): Promise<AppUser | null> {
  const sql = await ensureUsers();
  const [row] = await sql`SELECT id, username, display_name, password_hash, role, active FROM mks_users WHERE username = ${username.trim().toLowerCase()}`;
  if (!row || !row.active || !verifyPassword(password, String(row.password_hash))) return null;
  return { id: Number(row.id), username: String(row.username), displayName: String(row.display_name), role: row.role as AppUser["role"], active: Boolean(row.active) };
}

export async function listUsers(): Promise<AppUser[]> {
  const sql = await ensureUsers();
  const rows = await sql`SELECT id, username, display_name, role, active FROM mks_users ORDER BY display_name`;
  return rows.map((row) => ({ id: Number(row.id), username: String(row.username), displayName: String(row.display_name), role: row.role as AppUser["role"], active: Boolean(row.active) }));
}

export async function createUser(input: { username: string; displayName: string; password: string; role: "admin" | "user" }) {
  const sql = await ensureUsers();
  const passwordHash = hashPassword(input.password);
  const [row] = await sql`INSERT INTO mks_users (username, display_name, password_hash, role) VALUES (${input.username.trim().toLowerCase()}, ${input.displayName.trim()}, ${passwordHash}, ${input.role}) RETURNING id`;
  return Number(row.id);
}

export async function deleteUser(id: number) {
  const sql = await ensureUsers();
  await sql`DELETE FROM mks_users WHERE id = ${id}`;
}

export async function updateUser(id: number, input: { username: string; displayName: string; password?: string; role: "admin" | "user"; active: boolean }) {
  const sql = await ensureUsers();
  if (input.password) {
    const passwordHash = hashPassword(input.password);
    await sql`UPDATE mks_users SET username = ${input.username.trim().toLowerCase()}, display_name = ${input.displayName.trim()}, password_hash = ${passwordHash}, role = ${input.role}, active = ${input.active} WHERE id = ${id}`;
  } else {
    await sql`UPDATE mks_users SET username = ${input.username.trim().toLowerCase()}, display_name = ${input.displayName.trim()}, role = ${input.role}, active = ${input.active} WHERE id = ${id}`;
  }
}
