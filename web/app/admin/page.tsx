"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AiLimitsDialog } from "@/components/admin/AiLimitsDialog";

type State = "active" | "unverified" | "pending" | "suspended" | "rejected" | "deleted";
type AdminUser = {
  id: number; name: string; email: string; phone?: string | null;
  workspace: { id: number; name: string } | null;
  plan: string; plan_renews_at?: string | null;
  state: State; email_verified_at?: string | null; created_at: string;
  last_login_at?: string | null; last_login_ip?: string | null;
  suspended_reason?: string | null; is_super_admin: boolean;
  ai_access?: "default" | "allowed" | "blocked"; ai_custom?: boolean;
};
type Stats = { total: number; active: number; unverified: number; pending: number; suspended: number; new_this_week: number };
type Page = { data: AdminUser[]; current_page: number; last_page: number; total: number; from: number | null; to: number | null };
type Workspace = { id: number; name: string };

const FILTERS: Array<{ key: string; label: string; stat?: keyof Stats }> = [
  { key: "all", label: "All", stat: "total" }, { key: "active", label: "Active", stat: "active" },
  { key: "unverified", label: "Awaiting e-mail", stat: "unverified" }, { key: "pending", label: "Awaiting approval", stat: "pending" },
  { key: "suspended", label: "Deactivated", stat: "suspended" }, { key: "rejected", label: "Rejected" }, { key: "admins", label: "Super Admins" },
];
const STATE_LABEL: Record<State, string> = { active: "Active", unverified: "Awaiting e-mail", pending: "Awaiting approval", suspended: "Deactivated", rejected: "Rejected", deleted: "Deleted" };
const PLANS = [{ key: "free", label: "Free" }, { key: "personal", label: "Personal" }, { key: "family", label: "Family / Office" }, { key: "unlimited", label: "Unlimited (owner)" }];

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
const when = (value?: string | null) => value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—";
const ago = (value?: string | null) => {
  if (!value) return "Never";
  const mins = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (mins < 2) return "Just now"; if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60); if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24); return days < 30 ? `${days} d ago` : when(value);
};

type Dialog =
  | { kind: "deactivate"; user: AdminUser }
  | { kind: "reject"; user: AdminUser }
  | { kind: "plan"; user: AdminUser }
  | { kind: "temp"; user: AdminUser; password?: string; emailed?: boolean }
  | { kind: "approve"; user: AdminUser };

export default function AdminUsersPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [autoApprove, setAutoApprove] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [pageNo, setPageNo] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [menu, setMenu] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiFor, setAiFor] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const t = window.setTimeout(() => { setQuery(q.trim()); setPageNo(1); }, 300); return () => window.clearTimeout(t); }, [q]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 4500); return () => window.clearTimeout(t); }, [toast]);
  useEffect(() => {
    const close = (event: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenu(null); };
    document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: filter, sort, page: String(pageNo) }); if (query) params.set("q", query);
      const response = await fetch(`/api/admin/users?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Couldn’t load users.");
      setPage(data.users); setStats(data.stats); setWorkspaces(data.workspaces ?? []); setAutoApprove(data.auto_approve !== false); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn’t load users."); }
    finally { setLoading(false); }
  }, [filter, sort, pageNo, query]);
  useEffect(() => { void load(); }, [load]);

  async function act(user: AdminUser, action: string, body: Record<string, unknown> = {}) {
    setBusy(true); setMenu(null); setError("");
    try {
      const response = await fetch(`/api/admin/users/${user.id}/${action}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.errors ? Object.values(data.errors as Record<string, string[]>)[0]?.[0] : data.message ?? "That didn’t work. Please try again.");
      if (data.user) setPage(current => current ? { ...current, data: current.data.map(u => u.id === user.id ? data.user : u) } : current);
      if (action === "temp-password") setDialog({ kind: "temp", user, password: data.temporary_password, emailed: data.emailed });
      else { setDialog(null); setToast(data.message ?? "Done."); }
      void refreshStats();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "That didn’t work."); }
    finally { setBusy(false); }
  }
  async function refreshStats() {
    try { const r = await fetch(`/api/admin/users?status=all&page=1`, { cache: "no-store" }); const d = await r.json(); if (r.ok) setStats(d.stats); } catch { /* keep old numbers */ }
  }

  const cards: Array<{ label: string; value?: number; tone: string; filter?: string }> = [
    { label: "Total accounts", value: stats?.total, tone: "violet", filter: "all" },
    { label: "Active", value: stats?.active, tone: "green", filter: "active" },
    { label: "Awaiting e-mail", value: stats?.unverified, tone: "amber", filter: "unverified" },
    { label: "Awaiting approval", value: stats?.pending, tone: "blue", filter: "pending" },
    { label: "Deactivated", value: stats?.suspended, tone: "red", filter: "suspended" },
    { label: "New this week", value: stats?.new_this_week, tone: "grey" },
  ];

  return <section className="kb-admin">
    <header className="kb-admin-head">
      <div><p className="kb-admin-overline">Super Admin · Access control</p><h1>Users</h1><p>Every Kriyabot account. Accounts activate when the person verifies their e-mail, or when you verify them here.</p></div>
      <div className={`kb-admin-mode ${autoApprove ? "is-auto" : ""}`}><b>{autoApprove ? "Auto-approval is on" : "Manual approval"}</b><small>{autoApprove ? "Accounts are approved when the e-mail is verified." : "You approve each verified account."}</small></div>
    </header>

    <div className="kb-admin-stats">{cards.map(card => <button key={card.label} className={`kb-admin-stat tone-${card.tone} ${card.filter && card.filter === filter ? "is-on" : ""}`} onClick={() => { if (card.filter) { setFilter(card.filter); setPageNo(1); } }} disabled={!card.filter}>
      <b>{card.value ?? "—"}</b><span>{card.label}</span></button>)}</div>

    {error && <p className="kb-admin-alert" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss">✕</button></p>}

    <div className="kb-admin-card">
      <div className="kb-admin-toolbar">
        <div className="kb-admin-filters" role="tablist">{FILTERS.map(f => <button key={f.key} role="tab" aria-selected={filter === f.key} className={filter === f.key ? "is-on" : ""} onClick={() => { setFilter(f.key); setPageNo(1); }}>{f.label}{f.stat && stats ? <i>{stats[f.stat]}</i> : null}</button>)}</div>
        <div className="kb-admin-search">
          <input value={q} onChange={event => setQ(event.target.value)} placeholder="Search name, e-mail or mobile" aria-label="Search users" data-no-autocorrect />
          <select value={sort} onChange={event => { setSort(event.target.value); setPageNo(1); }} aria-label="Sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option><option value="last_login">Last sign-in</option></select>
        </div>
      </div>

      <div className="kb-admin-table-wrap"><table className="kb-admin-table">
        <thead><tr><th>User</th><th>Status</th><th>Plan</th><th>Workspace</th><th>Joined</th><th>Last sign-in</th><th><span className="visually-hidden">Actions</span></th></tr></thead>
        <tbody>
          {loading && !page ? [1, 2, 3, 4].map(i => <tr key={i} className="kb-admin-skel"><td colSpan={7}><span /><span /></td></tr>)
            : page?.data.map(user => <tr key={user.id} className={busy && dialog?.user.id === user.id ? "is-busy" : ""}>
              <td className="kb-admin-cell-user"><div className="kb-admin-user"><span className="kb-admin-avatar">{initials(user.name)}</span><span><b>{user.name}{user.is_super_admin && <em className="kb-admin-badge">Super Admin</em>}</b><small>{user.email}{user.phone ? ` · ${user.phone}` : ""}</small></span></div></td>
              <td data-label="Status"><span className={`kb-admin-state st-${user.state}`}>{STATE_LABEL[user.state]}</span>{user.state === "suspended" && user.suspended_reason && <small className="kb-admin-reason" title={user.suspended_reason}>{user.suspended_reason}</small>}</td>
              <td data-label="Plan"><span className={`kb-admin-plan pl-${user.plan}`}>{PLANS.find(p => p.key === user.plan)?.label ?? user.plan}</span>{user.ai_access && user.ai_access !== "default" && <span className={`kb-ai-pill acc-${user.ai_access}`}>{user.ai_access === "allowed" ? "AI allowed" : "AI blocked"}</span>}{user.ai_custom && <span className="kb-ai-pill acc-custom">AI limits</span>}</td>
              <td className="kb-admin-muted" data-label="Workspace">{user.workspace?.name ?? "—"}</td>
              <td className="kb-admin-muted" data-label="Joined">{when(user.created_at)}</td>
              <td className="kb-admin-muted" data-label="Last sign-in" title={user.last_login_ip ? `IP ${user.last_login_ip}` : undefined}>{ago(user.last_login_at)}</td>
              <td className="kb-admin-actions"><div className="kb-admin-act">
                {user.state === "pending" && <button className="kb-admin-quick ok" disabled={busy} onClick={() => workspaces.length > 1 ? setDialog({ kind: "approve", user }) : void act(user, "approve")}>Approve</button>}
                {user.state === "unverified" && <button className="kb-admin-quick" disabled={busy} onClick={() => void act(user, "verify")}>Verify & activate</button>}
                {user.state === "suspended" && <button className="kb-admin-quick ok" disabled={busy} onClick={() => void act(user, "activate")}>Activate</button>}
                <div className="kb-admin-menu" ref={menu === user.id ? menuRef : undefined}>
                  <button className="kb-admin-more" aria-label={`More actions for ${user.name}`} aria-expanded={menu === user.id} onClick={() => setMenu(menu === user.id ? null : user.id)}>⋯</button>
                  {menu === user.id && <div className="kb-admin-dropdown" role="menu">
                    {(user.state === "pending" || user.state === "rejected") && <button role="menuitem" onClick={() => workspaces.length > 1 ? setDialog({ kind: "approve", user }) : void act(user, "approve")}>✓ Approve account</button>}
                    {user.state === "pending" && <button role="menuitem" onClick={() => { setMenu(null); setDialog({ kind: "reject", user }); }}>✕ Reject registration</button>}
                    {user.state === "unverified" && <><button role="menuitem" onClick={() => void act(user, "verify")}>✓ Verify & activate account</button><button role="menuitem" onClick={() => void act(user, "resend-verification")}>✉ Resend verification code</button></>}
                    {user.state === "suspended" ? <button role="menuitem" onClick={() => void act(user, "activate")}>↺ Activate account</button>
                      : user.state !== "deleted" && <button role="menuitem" className="danger" onClick={() => { setMenu(null); setDialog({ kind: "deactivate", user }); }}>⊘ Deactivate account</button>}
                    <hr />
                    <button role="menuitem" onClick={() => void act(user, "send-reset")}>✉ E-mail a password reset code</button>
                    <button role="menuitem" onClick={() => { setMenu(null); setDialog({ kind: "temp", user }); }}>🔑 Set a temporary password</button>
                    <button role="menuitem" onClick={() => { setMenu(null); setDialog({ kind: "plan", user }); }}>★ Change plan</button>
                    <button role="menuitem" onClick={() => { setMenu(null); setAiFor(user.id); }}>✦ AI access & limits</button>
                    <button role="menuitem" onClick={() => void act(user, "logout-all")}>⇥ Sign out of all devices</button>
                  </div>}
                </div>
              </div></td>
            </tr>)}
        </tbody>
      </table></div>

      {!loading && page && !page.data.length && <div className="kb-admin-empty"><b>{query ? "No users match your search" : "No users here"}</b><small>{query ? "Try another name, e-mail or mobile number." : "Accounts in this group will appear here."}</small></div>}

      {page && page.total > 0 && <footer className="kb-admin-pager">
        <span>Showing {page.from}–{page.to} of {page.total}</span>
        <div><button disabled={page.current_page <= 1 || loading} onClick={() => setPageNo(p => p - 1)}>← Previous</button><button disabled={page.current_page >= page.last_page || loading} onClick={() => setPageNo(p => p + 1)}>Next →</button></div>
      </footer>}
    </div>

    {dialog && <div className="kb-admin-modal-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setDialog(null); }}>
      <div className="kb-admin-modal" role="dialog" aria-modal="true" aria-label="User action">
        <ModalBody dialog={dialog} busy={busy} workspaces={workspaces} onCancel={() => setDialog(null)} onAct={(action, body) => void act(dialog.user, action, body)} />
      </div>
    </div>}
    {aiFor && <AiLimitsDialog userId={aiFor} onClose={() => setAiFor(null)} onSaved={message => { setToast(message); void load(); }} />}
    {toast && <p className="kb-toast" role="status">{toast}</p>}
  </section>;
}

function ModalBody({ dialog, busy, workspaces, onCancel, onAct }: { dialog: Dialog; busy: boolean; workspaces: Workspace[]; onCancel: () => void; onAct: (action: string, body?: Record<string, unknown>) => void }) {
  const [reason, setReason] = useState("");
  const [plan, setPlan] = useState(dialog.user.plan);
  const [renews, setRenews] = useState("");
  const [emailUser, setEmailUser] = useState(false);
  const [workspace, setWorkspace] = useState(String(dialog.user.workspace?.id ?? ""));
  const [copied, setCopied] = useState(false);
  const who = <p className="kb-admin-modal-who"><b>{dialog.user.name}</b> · {dialog.user.email}</p>;
  const footer = (label: string, action: string, body?: Record<string, unknown>, danger = false, disabled = false) => <footer>
    <button className="kb-admin-btn" onClick={onCancel} disabled={busy}>Cancel</button>
    <button className={`kb-admin-btn ${danger ? "danger" : "primary"}`} disabled={busy || disabled} onClick={() => onAct(action, body)}>{busy ? "Working…" : label}</button>
  </footer>;

  if (dialog.kind === "deactivate") return <>
    <h2>Deactivate account?</h2>{who}
    <p>They’ll be signed out of every device and can’t sign in until you activate the account again. They’ll get an e-mail with your reason.</p>
    <label className="kb-admin-field"><span>Reason (shown to the user)</span><textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Payment overdue, or misuse reported" /></label>
    {footer("Deactivate", "deactivate", { reason: reason.trim() }, true, reason.trim().length < 3)}
  </>;
  if (dialog.kind === "reject") return <>
    <h2>Reject this registration?</h2>{who}
    <label className="kb-admin-field"><span>Reason (optional, for your records)</span><textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} /></label>
    {footer("Reject", "reject", { reason: reason.trim() || null }, true)}
  </>;
  if (dialog.kind === "approve") return <>
    <h2>Approve account</h2>{who}
    <label className="kb-admin-field"><span>Workspace</span><select value={workspace} onChange={e => setWorkspace(e.target.value)}>{workspaces.map(w => <option key={w.id} value={w.id}>{w.name}{w.id === dialog.user.workspace?.id ? " (their own)" : ""}</option>)}</select><small>Keep their own workspace, or add them to a team workspace.</small></label>
    {footer("Approve", "approve", workspace && Number(workspace) !== dialog.user.workspace?.id ? { workspace_id: Number(workspace) } : {})}
  </>;
  if (dialog.kind === "plan") return <>
    <h2>Change plan</h2>{who}
    <div className="kb-admin-plan-pick">{PLANS.map(p => <label key={p.key} className={plan === p.key ? "is-on" : ""}><input type="radio" name="plan" checked={plan === p.key} onChange={() => setPlan(p.key)} />{p.label}</label>)}</div>
    {(plan === "personal" || plan === "family") && <label className="kb-admin-field"><span>Paid until (optional)</span><input type="date" value={renews} onChange={e => setRenews(e.target.value)} /><small>Leave empty for one month from today.</small></label>}
    {footer("Save plan", "plan", { plan, ...(renews ? { renews_at: renews } : {}) }, false, plan === dialog.user.plan && !renews)}
  </>;
  // Temporary password
  if (dialog.password) return <>
    <h2>Temporary password set</h2>{who}
    <div className="kb-admin-secret"><code>{dialog.password}</code><button className="kb-admin-btn" onClick={() => { void navigator.clipboard?.writeText(dialog.password ?? ""); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button></div>
    <p>{dialog.emailed ? "It was also e-mailed to the user. " : ""}Share it securely. It’s shown only once — the user should change it after signing in.</p>
    <footer><span /><button className="kb-admin-btn primary" onClick={onCancel}>Done</button></footer>
  </>;
  return <>
    <h2>Set a temporary password?</h2>{who}
    <p>Kriyabot creates a strong temporary password and signs the user out of every device. Prefer <b>“E-mail a password reset code”</b> when the user can reach their inbox.</p>
    <label className="kb-admin-check"><input type="checkbox" checked={emailUser} onChange={e => setEmailUser(e.target.checked)} /> Also e-mail it to the user</label>
    {footer("Create password", "temp-password", { email_user: emailUser })}
  </>;
}
