import { NextRequest } from "next/server";
import { adminRequest } from "@/lib/admin-api";

type Ctx = { params: Promise<{ id: string }> };

/** Super Admin → one person's AI access and limits. */
export async function GET(request: NextRequest, context: Ctx) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ message: "Not found." }, { status: 404 });
  return adminRequest(request, `/admin/users/${id}/ai`);
}

export async function PUT(request: NextRequest, context: Ctx) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return Response.json({ message: "Not found." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  return adminRequest(request, `/admin/users/${id}/ai`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
