import { NextResponse } from "next/server";
import { getSession } from "../auth/session";
import { createUser, deleteUser, listUsers, updateUser } from "../../lib/users";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };

export async function GET() {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "Yönetici yetkisi gerekli." }, { status: 403, headers });
  return NextResponse.json({ users: await listUsers() }, { headers });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "Yönetici yetkisi gerekli." }, { status: 403, headers });
  const body = await request.json() as { username?: string; displayName?: string; password?: string; role?: "admin" | "user" };
  if (!body.username?.trim() || !body.displayName?.trim() || !body.password || body.password.length < 8) {
    return NextResponse.json({ error: "Ad, kullanıcı adı ve en az 8 karakterli şifre gereklidir." }, { status: 400, headers });
  }
  try {
    await createUser({ username: body.username, displayName: body.displayName, password: body.password, role: body.role === "admin" ? "admin" : "user" });
    return NextResponse.json({ users: await listUsers() }, { headers });
  } catch {
    return NextResponse.json({ error: "Kullanıcı adı zaten kullanılıyor." }, { status: 409, headers });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "Yönetici yetkisi gerekli." }, { status: 403, headers });
  const { id } = await request.json() as { id?: number };
  if (!Number.isInteger(id) || id === session.userId) return NextResponse.json({ error: "Bu kullanıcı silinemez." }, { status: 400, headers });
  const users = await listUsers();
  const target = users.find((user) => user.id === id);
  if (target?.role === "admin" && target.active && users.filter((user) => user.role === "admin" && user.active).length <= 1) {
    return NextResponse.json({ error: "Sistemde en az bir aktif yönetici kalmalıdır." }, { status: 400, headers });
  }
  await deleteUser(id!);
  return NextResponse.json({ users: await listUsers() }, { headers });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (session?.role !== "admin") return NextResponse.json({ error: "Yönetici yetkisi gerekli." }, { status: 403, headers });
  const body = await request.json() as { id?: number; username?: string; displayName?: string; password?: string; role?: "admin" | "user"; active?: boolean };
  if (!Number.isInteger(body.id) || !body.username?.trim() || !body.displayName?.trim() || body.password && body.password.length < 8) {
    return NextResponse.json({ error: "Ad, kullanıcı adı ve varsa en az 8 karakterli yeni şifre gereklidir." }, { status: 400, headers });
  }
  if (body.id === session.userId && (body.role === "user" || body.active === false)) {
    return NextResponse.json({ error: "Giriş yaptığınız yönetici hesabının yetkisini veya durumunu değiştiremezsiniz." }, { status: 400, headers });
  }
  try {
    const users = await listUsers();
    const target = users.find((user) => user.id === body.id);
    if (target?.role === "admin" && target.active && (body.role === "user" || body.active === false) && users.filter((user) => user.role === "admin" && user.active).length <= 1) {
      return NextResponse.json({ error: "Sistemde en az bir aktif yönetici kalmalıdır." }, { status: 400, headers });
    }
    await updateUser(body.id!, {
      username: body.username,
      displayName: body.displayName,
      password: body.password || undefined,
      role: body.role === "admin" ? "admin" : "user",
      active: body.active !== false,
    });
    return NextResponse.json({ users: await listUsers() }, { headers });
  } catch {
    return NextResponse.json({ error: "Kullanıcı bilgileri güncellenemedi. Kullanıcı adı başka bir hesapta olabilir." }, { status: 409, headers });
  }
}
