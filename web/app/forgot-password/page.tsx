"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AuthShell, OtpInput, PasswordField, StrengthMeter, readParam, useCountdown } from "@/components/auth/AuthKit";
import { firstError, postAuth } from "@/lib/auth-fetch";

type Step = "email" | "code" | "password";

/**
 * Forgot password in three steps:
 *   1. e-mail  →  2. 6-digit code is checked  →  3. choose a new password (not one of the last 3).
 */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useCountdown(0);
  useEffect(() => { setEmail(readParam("email")); }, []);

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const result = await postAuth("/api/auth/forgot-password", { email: email.trim() });
    setBusy(false);
    setWait(Number(result.data.retry_after ?? 60));
    if (!result.ok && result.status !== 429) { setError(firstError(result.data, "We couldn’t send the code. Try again shortly.")); return; }
    if (result.status === 429) setError(firstError(result.data, "Please wait a moment before asking for another code."));
    else setNotice(`If an account exists for ${email.trim()}, a 6-digit code is on its way. Check Spam too.`);
    setCode(""); setStep("code");
  }

  async function checkCode(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true); setError("");
    const result = await postAuth("/api/auth/verify-reset-code", { email: email.trim(), code: value });
    setBusy(false);
    if (!result.ok) { setError(firstError(result.data, "That code didn’t work. Try again or request a new one.")); setCode(""); return; }
    setToken(String(result.data.reset_token ?? "")); setName(String(result.data.name ?? ""));
    setNotice(""); setStep("password");
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("password_confirmation")) { setError("The two passwords do not match."); return; }
    setBusy(true);
    const result = await postAuth("/api/auth/reset-password", { email: email.trim(), reset_token: token, password: form.get("password"), password_confirmation: form.get("password_confirmation") });
    setBusy(false);
    if (!result.ok) {
      if (result.data.code === "reset_expired") { setStep("email"); setToken(""); }
      setError(firstError(result.data, "Your password couldn’t be changed. Please try again."));
      return;
    }
    router.push(`/login?reset=1&email=${encodeURIComponent(email.trim())}`);
  }

  const titles: Record<Step, [string, ReactNode]> = {
    email: ["Forgot your password?", "Enter your e-mail and we’ll send you a 6-digit code."],
    code: ["Check your e-mail", <>Enter the 6-digit code we sent to <b>{email}</b>.</>],
    password: ["Choose a new password", <>{name ? `Hi ${name.split(" ")[0]}, ` : ""}your code is confirmed. Pick a password you haven’t used before.</>],
  };

  return <AuthShell title={titles[step][0]} subtitle={titles[step][1]} footer={<>Remembered it? <Link href="/login">Back to sign in</Link></>}>
    <ol className="kb-auth-steps" aria-label="Steps">{(["email", "code", "password"] as Step[]).map((s, i) => <li key={s} className={s === step ? "is-now" : (["email", "code", "password"].indexOf(step) > i ? "is-done" : "")}><span>{i + 1}</span>{["E-mail", "Code", "New password"][i]}</li>)}</ol>

    {step === "email" && <form className="kb-auth-form" onSubmit={sendCode}>
      <label className="kb-auth-field"><span>E-mail</span><input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
    </form>}

    {step === "code" && <form className="kb-auth-form" onSubmit={event => { event.preventDefault(); void checkCode(); }}>
      {notice && <p className="kb-auth-notice" role="status">{notice}</p>}
      <OtpInput value={code} onChange={setCode} onComplete={value => void checkCode(value)} disabled={busy} />
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify code"}</button>
      <div className="kb-auth-row">
        <button type="button" className="kb-auth-link" onClick={() => void sendCode()} disabled={wait > 0 || busy}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>
        <button type="button" className="kb-auth-link" onClick={() => { setStep("email"); setCode(""); setError(""); }}>Use a different e-mail</button>
      </div>
    </form>}

    {step === "password" && <form className="kb-auth-form" onSubmit={savePassword}>
      <PasswordField name="password" label="New password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} />
      <StrengthMeter value={password} />
      <PasswordField name="password_confirmation" label="Confirm new password" autoComplete="new-password" minLength={8} />
      <p className="kb-auth-hint">For your safety you can’t reuse any of your last 3 passwords. You’ll be signed out of all devices.</p>
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
    </form>}
  </AuthShell>;
}
