"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, KeyboardEvent, ReactNode } from "react";

/** Split-screen frame for every sign-in page: Kriyabot's promise on the left, the form on the right. */
export function AuthShell({ title, subtitle, children, footer, legal = true }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; legal?: boolean }) {
  return <main className="kb-auth" data-no-autocorrect>
    <aside className="kb-auth-brand" aria-hidden="true">
      <Link href="/" className="kb-auth-logo"><img src="/kriyabot-logo.png" alt="" /></Link>
      <div className="kb-auth-pitch">
        <h2>Your day, your money,<br />one assistant.</h2>
        <p>Kriyabot plans your tasks and meetings, reads your bills and keeps your accounts — in English or Hindi.</p>
        <ul>
          <li><span>✓</span><div><b>Tasks & reminders</b><small>Say it once — “Pay rent every 5th” — and never miss it.</small></div></li>
          <li><span>◷</span><div><b>Meetings without clashes</b><small>Syncs with Google, Outlook and your phone calendar.</small></div></li>
          <li><span>₹</span><div><b>Snap a bill, it’s recorded</b><small>Amount, date, bill no. and GST filled in for you.</small></div></li>
          <li><span>अ</span><div><b>Speaks your language</b><small>Type or talk in English, Hindi or Hinglish.</small></div></li>
        </ul>
      </div>
      <div className="kb-auth-trust"><span>🔒 Your data is never sold</span><span>DPDP-ready privacy controls</span><span>Made in India</span></div>
    </aside>
    <section className="kb-auth-main">
      <Link href="/" className="kb-auth-logo kb-auth-logo-mobile"><img src="/kriyabot-logo.png" alt="Kriyabot" /></Link>
      <div className="kb-auth-card">
        <h1>{title}</h1>
        {subtitle && <p className="kb-auth-sub">{subtitle}</p>}
        {children}
      </div>
      {footer && <div className="kb-auth-footer">{footer}</div>}
      {legal && <p className="kb-auth-legal">By continuing you agree to Kriyabot’s <LegalLink kind="terms" /> and <LegalLink kind="privacy" />.</p>}
    </section>
  </main>;
}

// Set NEXT_PUBLIC_TERMS_URL and NEXT_PUBLIC_PRIVACY_URL in Vercel once your legal pages are published.
const LEGAL = { terms: { url: process.env.NEXT_PUBLIC_TERMS_URL, label: "Terms" }, privacy: { url: process.env.NEXT_PUBLIC_PRIVACY_URL, label: "Privacy Policy" } };
export function LegalLink({ kind }: { kind: "terms" | "privacy" }) {
  const item = LEGAL[kind];
  return item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.label}</a> : <>{item.label}</>;
}

/** Password box with show/hide and a Caps Lock warning. */
export function PasswordField({ name, label, autoComplete, value, onChange, minLength }: { name: string; label: string; autoComplete: string; value?: string; onChange?: (value: string) => void; minLength?: number }) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const check = (event: KeyboardEvent<HTMLInputElement>) => setCaps(event.getModifierState?.("CapsLock") ?? false);
  return <label className="kb-auth-field">
    <span>{label}</span>
    <div className="kb-auth-password">
      <input name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} minLength={minLength} value={value} onChange={onChange ? event => onChange(event.target.value) : undefined} onKeyUp={check} onKeyDown={check} spellCheck={false} />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
    </div>
    {caps && <small className="kb-auth-caps">⇪ Caps Lock is on</small>}
  </label>;
}

export function passwordScore(value: string) {
  let score = 0;
  if (value.length >= 8) score++;
  if (value.length >= 12) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  return Math.min(4, score);
}

export function StrengthMeter({ value }: { value: string }) {
  if (!value) return <small className="kb-auth-hint">At least 8 characters, with letters and numbers.</small>;
  const score = passwordScore(value);
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong"];
  const meetsRule = value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
  return <div className={`kb-strength s-${score}`} aria-live="polite">
    <div className="kb-strength-bars">{[1, 2, 3, 4].map(i => <i key={i} className={i <= score ? "on" : ""} />)}</div>
    <small>{meetsRule ? labels[score] : "Use at least 8 characters with letters and numbers"}</small>
  </div>;
}

/** Six boxes for the e-mailed code. Typing moves along; pasting fills all six. */
export function OtpInput({ value, onChange, onComplete, disabled }: { value: string; onChange: (value: string) => void; onComplete?: (value: string) => void; disabled?: boolean }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  useEffect(() => { refs.current[0]?.focus(); }, []);
  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, 6);
    onChange(clean);
    if (clean.length === 6) onComplete?.(clean);
    refs.current[Math.min(clean.length, 5)]?.focus();
  };
  const onKey = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") { event.preventDefault(); const next = index < value.length ? value.slice(0, index) : value.slice(0, -1); onChange(next); refs.current[Math.max(0, next.length)]?.focus(); }
    if (event.key === "ArrowLeft") refs.current[Math.max(0, index - 1)]?.focus();
    if (event.key === "ArrowRight") refs.current[Math.min(5, index + 1)]?.focus();
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => { event.preventDefault(); set(event.clipboardData.getData("text")); };
  return <div className="kb-otp" role="group" aria-label="6-digit code">
    {Array.from({ length: 6 }, (_, i) => <input key={i} ref={el => { refs.current[i] = el; }} value={value[i] ?? ""} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={6} aria-label={`Digit ${i + 1}`} disabled={disabled}
      onChange={event => { const typed = event.target.value.replace(/\D/g, ""); if (!typed) return; set(value.slice(0, i) + typed + value.slice(i + typed.length)); }}
      onKeyDown={event => onKey(i, event)} onPaste={onPaste} onFocus={event => event.target.select()} />)}
  </div>;
}

/** Seconds left before another code can be requested. */
export function useCountdown(initial = 0) {
  const [left, setLeft] = useState(initial);
  useEffect(() => { if (left <= 0) return; const t = window.setTimeout(() => setLeft(l => l - 1), 1000); return () => window.clearTimeout(t); }, [left]);
  return [left, setLeft] as const;
}

export function readParam(name: string) {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get(name) ?? "";
}
