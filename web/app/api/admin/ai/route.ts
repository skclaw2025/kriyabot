import { NextRequest } from "next/server";
import { adminRequest } from "@/lib/admin-api";

/** Super Admin → AI usage overview (GET) and global AI settings (PUT). */
export async function GET(request: NextRequest) {
  const allowed = new URLSearchParams();
  for (const key of ["q", "access", "page"]) { const v = request.nextUrl.searchParams.get(key); if (v) allowed.set(key, v.slice(0, 120)); }
  return adminRequest(request, `/admin/ai${allowed.size ? `?${allowed}` : ""}`);
}

export async function PUT(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  return adminRequest(request, "/admin/ai", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
