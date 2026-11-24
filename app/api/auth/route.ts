import { NextResponse } from "next/server";
import { createSessionToken, getSession, sessionCookie } from "./session";
import { authenticateUser } from "../../lib/users";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };

export async function GET() {
  const session = await getSession();
  return NextResponse.json(
    {
      authenticated: Boolean(session),
      username: session?.displayName,
      role: session?.role,
    },
    { headers: noStore },
  );
}

export async function POST(request: Request) {
  const body = await request.json() as { username?: string; password?: string; remember?: boolean };
  const user = await authenticateUser(body.username ?? "", body.password ?? "");
  if (!user) {
    return NextResponse.json({ error: "Kullanıcı adı veya şifre hatalı." }, { status: 401, headers: noStore });
  }
  const remember = Boolean(body.remember);
  const response = NextResponse.json(
    { authenticated: true, username: user.displayName, role: user.role },
    { headers: noStore },
  );
  response.cookies.set(sessionCookie, createSessionToken({ userId: user.id, username: user.username, displayName: user.displayName, role: user.role }, remember ? 24 * 30 : 12), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false }, { headers: noStore });
  response.cookies.set(sessionCookie, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return response;
}
