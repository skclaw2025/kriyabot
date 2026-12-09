import { NextRequest, NextResponse } from "next/server";

// Page action → API path ("verify-reset-code" is step 2 of forgot password).
const ACTIONS: Record<string, string> = { register: "register", "forgot-password": "forgot-password", "verify-reset-code": "reset-password/verify", "reset-password": "reset-password", "verify-code": "verify-code", "resend-code": "resend-code" };

/** Public account actions. A correct verification code also signs the person in (sets the session cookie). */
export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!(action in ACTIONS)) return NextResponse.json({ message: "Not found." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  try {
    const upstream = await fetch(`${process.env.API_SERVER_URL ?? "http://127.0.0.1:8000/api/v1"}/${ACTIONS[action]}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Forwarded-For": request.headers.get("x-forwarded-for") ?? "" },
      body: JSON.stringify(action === "verify-code" ? { ...body, device_name: "Kriyabot browser" } : body),
      cache: "no-store",
    });
    const data = await upstream.json().catch(() => ({ message: upstream.status === 429 ? "Too many attempts. Please wait a minute and try again." : "The request could not be completed. Please try again." }));
    if (action === "verify-code" && upstream.ok && data.token) {
      const response = NextResponse.json({ ok: true, is_admin: data.user?.roles?.includes("super_admin") ?? false });
      response.cookies.set("taskflow_session", data.token, { httpOnly: true, secure: process.env.TASKFLOW_COOKIE_SECURE === "true", sameSite: "lax", path: "/", ...(data.remember === false ? {} : { maxAge: 60 * 60 * 24 * 30 }) });
      return response;
    }
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json({ message: "The Kriyabot server is not reachable right now. Please try again shortly." }, { status: 502 });
  }
}
