"use client";

import { useEffect, useState } from "react";

export const LIMITS = [
  { key: "ai_per_day", label: "Assistant requests / day", hint: "Voice & typed commands, chat" },
  { key: "scans_per_month", label: "Bill scans / month", hint: "Photo or PDF bills read by AI" },
  { key: "searches_per_month", label: "Web-search answers / month", hint: "Most expensive kind of answer" },
  { key: "cost_cap_inr_month", label: "AI spend cap / month (₹)", hint: "Safety cap on this person’s Claude cost" },
] as const;
export type LimitKey = (typeof LIMITS)[number]["key"];
type Detail = {
  user: { id: number; name: string; email: string; plan: string; plan_label: string };
  ai_access: "default" | "allowed" | "blocked"; ai_note?: string | null;
  limits: Partial<Record<LimitKey, number>>; plan_limits: Record<LimitKey, number | null>; effective: Record<LimitKey, number | null>;
  used: { ai_today: number; scans_month: number; searches_month: number; cost_month_inr: number };
  status: string | null; mode: "open" | "allowlist" | "off";
};

export const showLimit = (v: number | null | undefined, rupees = false) => v === null || v === undefined ? "Unlimited" : rupees ? `₹${v}` : String(v);
const usedFor = (d: Detail, key: LimitKey) => key === "ai_per_day" ? d.used.ai_today : key === "scans_per_month" ? d.used.scans_month : key === "searches_per_month" ? d.used.searches_month : d.used.cost_month_inr;

/** Super Admin dialog: allow / block AI for one person and give them their own limits. */
export function AiLimitsDialog({ userId, onClose, onSaved }: { userId: number; onClose: () => void; onSaved?: (message: string) => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [access, setAccess] = useState<Detail["ai_access"]>("default");
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    void fetch(`/api/admin/users/${userId}/ai`, { cache: "no-store" }).then(async r => {
      const data = await r.json().catch(() => ({}));
      if (!live) return;
      if (!r.ok) { setError(data.message ?? "Couldn’t load AI settings."); return; }
      setD(data); setAccess(data.ai_access); setNote(data.ai_note ?? "");
      setValues(Object.fromEntries(LIMITS.map(l => [l.key, data.limits?.[l.key] === undefined ? "" : String(data.limits[l.key])])));
    });
    return () => { live = false; };
  }, [userId]);

  async function save() {
    setBusy(true); setError("");
    const limits = Object.fromEntries(LIMITS.map(l => [l.key, values[l.key]?.trim() === "" ? null : Number(values[l.key])]));
    const r = await fetch(`/api/admin/users/${userId}/ai`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ai_access: access, ai_note: note.trim() || null, limits }) }).catch(() => null);
    const data = r ? await r.json().catch(() => ({})) : { message: "Kriyabot couldn’t be reached." };
    setBusy(false);
    if (!r?.ok) { setError(data.message ?? (data.errors ? Object.values(data.errors).flat().join(" ") : "Couldn’t save.")); return; }
    onSaved?.(data.message ?? "Saved."); onClose();
  }

  return <div className="kb-admin-modal-layer" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="kb-admin-modal kb-ai-dialog" role="dialog" aria-modal="true" aria-label="AI access and limits">
      <h2>AI access & limits</h2>
      {!d && !error && <p className="kb-admin-muted">Loading…</p>}
      {error && <p className="kb-admin-alert" role="alert">{error}</p>}
      {d && <>
        <p className="kb-admin-modal-who"><b>{d.user.name}</b> · {d.user.email} · {d.user.plan_label} plan</p>
        <div className="kb-ai-access" role="radiogroup" aria-label="AI access">
          {([["default", "Follow app setting", d.mode === "allowlist" ? "No AI while the app is “Invited only”" : d.mode === "off" ? "No AI while AI is off" : "Uses AI within their plan"],
            ["allowed", "Allowed", "Can use AI even when the app is “Invited only”"],
            ["blocked", "Blocked", "No AI at all for this person"]] as const).map(([key, label, hint]) =>
            <label key={key} className={`${access === key ? "is-on" : ""} acc-${key}`}><input type="radio" name="ai-access" checked={access === key} onChange={() => setAccess(key)} /><b>{label}</b><small>{hint}</small></label>)}
        </div>
        <table className="kb-ai-limits">
          <thead><tr><th>Limit</th><th>Plan</th><th>Used</th><th>This person</th></tr></thead>
          <tbody>{LIMITS.map(l => <tr key={l.key}>
            <td><b>{l.label}</b><small>{l.hint}</small></td>
            <td data-label="Plan">{showLimit(d.plan_limits[l.key], l.key === "cost_cap_inr_month")}</td>
            <td data-label="Used">{l.key === "cost_cap_inr_month" ? `₹${usedFor(d, l.key).toFixed(2)}` : usedFor(d, l.key)}</td>
            <td data-label="This person"><input inputMode="decimal" value={values[l.key] ?? ""} onChange={e => setValues(v => ({ ...v, [l.key]: e.target.value.replace(/[^\d.-]/g, "") }))} placeholder="Plan" aria-label={`${l.label} for this person`} /></td>
          </tr>)}</tbody>
        </table>
        <p className="kb-admin-muted kb-ai-help">Leave a box empty to use the plan’s limit. Enter <b>0</b> to stop that feature, or <b>-1</b> for unlimited.</p>
        <label className="kb-admin-field"><span>Note (only Super Admins see this)</span><input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Beta tester — allowed till 31 Dec" maxLength={255} /></label>
        {d.status && <p className="kb-ai-status">Right now: {d.status}</p>}
      </>}
      <footer><button className="kb-admin-btn" onClick={onClose} disabled={busy}>Cancel</button><button className="kb-admin-btn primary" onClick={() => void save()} disabled={busy || !d}>{busy ? "Saving…" : "Save"}</button></footer>
    </div>
  </div>;
}
