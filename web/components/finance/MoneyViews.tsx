"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Head, PAYMENT_METHODS, paymentLabel } from "@/components/finance/types";
import { formatINR } from "@/lib/image";
import { formatDate } from "@/lib/datetime";

type Line = { tone: "info" | "good" | "warn" | "bad"; text: string };
type HeadRow = { head_id: number | null; name: string; total: number; prev_total: number; entries: number; change_pct: number | null; budget: number | null; used_pct: number | null };
export type Bill = {
  id: number; name: string; party?: string | null; amount: number | null; head_id?: number | null; head?: { id: number; name: string } | null;
  payment_method?: string | null; frequency: "monthly" | "quarterly" | "half_yearly" | "yearly"; due_day: number; next_due_date: string;
  remind_days_before: number; active: boolean; last_paid_on?: string | null; notes?: string | null; days_left: number; state: "overdue" | "today" | "soon" | "later";
};
type Insights = {
  month: string; is_current: boolean; income: number; expense: number; balance: number; prev: { month: string; income: number; expense: number };
  daily_average: number; projected_expense: number | null; by_head: HeadRow[]; top_payees: Array<{ name: string; total: number; count: number }>;
  by_method: Array<{ method: string; total: number }>; biggest: { id: number; party?: string | null; amount: number; date?: string | null; head?: string | null } | null;
  budget_total: number | null; bills: Bill[]; lines: Line[];
};
type Budget = { id: number; head_id: number | null; name: string; amount: number; spent: number; used_pct: number };

const FREQ: Record<Bill["frequency"], string> = { monthly: "Every month", quarterly: "Every 3 months", half_yearly: "Every 6 months", yearly: "Every year" };
const monthName = (ym: string) => new Intl.DateTimeFormat("en-IN", { month: "long" }).format(new Date(`${ym}-15T12:00:00`));
const json = async (r: Response | null) => (r && r.status !== 204 ? await r.json().catch(() => ({})) : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const errorText = (d: Record<string, any>, fallback: string) => d.message ?? (d.errors ? Object.values(d.errors).flat().join(" ") : fallback); // eslint-disable-line @typescript-eslint/no-explicit-any
export const dueLabel = (b: Pick<Bill, "days_left" | "next_due_date">) => b.days_left < 0 ? `Overdue by ${-b.days_left} day${b.days_left === -1 ? "" : "s"}` : b.days_left === 0 ? "Due today" : b.days_left === 1 ? "Due tomorrow" : b.days_left <= 7 ? `Due in ${b.days_left} days` : `Due ${formatDate(b.next_due_date, "", { year: false })}`;

// ===================================================================== Insights

export function InsightsView({ month, onOpenHead, onOpenEntry, onBills }: { month: string; onOpenHead: (headId: number | null) => void; onOpenEntry: (id: number) => void; onBills: () => void }) {
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true; setData(null); setError("");
    void fetch(`/api/backend/finance/insights?month=${month}`, { cache: "no-store" }).then(async r => { const d = await json(r); if (!live) return; if (!r.ok) setError(errorText(d, "Insights couldn’t be loaded.")); else setData(d as Insights); }).catch(() => live && setError("Kriyabot couldn’t be reached."));
    return () => { live = false; };
  }, [month]);
  if (error) return <p className="kb-alert kb-alert-error" role="alert">{error}</p>;
  if (!data) return <div className="kb-skeleton" style={{ height: 320 }} />;
  const change = data.prev.expense > 0 ? Math.round((data.expense - data.prev.expense) / data.prev.expense * 100) : null;
  const max = Math.max(1, ...data.by_head.map(h => Math.max(h.total, h.budget ?? 0)));
  const methodTotal = data.by_method.reduce((s, m) => s + m.total, 0) || 1;
  return <div className="kb-insights">
    <section className="kb-card kb-insight-summary">
      <header className="kb-card-header"><h2>Where your money went in {monthName(data.month)}</h2></header>
      <ul className="kb-insight-lines">{data.lines.map((l, i) => <li key={i} className={`tone-${l.tone}`}>{l.text}</li>)}</ul>
    </section>
    <section className="kb-stats kb-insight-stats">
      <div className="kb-stat"><span>Spent</span><b className="tone-expense">{formatINR(data.expense)}</b>{change !== null && <small className={change > 0 ? "tone-expense" : "tone-income"}>{change > 0 ? "▲" : change < 0 ? "▼" : "•"} {Math.abs(change)}% vs {monthName(data.prev.month)}</small>}</div>
      <div className="kb-stat"><span>Received</span><b className="tone-income">{formatINR(data.income)}</b></div>
      <div className="kb-stat"><span>Daily average</span><b>{formatINR(Math.round(data.daily_average), { decimals: false })}</b>{data.projected_expense !== null && <small>On track for {formatINR(Math.round(data.projected_expense), { decimals: false })}</small>}</div>
      <div className="kb-stat"><span>{data.budget_total ? "Budget left" : "Balance"}</span><b className={(data.budget_total ? data.budget_total - data.expense : data.balance) < 0 ? "tone-expense" : ""}>{formatINR(data.budget_total ? data.budget_total - data.expense : data.balance)}</b>{data.budget_total && <small>of {formatINR(data.budget_total, { decimals: false })} budget</small>}</div>
    </section>
    <div className="kb-finance-grid">
      <section className="kb-card">
        <header className="kb-card-header"><h2>By category</h2><small className="kb-muted">vs {monthName(data.prev.month)}</small></header>
        {data.by_head.length ? <ul className="kb-insight-heads">{data.by_head.map(h => <li key={h.head_id ?? "none"}><button onClick={() => onOpenHead(h.head_id)}>
          <span className="kb-bar-label"><b>{h.name}</b><span>{formatINR(h.total, { decimals: false })}{h.change_pct !== null && h.change_pct !== 0 && h.total > 0 && <small className={h.change_pct > 0 ? "tone-expense" : "tone-income"}> {h.change_pct > 0 ? "▲" : "▼"}{Math.abs(h.change_pct)}%</small>}</span></span>
          <span className={`kb-progress kb-progress-expense ${h.used_pct !== null && h.used_pct >= 100 ? "is-over" : ""}`}><span style={{ width: `${Math.round(h.total / max * 100)}%` }} />{h.budget && <i className="kb-budget-mark" style={{ left: `${Math.min(100, Math.round(h.budget / max * 100))}%` }} title={`Budget ${formatINR(h.budget, { decimals: false })}`} />}</span>
          {h.budget && <small className={`kb-budget-note ${h.used_pct !== null && h.used_pct >= 100 ? "tone-expense" : ""}`}>{h.used_pct}% of {formatINR(h.budget, { decimals: false })} budget</small>}
        </button></li>)}</ul> : <p className="kb-empty-inline">No spending recorded in {monthName(data.month)}.</p>}
      </section>
      <aside className="kb-stack">
        <section className="kb-card">
          <header className="kb-card-header"><h2>Bills coming up</h2><button className="kb-link-button" onClick={onBills}>Manage →</button></header>
          {data.bills.length ? <ul className="kb-mini-bills">{data.bills.slice(0, 5).map(b => <li key={b.id} className={`state-${b.state}`}><span><b>{b.name}</b><small>{dueLabel(b)}</small></span><b>{b.amount !== null ? formatINR(b.amount, { decimals: false }) : "—"}</b></li>)}</ul>
            : <p className="kb-empty-inline">No bills due in the next 30 days. <button className="kb-link-button" onClick={onBills}>Add rent, EMI or electricity →</button></p>}
        </section>
        <section className="kb-card">
          <header className="kb-card-header"><h2>Top payees</h2></header>
          {data.top_payees.length ? <ul className="kb-mini-totals">{data.top_payees.map(p => <li key={p.name}><span>{p.name}<small className="kb-muted"> · {p.count}×</small></span><b>{formatINR(p.total, { decimals: false })}</b></li>)}</ul> : <p className="kb-empty-inline">Add the shop or person when you record expenses to see this.</p>}
          {data.biggest && <button className="kb-insight-biggest" onClick={() => onOpenEntry(data.biggest!.id)}><small>Biggest single expense</small><b>{formatINR(data.biggest.amount, { decimals: false })}</b><span>{data.biggest.party || "Expense"}{data.biggest.date ? ` · ${formatDate(data.biggest.date, "", { year: false })}` : ""}</span></button>}
        </section>
        {data.by_method.length > 0 && <section className="kb-card">
          <header className="kb-card-header"><h2>How you paid</h2></header>
          <div className="kb-method-bar">{data.by_method.map(m => <span key={m.method} className={`pm-${m.method}`} style={{ width: `${m.total / methodTotal * 100}%` }} title={`${paymentLabel(m.method) || "Other"}: ${formatINR(m.total)}`} />)}</div>
          <ul className="kb-method-legend">{data.by_method.map(m => <li key={m.method}><i className={`pm-${m.method}`} />{paymentLabel(m.method) || "Other"} <b>{Math.round(m.total / methodTotal * 100)}%</b></li>)}</ul>
        </section>}
      </aside>
    </div>
  </div>;
}

// ===================================================================== Bills & EMIs

const emptyBill = { name: "", party: "", amount: "", head_id: "", payment_method: "", frequency: "monthly" as Bill["frequency"], due_day: "", remind_days_before: "3", notes: "" };

export function BillsView({ heads, onEntryAdded }: { heads: Head[]; onEntryAdded: () => void }) {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Bill | "new" | null>(null);
  const [paying, setPaying] = useState<Bill | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/backend/finance/bills", { cache: "no-store" }).catch(() => null); const d = await json(r);
    if (!r?.ok) { setError(errorText(d, "Bills couldn’t be loaded.")); setBills([]); return; }
    setBills(d.bills ?? []); setError("");
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!notice) return; const t = window.setTimeout(() => setNotice(""), 4000); return () => window.clearTimeout(t); }, [notice]);

  async function act(bill: Bill, action: "skip" | "pause" | "resume" | "delete") {
    if (action === "delete" && !window.confirm(`Delete “${bill.name}”? Past payments stay in your expenses.`)) return;
    setBusy(bill.id);
    const r = action === "delete" ? await fetch(`/api/backend/finance/bills/${bill.id}`, { method: "DELETE" }).catch(() => null)
      : action === "skip" ? await fetch(`/api/backend/finance/bills/${bill.id}/skip`, { method: "POST" }).catch(() => null)
      : await fetch(`/api/backend/finance/bills/${bill.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: action === "resume" }) }).catch(() => null);
    const d = await json(r); setBusy(null);
    if (!r?.ok) { setError(errorText(d, "That didn’t work.")); return; }
    setNotice(action === "skip" ? "Skipped to the next due date." : action === "delete" ? "Bill deleted." : action === "pause" ? "Reminders paused." : "Reminders back on.");
    void load();
  }

  const active = (bills ?? []).filter(b => b.active);
  const paused = (bills ?? []).filter(b => !b.active);
  const dueSoon = active.filter(b => b.days_left <= 7);
  const monthly = active.reduce((s, b) => s + (b.amount ?? 0) / ({ monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 }[b.frequency]), 0);
  return <div className="kb-bills">
    <header className="kb-bills-head">
      <div><h2>Bills & EMIs</h2><p className="kb-muted">Rent, EMIs, electricity, school fees… Kriyabot reminds you before each due date. “Mark paid” adds the expense for you.</p></div>
      <button className="kb-button kb-button-primary" onClick={() => setEditing("new")}>＋ Add bill</button>
    </header>
    {notice && <p className="kb-toast" role="status">{notice}</p>}
    {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
    {bills && bills.length > 0 && <section className="kb-stats">
      <div className="kb-stat"><span>Due in 7 days</span><b className={dueSoon.length ? "tone-expense" : ""}>{dueSoon.length}</b><small>{formatINR(dueSoon.reduce((s, b) => s + (b.amount ?? 0), 0), { decimals: false })}</small></div>
      <div className="kb-stat"><span>Overdue</span><b className={active.some(b => b.days_left < 0) ? "tone-expense" : ""}>{active.filter(b => b.days_left < 0).length}</b></div>
      <div className="kb-stat"><span>Fixed costs / month</span><b>{formatINR(monthly, { decimals: false })}</b><small>{active.length} active</small></div>
    </section>}
    {bills === null ? <div className="kb-skeleton" style={{ height: 200 }} /> : !bills.length ? <div className="kb-card kb-empty">
      <b>No bills yet</b><p>Add the payments that repeat — house rent, loan EMI, electricity, mobile recharge, school fees, insurance. You’ll get a reminder before each one.</p>
      <div className="kb-chip-row">{["House rent", "Home loan EMI", "Electricity", "Mobile recharge", "School fees", "Insurance premium"].map(n => <button key={n} className="kb-chip-button" onClick={() => setEditing({ ...newBillFrom(n) })}>＋ {n}</button>)}</div>
    </div> : <section className="kb-card kb-bill-list">
      {[...active, ...paused].map(b => <article key={b.id} className={`kb-bill state-${b.active ? b.state : "paused"}`}>
        <div className="kb-bill-date"><b>{new Date(`${b.next_due_date}T12:00:00`).getDate()}</b><small>{new Intl.DateTimeFormat("en-IN", { month: "short" }).format(new Date(`${b.next_due_date}T12:00:00`))}</small></div>
        <div className="kb-bill-main">
          <b>{b.name}</b>
          <small>{b.active ? dueLabel(b) : "Paused"} · {FREQ[b.frequency]}{b.head ? ` · ${b.head.name}` : ""}{b.payment_method ? ` · ${paymentLabel(b.payment_method)}` : ""}{b.last_paid_on ? ` · Last paid ${formatDate(b.last_paid_on, "", { year: false })}` : ""}</small>
        </div>
        <b className="kb-bill-amount">{b.amount !== null ? formatINR(b.amount, { decimals: false }) : <small>Varies</small>}</b>
        <div className="kb-bill-actions">
          {b.active && <button className="kb-button kb-button-primary kb-button-sm" disabled={busy === b.id} onClick={() => setPaying(b)}>✓ Mark paid</button>}
          {b.active && <button className="kb-link-button" disabled={busy === b.id} onClick={() => void act(b, "skip")} title="Not paying this time — move to the next due date">Skip</button>}
          <button className="kb-link-button" onClick={() => setEditing(b)}>Edit</button>
          <button className="kb-link-button" disabled={busy === b.id} onClick={() => void act(b, b.active ? "pause" : "resume")}>{b.active ? "Pause" : "Resume"}</button>
          <button className="kb-link-button is-danger" disabled={busy === b.id} onClick={() => void act(b, "delete")}>Delete</button>
        </div>
      </article>)}
    </section>}
    {editing && <BillDialog bill={editing === "new" ? null : editing} heads={heads} onClose={() => setEditing(null)} onSaved={m => { setEditing(null); setNotice(m); void load(); }} />}
    {paying && <PayDialog bill={paying} onClose={() => setPaying(null)} onPaid={m => { setPaying(null); setNotice(m); void load(); onEntryAdded(); }} />}
  </div>;
}

function newBillFrom(name: string): Bill {
  const lower = name.toLowerCase();
  return { id: 0, name, amount: null, frequency: lower.includes("insurance") ? "yearly" : lower.includes("school") ? "quarterly" : "monthly", due_day: lower.includes("rent") ? 5 : lower.includes("emi") ? 5 : 10, next_due_date: "", remind_days_before: 3, active: true, days_left: 0, state: "later" };
}

function BillDialog({ bill, heads, onClose, onSaved }: { bill: Bill | null; heads: Head[]; onClose: () => void; onSaved: (message: string) => void }) {
  const isNew = !bill || bill.id === 0;
  const [f, setF] = useState(() => bill ? { name: bill.name, party: bill.party ?? "", amount: bill.amount !== null ? String(bill.amount) : "", head_id: bill.head_id ? String(bill.head_id) : guessHead(bill.name, heads), payment_method: bill.payment_method ?? "", frequency: bill.frequency, due_day: bill.due_day ? String(bill.due_day) : "", remind_days_before: String(bill.remind_days_before ?? 3), notes: bill.notes ?? "" } : emptyBill);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof emptyBill, v: string) => setF(c => ({ ...c, [k]: v }));
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const body = { name: f.name.trim(), party: f.party.trim() || null, amount: f.amount.trim() === "" ? null : Number(f.amount), head_id: f.head_id ? Number(f.head_id) : null, payment_method: f.payment_method || null, frequency: f.frequency, due_day: Number(f.due_day), remind_days_before: Number(f.remind_days_before), notes: f.notes.trim() || null };
    const r = await fetch(isNew ? "/api/backend/finance/bills" : `/api/backend/finance/bills/${bill!.id}`, { method: isNew ? "POST" : "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await json(r); setBusy(false);
    if (!r?.ok) { setError(errorText(d, "Couldn’t save the bill.")); return; }
    onSaved(isNew ? `“${body.name}” added. Next due ${formatDate(d.next_due_date, "", { year: false })}.` : "Bill updated.");
  }
  return <div className="kb-dialog-layer" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <form className="kb-dialog kb-card" role="dialog" aria-modal="true" aria-label={isNew ? "Add bill" : "Edit bill"} onSubmit={e => void save(e)}>
      <header className="kb-card-header"><h2>{isNew ? "Add a bill or EMI" : "Edit bill"}</h2><button type="button" className="kb-icon-button" onClick={onClose} aria-label="Close">✕</button></header>
      {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
      <label className="kb-field"><span>Name</span><input className="kb-input" value={f.name} onChange={e => set("name", e.target.value)} placeholder="e.g. House rent, Car loan EMI" required maxLength={120} autoFocus /></label>
      <div className="kb-field-row">
        <label className="kb-field"><span>Amount (₹)</span><input className="kb-input" inputMode="decimal" value={f.amount} onChange={e => set("amount", e.target.value.replace(/[^\d.]/g, ""))} placeholder="Leave empty if it varies" /></label>
        <label className="kb-field"><span>Due on day</span><input className="kb-input" inputMode="numeric" value={f.due_day} onChange={e => set("due_day", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="1–31" required /></label>
      </div>
      <div className="kb-field-row">
        <label className="kb-field"><span>Repeats</span><select className="kb-input" value={f.frequency} onChange={e => set("frequency", e.target.value)}>{Object.entries(FREQ).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label className="kb-field"><span>Remind me</span><select className="kb-input" value={f.remind_days_before} onChange={e => set("remind_days_before", e.target.value)}>{[0, 1, 2, 3, 5, 7].map(n => <option key={n} value={n}>{n === 0 ? "On the day" : `${n} day${n > 1 ? "s" : ""} before`}</option>)}</select></label>
      </div>
      <div className="kb-field-row">
        <label className="kb-field"><span>Head</span><select className="kb-input" value={f.head_id} onChange={e => set("head_id", e.target.value)}><option value="">— None —</option>{heads.filter(h => h.type === "expense").map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <label className="kb-field"><span>Usually paid by</span><select className="kb-input" value={f.payment_method} onChange={e => set("payment_method", e.target.value)}><option value="">—</option>{PAYMENT_METHODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      </div>
      <label className="kb-field"><span>Paid to (optional)</span><input className="kb-input" value={f.party} onChange={e => set("party", e.target.value)} placeholder="e.g. Mr. Sharma (landlord), HDFC Bank" maxLength={180} /></label>
      <footer className="kb-dialog-actions"><button type="button" className="kb-button kb-button-ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="kb-button kb-button-primary" disabled={busy || !f.name.trim() || !f.due_day}>{busy ? "Saving…" : isNew ? "Add bill" : "Save"}</button></footer>
    </form>
  </div>;
}

function guessHead(name: string, heads: Head[]): string {
  const n = name.toLowerCase();
  const words = n.includes("rent") ? ["rent"] : n.includes("emi") || n.includes("loan") ? ["emi", "loan"] : n.includes("electric") ? ["electric", "power"] : n.includes("mobile") || n.includes("recharge") ? ["mobile", "phone", "recharge"] : n.includes("school") ? ["school", "education", "fee"] : n.includes("insurance") ? ["insurance"] : [];
  return String(heads.find(h => h.type === "expense" && words.some(w => h.name.toLowerCase().includes(w)))?.id ?? "");
}

function PayDialog({ bill, onClose, onPaid }: { bill: Bill; onClose: () => void; onPaid: (message: string) => void }) {
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const [amount, setAmount] = useState(bill.amount !== null ? String(bill.amount) : "");
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState(bill.payment_method ?? "upi");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pay(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const r = await fetch(`/api/backend/finance/bills/${bill.id}/paid`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ amount: Number(amount), paid_on: paidOn, payment_method: method || null }) }).catch(() => null);
    const d = await json(r); setBusy(false);
    if (!r?.ok) { setError(errorText(d, "Couldn’t mark it paid.")); return; }
    onPaid(`${bill.name} marked paid — ${formatINR(Number(amount))} added to expenses. Next due ${formatDate(d.bill?.next_due_date, "", { year: false })}.`);
  }
  return <div className="kb-dialog-layer" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <form className="kb-dialog kb-card" role="dialog" aria-modal="true" aria-label="Mark paid" onSubmit={e => void pay(e)}>
      <header className="kb-card-header"><h2>Mark “{bill.name}” paid</h2><button type="button" className="kb-icon-button" onClick={onClose} aria-label="Close">✕</button></header>
      <p className="kb-muted">This adds the expense to your ledger and moves the bill to its next due date.</p>
      {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
      <div className="kb-field-row">
        <label className="kb-field"><span>Amount paid (₹)</span><input className="kb-input" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} required autoFocus /></label>
        <label className="kb-field"><span>Paid on</span><input className="kb-input" type="date" value={paidOn} max={today} onChange={e => setPaidOn(e.target.value)} required /></label>
      </div>
      <label className="kb-field"><span>Paid by</span><select className="kb-input" value={method} onChange={e => setMethod(e.target.value)}>{PAYMENT_METHODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
      <footer className="kb-dialog-actions"><button type="button" className="kb-button kb-button-ghost" onClick={onClose} disabled={busy}>Cancel</button><button className="kb-button kb-button-primary" disabled={busy || !(Number(amount) > 0)}>{busy ? "Saving…" : "✓ Mark paid"}</button></footer>
    </form>
  </div>;
}

// ===================================================================== Budgets

export function BudgetsView({ heads }: { heads: Head[] }) {
  const [budgets, setBudgets] = useState<Budget[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const apply = (list: Budget[]) => { setBudgets(list); setValues(Object.fromEntries(list.map(b => [String(b.head_id ?? "all"), String(b.amount)]))); };
  useEffect(() => { void fetch("/api/backend/finance/budgets", { cache: "no-store" }).then(async r => { const d = await json(r); if (!r.ok) { setError(errorText(d, "Budgets couldn’t be loaded.")); setBudgets([]); return; } apply(d.budgets ?? []); }).catch(() => setError("Kriyabot couldn’t be reached.")); }, []);
  useEffect(() => { if (!notice) return; const t = window.setTimeout(() => setNotice(""), 3500); return () => window.clearTimeout(t); }, [notice]);
  const expenseHeads = heads.filter(h => h.type === "expense");
  const status = (key: string) => budgets?.find(b => String(b.head_id ?? "all") === key);
  async function save() {
    setBusy(true); setError("");
    const rows = [{ head_id: null as number | null, key: "all" }, ...expenseHeads.map(h => ({ head_id: h.id, key: String(h.id) }))]
      .filter(r => values[r.key] !== undefined).map(r => ({ head_id: r.head_id, amount: values[r.key].trim() === "" ? null : Number(values[r.key]) }));
    const r = await fetch("/api/backend/finance/budgets", { method: "PUT", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ budgets: rows }) }).catch(() => null);
    const d = await json(r); setBusy(false);
    if (!r?.ok) { setError(errorText(d, "Couldn’t save budgets.")); return; }
    apply(d.budgets ?? []); setNotice("Budgets saved. You’ll get an alert at 80% and 100%.");
  }
  const row = (key: string, name: string, hint?: string) => {
    const s = status(key);
    return <li key={key} className={`kb-budget-row ${s && s.used_pct >= 100 ? "is-over" : s && s.used_pct >= 80 ? "is-warn" : ""}`}>
      <span className="kb-budget-name"><b>{name}</b>{hint && <small>{hint}</small>}</span>
      <span className="kb-budget-input"><span>₹</span><input inputMode="numeric" value={values[key] ?? ""} placeholder="No limit" onChange={e => setValues(v => ({ ...v, [key]: e.target.value.replace(/\D/g, "") }))} aria-label={`Monthly budget for ${name}`} /></span>
      <span className="kb-budget-used">{s ? <><span className="kb-progress kb-progress-expense"><span style={{ width: `${Math.min(100, s.used_pct)}%` }} /></span><small>{formatINR(s.spent, { decimals: false })} spent · {s.used_pct}%</small></> : <small className="kb-muted">—</small>}</span>
    </li>;
  };
  return <div className="kb-budgets">
    <header className="kb-bills-head">
      <div><h2>Monthly budgets</h2><p className="kb-muted">Set a limit for the whole month and for any head. Kriyabot warns you at 80% and again if you cross it.</p></div>
      <button className="kb-button kb-button-primary" disabled={busy || budgets === null} onClick={() => void save()}>{busy ? "Saving…" : "Save budgets"}</button>
    </header>
    {notice && <p className="kb-toast" role="status">{notice}</p>}
    {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
    {budgets === null ? <div className="kb-skeleton" style={{ height: 240 }} /> : <section className="kb-card">
      <ul className="kb-budget-list">
        {row("all", "All spending", "Everything you spend this month")}
        {expenseHeads.map(h => row(String(h.id), h.name))}
      </ul>
      {!expenseHeads.length && <p className="kb-empty-inline">Create expense heads (Groceries, Fuel, Rent…) on the Ledger tab to budget each one.</p>}
    </section>}
  </div>;
}
