import { NextRequest } from "next/server";
import { adminRequest } from "@/lib/admin-api";

/** Super Admin → list every account (search, filters, paging pass straight through). */
export async function GET(request: NextRequest) {
  const allowed = ["q", "status", "plan", "sort", "page"];
  const params = new URLSearchParams();
  for (const key of allowed) { const value = request.nextUrl.searchParams.get(key); if (value) params.set(key, value); }
  return adminRequest(request, `/admin/users${params.size ? `?${params}` : ""}`);
}
