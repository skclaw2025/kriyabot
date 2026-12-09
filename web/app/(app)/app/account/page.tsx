"use client";

import { useCallback, useEffect, useState } from "react";
import type React from "react";
import { formatDate } from "@/lib/datetime";

type Plan = { key: string; label: string; price_month: number; price_year: number; ai_per_day: number | null; scans_per_month: number | null; searches_per_month: number | null; members: number };
type Usage = { plan: Plan; renews_at?: string | null; used: { ai_today: number; scans_month: number; searches_month: number; cost_month_usd: number; cost_month_inr: number }; plans: Plan[]; ai_blocked_reason?: string | null };
type Consents = { purposes: string[]; consents: Record<string, { granted: boolean; at: string }>; updated_at?: string | null };

const consentText: Record<string, { title: string; text: string }> = {
  ai_processing: { title: "Use AI to understand what I type or say", text: "Sent to Claude (Anthropic) to create tasks, meetings and entries. Not used to train AI models." },
  bill_scanning: { title: "Read photos of my bills", text: "Images are read by Claude and kept privately in your account." },
  calendar_import: { title: "Import my other calendars", text: "Outlook, Google or phone calendar links you add." },
  sms_reading: { title: "Read bank & UPI SMS (Android app)", text: "Coming with the Android app. Parsed on your phone; raw SMS never leave it." },
  whatsapp: { title: "Reminders on WhatsApp", text: "Coming soon. Messages are only sent to your own number." },
  product_updates: { title: "Tips and product updates", text: "Occasional e-mails." },
};

// Set these in Vercel → Environment Variables. Shown on the page and used for upgrade requests.
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com";
const PRIVACY_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_EMAIL || SUPPORT_EMAIL;

const limit = (value: number | null, unit: string) => value === null ? `Unlimited ${unit}` : `${value} ${unit}`;

function Meter({ label, used, max, hint }: { label: string; used: number; max: number | null; hint: string }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return <div className="kb-meter">
    <div><b>{label}</b><span>{max === null ? `${used} used` : `${used} of ${max}`}</span></div>
    <div className="kb-meter-track" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={max ?? used} aria-label={label}><i style={{ width: `${max === null ? 8 : pct}%` }} className={pct >= 90 ? "is-high" : ""} /></div>
    <small>{hint}</small>
  </div>;
}

export default function AccountPage() {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [consents, setConsents] = useState<Consents | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [yearly, setYearly] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmWord, setConfirmWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [planError, setPlanError] = useState("");

  const load = useCallback(async () => {
    try {
      const [u, c] = await Promise.all([fetch("/api/backend/me/plan", { cache: "no-store" }), fetch("/api/backend/me/consents", { cache: "no-store" })]);
      const [uData, cData] = await Promise.all([u.json().catch(() => ({})), c.json().catch(() => ({}))]);
      if (u.ok) { setUsage(uData); setPlanError(""); } else setPlanError("Your plan and usage couldn’t be loaded right now. Your privacy settings below still work.");
      if (c.ok) setConsents(cData);
    } catch { setPlanError("Kriyabot couldn’t be reached. Check your connection and refresh."); }
    finally { setLoaded(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function setConsent(key: string, granted: boolean) {
    setConsents(current => current ? { ...current, consents: { ...current.consents, [key]: { granted, at: new Date().toISOString() } } } : current);
    const response = await fetch("/api/backend/me/consents", { method: "PUT", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ consents: { [key]: granted } }) });
    if (!response.ok) { setError("Your choice couldn’t be saved. Please try again."); void load(); } else setNotice("Saved.");
  }

  async function deleteAccount() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/backend/me", { method: "DELETE", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ password, confirm: confirmWord }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.errors?.password?.[0] ?? data.message ?? "Your account couldn’t be deleted.");
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
      window.location.href = "/login?deleted=1";
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your account couldn’t be deleted."); setBusy(false); }
  }

  if (!loaded) return <div className="kb-page"><div className="kb-skeleton" style={{ height: 240 }} /></div>;
  const plan = usage?.plan;
  return <div className="kb-page kb-account">
    <header className="kb-page-header"><div><h1>Plan & privacy</h1><p>Your AI allowance, your plan, and full control over your data.</p></div></header>
    {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
    {notice && <p className="kb-toast" role="status" onAnimationEnd={() => setNotice("")}>{notice}</p>}

    {planError && <p className="kb-alert kb-alert-warn" role="status">{planError}</p>}
    {usage && plan && <>
    <section className="kb-card kb-plan-now">
      <div className="kb-plan-badge"><span>Current plan</span><b>{plan.label}</b>{usage.renews_at && <small>Renews {formatDate(usage.renews_at)}</small>}</div>
      <div className="kb-meters">
        {usage.ai_blocked_reason && <p className="kb-alert kb-alert-error" role="status">{usage.ai_blocked_reason}</p>}
        <Meter label="Assistant requests today" used={usage.used.ai_today} max={plan.ai_per_day} hint="Typing or speaking to Kriyabot. Resets at midnight." />
        <Meter label="Bills scanned this month" used={usage.used.scans_month} max={plan.scans_per_month} hint="You can always add entries by hand." />
        <Meter label="Web answers this month" used={usage.used.searches_month} max={plan.searches_per_month} hint="Questions that need live information (prices, news, weather)." />
      </div>
    </section>

    <section>
      <div className="kb-section-head"><h2>Plans</h2>
        <div className="kb-segmented" role="radiogroup" aria-label="Billing period"><button role="radio" aria-checked={!yearly} className={!yearly ? "is-active" : ""} onClick={() => setYearly(false)}>Monthly</button><button role="radio" aria-checked={yearly} className={yearly ? "is-active" : ""} onClick={() => setYearly(true)}>Yearly · save up to 27%</button></div>
      </div>
      <div className="kb-plan-grid">{usage.plans.map(p => <article key={p.key} className={`kb-card kb-plan ${p.key === plan.key ? "is-current" : ""} ${p.key === "personal" ? "is-featured" : ""}`}>
        {p.key === "personal" && <span className="kb-plan-ribbon">Most popular</span>}
        <h3>{p.label}</h3>
        <p className="kb-plan-price">{p.price_month === 0 ? "₹0" : yearly ? `₹${p.price_year.toLocaleString("en-IN")}` : `₹${p.price_month}`}<small>{p.price_month === 0 ? " forever" : yearly ? " / year" : " / month"}</small></p>
        {p.price_month > 0 && yearly && <p className="kb-plan-sub">That’s ₹{Math.round(p.price_year / 12)} a month, incl. GST</p>}
        <ul>
          <li>{limit(p.ai_per_day, `assistant requests a day${p.members > 1 ? " each" : ""}`)}</li>
          <li>{limit(p.scans_per_month, `bill scans a month${p.members > 1 ? " each" : ""}`)}</li>
          <li>{limit(p.searches_per_month, `web answers a month${p.members > 1 ? " each" : ""}`)}</li>
          <li>{p.members > 1 ? `Up to ${p.members} people, shared books` : "Tasks, calendar sync, clash alerts"}</li>
          {p.key !== "free" && <li>WhatsApp reminders (coming soon)</li>}
        </ul>
        {p.key === plan.key ? <button className="kb-button kb-button-ghost" disabled>Your plan</button>
          : p.price_month === 0 ? <span className="kb-hint">Always available</span>
          : <a className="kb-button kb-button-primary" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Upgrade to ${p.label}`)}`}>Upgrade</a>}
      </article>)}</div>
      <p className="kb-hint">Online payment by UPI AutoPay and cards is being set up. Until then, Upgrade sends us an e-mail and we’ll switch your plan.</p>
    </section>

    </>}

    <section className="kb-card">
      <h2>Privacy choices</h2>
      <p className="kb-muted">You decide what Kriyabot may do. Changes apply straight away{consents?.updated_at ? ` · last changed ${formatDate(consents.updated_at)}` : ""}.</p>
      <div className="kb-consents">{(consents?.purposes ?? Object.keys(consentText)).map(key => <label key={key} className="kb-toggle-row">
        <input type="checkbox" checked={consents?.consents?.[key]?.granted ?? (key !== "product_updates")} onChange={event => void setConsent(key, event.target.checked)} disabled={key === "sms_reading" || key === "whatsapp"} />
        <span><b>{consentText[key]?.title ?? key}</b><small>{consentText[key]?.text}</small></span>
      </label>)}</div>
    </section>

    <PasswordCard onDone={message => setNotice(message)} />

    <section className="kb-card kb-data-actions">
      <div><h2>Your data</h2><p className="kb-muted">Download everything Kriyabot keeps about you, or delete your account. Bill images stay private to your account and are erased with it.</p></div>
      <div className="kb-data-buttons">
        <a className="kb-button kb-button-ghost" href="/api/backend/me/export" download>⬇ Download my data</a>
        <a className="kb-button kb-button-ghost" href="/api/backend/finance/export" download>⬇ Money ledger (CSV)</a>
        <button className="kb-button kb-button-danger" onClick={() => setDeleting(true)}>Delete my account</button>
      </div>
      {deleting && <div className="kb-delete-box">
        <p><b>This permanently erases your tasks, meetings, money entries, bill images and settings.</b> It can’t be undone. Download your data first if you need it.</p>
        <label className="kb-field"><span>Your password</span><input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label>
        <label className="kb-field"><span>Type DELETE to confirm</span><input value={confirmWord} onChange={event => setConfirmWord(event.target.value)} /></label>
        <div className="kb-data-buttons"><button className="kb-button kb-button-ghost" onClick={() => setDeleting(false)}>Cancel</button><button className="kb-button kb-button-danger" disabled={busy || confirmWord !== "DELETE" || !password} onClick={() => void deleteAccount()}>{busy ? "Deleting…" : "Delete forever"}</button></div>
      </div>}
      <p className="kb-hint">Questions or a complaint about your data? Write to our grievance officer at {PRIVACY_EMAIL}.</p>
    </section>
  </div>;
}

/** Change password while signed in. The server refuses any of the last 3 passwords. */
function PasswordCard({ onDone }: { onDone: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    if (form.get("password") !== form.get("password_confirmation")) { setError("The two new passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/backend/me/password", { method: "PUT", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ current_password: form.get("current_password"), password: form.get("password"), password_confirmation: form.get("password_confirmation"), logout_others: form.get("logout_others") === "on" }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.errors ? Object.values(data.errors as Record<string, string[]>).flat()[0] : data.message ?? "Your password couldn’t be changed.");
      formEl.reset(); setOpen(false); onDone("Password changed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Your password couldn’t be changed."); }
    finally { setBusy(false); }
  }
  return <section className="kb-card kb-password-card">
    <div className="kb-password-head"><div><h2>Password</h2><p className="kb-muted">Change your password. You can’t reuse any of your last 3 passwords.</p></div>
      {!open && <button className="kb-button kb-button-ghost" onClick={() => setOpen(true)}>Change password</button>}</div>
    {open && <form className="kb-password-form" onSubmit={save} data-no-autocorrect>
      <label className="kb-field"><span>Current password</span><input name="current_password" type={show ? "text" : "password"} autoComplete="current-password" required /></label>
      <label className="kb-field"><span>New password</span><input name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required /><small className="kb-hint">At least 8 characters, with letters and numbers.</small></label>
      <label className="kb-field"><span>Confirm new password</span><input name="password_confirmation" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required /></label>
      <div className="kb-password-opts"><label className="kb-check-inline"><input type="checkbox" checked={show} onChange={event => setShow(event.target.checked)} /> Show passwords</label><label className="kb-check-inline"><input type="checkbox" name="logout_others" defaultChecked /> Sign out my other devices</label></div>
      {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
      <div className="kb-data-buttons"><button type="button" className="kb-button kb-button-ghost" onClick={() => { setOpen(false); setError(""); }}>Cancel</button><button className="kb-button kb-button-primary" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button></div>
    </form>}
  </section>;
}
