import { NextRequest } from "next/server";
import { adminRequest } from "@/lib/admin-api";

const ACTIONS = ["approve", "reject", "activate", "deactivate", "verify", "resend-verification", "send-reset", "temp-password", "plan", "logout-all"];

/** Super Admin → one action on one account. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await context.params;
  if (!/^\d+$/.test(id) || !ACTIONS.includes(action)) return Response.json({ message: "Not found." }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  return adminRequest(request, `/admin/users/${id}/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
