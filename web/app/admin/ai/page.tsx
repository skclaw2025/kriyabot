"use client";

import { useCallback, useEffect, useState } from "react";
import { AiLimitsDialog, LIMITS, showLimit } from "@/components/admin/AiLimitsDialog";

type Mode = "open" | "allowlist" | "off";
type PlanRow = { key: string; label: string; users: number; default: Record<string, number | null>; effective: Record<string, number | null>; override: Record<string, number> };
type Row = { is_super_admin?: boolean; id: number; name: string; email: string; plan: string; ai_access: "default" | "allowed" | "blocked"; custom: boolean; note?: string | null; requests_month: number; requests_today: number; cost_month_inr: number };
type Overview = {
  mode: Mode; monthly_budget_inr: number | null; spend_month_inr: number; spend_today_inr: number; requests_month: number; users_using_ai_month: number;
  plans: PlanRow[]; daily: Array<{ date: string; requests: number; inr: number }>; by_feature: Array<{ feature: string; requests: number; inr: number }>;
  counts: { allowed: number; blocked: number; custom_limits: number };
  users: { data: Row[]; current_page: number; last_page: number; total: number };
};

const MODES: Array<{ key: Mode; title: string; text: string }> = [
  { key: "allowlist", title: "Invited only", text: "Testing phase. Only people you mark “Allowed” can use AI." },
  { key: "open", title: "Open to everyone", text: "Everyone can use AI within their plan’s limits." },
  { key: "off", title: "AI off", text: "Emergency stop. Nobody except Super Admins can use AI." },
];
const FEATURE: Record<string, string> = { parse: "Voice & typed commands", chat: "Assistant chat", scan: "Bill scans", scan_retry: "Bill re-reads (Sonnet)", tts: "Indian voices (Sarvam)" };
const PLAN_LABEL: Record<string, string> = { free: "Free", personal: "Personal", family: "Family", unlimited: "Owner" };
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminAiPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [budget, setBudget] = useState("");
  const [limits, setLimits] = useState<Record<string, Record<string, string>>>({});
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [access, setAccess] = useState("all");
  const [pageNo, setPageNo] = useState(1);
  const [editing, setEditing] = useState<number | null>(null);

  const load = useCallback(async (fresh = false) => {
    const params = new URLSearchParams({ page: String(pageNo), access });
    if (query) params.set("q", query);
    const r = await fetch(`/api/admin/ai?${params}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setError(d.message ?? "AI usage couldn’t be loaded."); return; }
    setData(d); setError("");
    if (fresh) {
      setBudget(d.monthly_budget_inr === null || d.monthly_budget_inr === undefined ? "" : String(d.monthly_budget_inr));
      setLimits(Object.fromEntries((d.plans as PlanRow[]).map(p => [p.key, Object.fromEntries(LIMITS.map(l => [l.key, p.override?.[l.key] === undefined ? "" : String(p.override[l.key])]))])));
    }
  }, [pageNo, access, query]);
  useEffect(() => { void load(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (data) void load(); }, [pageNo, access, query]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = window.setTimeout(() => { setQuery(q.trim()); setPageNo(1); }, 350); return () => window.clearTimeout(t); }, [q]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(t); }, [toast]);

  async function save(body: Record<string, unknown>, done: string) {
    setBusy(true);
    const r = await fetch("/api/admin/ai", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : { message: "Kriyabot couldn’t be reached." };
    setBusy(false);
    if (!r?.ok) { setError(d.message ?? "Couldn’t save."); return; }
    setToast(done); await load(true);
  }
  async function quickAccess(row: Row, next: Row["ai_access"]) {
    setBusy(true);
    const current = await fetch(`/api/admin/users/${row.id}/ai`, { cache: "no-store" }).then(r => r.json()).catch(() => null);
    const r = await fetch(`/api/admin/users/${row.id}/ai`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ai_access: next, ai_note: current?.ai_note ?? null, limits: current?.limits ?? {} }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r?.ok) { setError(d.message ?? "Couldn’t change access."); return; }
    setToast(d.message ?? "Saved."); await load();
  }

  if (!data) return <section className="kb-admin">{error ? <p className="kb-admin-alert" role="alert">{error}</p> : <p className="kb-admin-muted">Loading AI usage…</p>}</section>;
  const budgetNum = data.monthly_budget_inr ?? null;
  const pct = budgetNum ? Math.min(100, Math.round(data.spend_month_inr / budgetNum * 100)) : 0;
  const maxDay = Math.max(0.01, ...data.daily.map(d => d.inr));

  return <section className="kb-admin kb-ai-admin">
    <header className="kb-admin-head">
      <div><p className="kb-admin-overline">Super Admin · Cost control</p><h1>AI usage</h1><p>Decide who can use AI and how much, so testing never runs up a surprise Claude bill.</p></div>
    </header>
    {error && <p className="kb-admin-alert" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss">✕</button></p>}

    <div className="kb-ai-modes" role="radiogroup" aria-label="Who can use AI">
      {MODES.map(m => <button key={m.key} role="radio" aria-checked={data.mode === m.key} className={`${data.mode === m.key ? "is-on" : ""} mode-${m.key}`} disabled={busy} onClick={() => data.mode !== m.key && void save({ mode: m.key }, `AI is now “${m.title}”.`)}>
        <b>{m.title}{data.mode === m.key && <em>Current</em>}</b><small>{m.text}</small>
      </button>)}
    </div>

    <div className="kb-admin-stats kb-ai-stats">
      <div className="kb-admin-stat tone-blue"><b>{rupees(data.spend_month_inr)}</b><span>AI cost this month</span></div>
      <div className="kb-admin-stat tone-grey"><b>{rupees(data.spend_today_inr)}</b><span>Today</span></div>
      <div className="kb-admin-stat tone-green"><b>{data.requests_month.toLocaleString("en-IN")}</b><span>AI requests this month</span></div>
      <div className="kb-admin-stat tone-amber"><b>{data.users_using_ai_month}</b><span>People using AI</span></div>
      <div className="kb-admin-stat tone-grey"><b>{data.counts.allowed}</b><span>Allowed (invited)</span></div>
      <div className="kb-admin-stat tone-red"><b>{data.counts.blocked}</b><span>Blocked</span></div>
    </div>

    <div className="kb-ai-grid">
      <div className="kb-admin-card kb-ai-card">
        <h2>Monthly AI budget</h2>
        <p className="kb-admin-muted">When the whole app reaches this amount in a month, AI pauses for everyone except Super Admins until the 1st. Leave empty for no limit.</p>
        <div className="kb-ai-budget-row">
          <span className="kb-ai-rupee">₹</span><input inputMode="decimal" value={budget} onChange={e => setBudget(e.target.value.replace(/[^\d.]/g, ""))} placeholder="No limit" aria-label="Monthly AI budget in rupees" />
          <button className="kb-admin-btn primary" disabled={busy} onClick={() => void save({ monthly_budget_inr: budget.trim() === "" ? null : Number(budget) }, "Budget saved.")}>Save</button>
        </div>
        {budgetNum ? <div className={`kb-ai-meter ${pct >= 90 ? "is-hot" : pct >= 70 ? "is-warm" : ""}`}><span style={{ width: `${pct}%` }} /><small>{rupees(data.spend_month_inr)} of {rupees(budgetNum)} used ({pct}%)</small></div> : null}
      </div>
      <div className="kb-admin-card kb-ai-card">
        <h2>Last 30 days</h2>
        <div className="kb-ai-bars" aria-label="Daily AI cost, last 30 days">
          {data.daily.map(d => <span key={d.date} title={`${d.date}: ${rupees(d.inr)} · ${d.requests} requests`} style={{ height: `${Math.max(3, d.inr / maxDay * 100)}%` }} />)}
        </div>
        <ul className="kb-ai-features">{data.by_feature.length ? data.by_feature.map(f => <li key={f.feature}><span>{FEATURE[f.feature] ?? f.feature}</span><small>{f.requests} req</small><b>{rupees(f.inr)}</b></li>) : <li className="kb-admin-muted">No AI use this month yet.</li>}</ul>
      </div>
    </div>

    <div className="kb-admin-card kb-ai-card">
      <h2>Plan limits</h2>
      <p className="kb-admin-muted">The allowance every person on a plan gets. Empty = the default shown in grey. <b>0</b> turns a feature off for the plan, <b>-1</b> means unlimited. You can still give any person their own limits below.</p>
      <div className="kb-admin-table-wrap"><table className="kb-admin-table kb-ai-plan-table">
        <thead><tr><th>Plan</th>{LIMITS.map(l => <th key={l.key}>{l.label}</th>)}</tr></thead>
        <tbody>{data.plans.map(p => <tr key={p.key}>
          <td className="kb-admin-cell-user"><b>{p.label}</b><small className="kb-admin-muted"> {p.users} {p.users === 1 ? "person" : "people"}</small></td>
          {LIMITS.map(l => <td key={l.key} data-label={l.label}><input inputMode="decimal" value={limits[p.key]?.[l.key] ?? ""} placeholder={showLimit(p.default[l.key], l.key === "cost_cap_inr_month")}
            onChange={e => setLimits(v => ({ ...v, [p.key]: { ...v[p.key], [l.key]: e.target.value.replace(/[^\d.-]/g, "") } }))} aria-label={`${p.label}: ${l.label}`} /></td>)}
        </tr>)}</tbody>
      </table></div>
      <div className="kb-ai-actions"><button className="kb-admin-btn primary" disabled={busy} onClick={() => void save({ plan_limits: Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([, x]) => x.trim() !== "").map(([kk, x]) => [kk, Number(x)]))])) }, "Plan limits saved.")}>Save plan limits</button></div>
    </div>

    <div className="kb-admin-card">
      <div className="kb-admin-toolbar">
        <div className="kb-admin-filters" role="tablist">{[["all", "All"], ["allowed", "Allowed"], ["blocked", "Blocked"], ["custom", "Own limits"], ["default", "Follow app"]].map(([k, l]) => <button key={k} role="tab" aria-selected={access === k} className={access === k ? "is-on" : ""} onClick={() => { setAccess(k); setPageNo(1); }}>{l}</button>)}</div>
        <div className="kb-admin-search"><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or e-mail" aria-label="Search people" data-no-autocorrect /></div>
      </div>
      <div className="kb-admin-table-wrap"><table className="kb-admin-table kb-ai-users">
        <thead><tr><th>Person</th><th>Plan</th><th>AI access</th><th>Today</th><th>This month</th><th>Cost</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
        <tbody>{data.users.data.length ? data.users.data.map(u => <tr key={u.id}>
          <td className="kb-admin-cell-user kb-ai-person"><b>{u.name}</b><small className="kb-admin-muted">{u.email}{u.note ? ` · ${u.note}` : ""}</small></td>
          <td data-label="Plan"><span className={`kb-admin-plan pl-${u.is_super_admin ? "unlimited" : u.plan}`}>{u.is_super_admin ? "Owner" : PLAN_LABEL[u.plan] ?? u.plan}</span></td>
          <td data-label="AI access">{(u.plan === "unlimited" || u.is_super_admin) ? <span className="kb-ai-pill acc-allowed">Always on</span> : <><span className={`kb-ai-pill acc-${u.ai_access}`}>{u.ai_access === "default" ? "Follows app" : u.ai_access === "allowed" ? "Allowed" : "Blocked"}</span>{u.custom && <span className="kb-ai-pill acc-custom">Own limits</span>}</>}</td>
          <td data-label="Today">{u.requests_today}</td>
          <td data-label="This month">{u.requests_month}</td>
          <td data-label="Cost"><b>{rupees(u.cost_month_inr)}</b></td>
          <td className="kb-ai-row-actions">
            {!(u.plan === "unlimited" || u.is_super_admin) && u.ai_access !== "allowed" && <button className="kb-admin-quick ok" disabled={busy} onClick={() => void quickAccess(u, "allowed")}>Allow</button>}
            {!(u.plan === "unlimited" || u.is_super_admin) && u.ai_access === "allowed" && <button className="kb-admin-quick" disabled={busy} onClick={() => void quickAccess(u, "default")}>Remove</button>}
            <button className="kb-admin-quick" disabled={busy} onClick={() => setEditing(u.id)}>Limits…</button>
          </td>
        </tr>) : <tr><td colSpan={7} className="kb-admin-muted">Nobody matches.</td></tr>}</tbody>
      </table></div>
      {data.users.last_page > 1 && <footer className="kb-admin-pager"><button disabled={pageNo <= 1} onClick={() => setPageNo(p => p - 1)}>← Previous</button><span>Page {data.users.current_page} of {data.users.last_page}</span><button disabled={pageNo >= data.users.last_page} onClick={() => setPageNo(p => p + 1)}>Next →</button></footer>}
    </div>

    {editing && <AiLimitsDialog userId={editing} onClose={() => setEditing(null)} onSaved={m => { setToast(m); void load(); }} />}
    {toast && <p className="kb-toast" role="status">{toast}</p>}
  </section>;
}
