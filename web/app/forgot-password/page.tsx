"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { AuthShell, OtpInput, PasswordField, StrengthMeter, readParam, useCountdown } from "@/components/auth/AuthKit";
import { firstError, postAuth } from "@/lib/auth-fetch";

/** Forgot password in two steps: e-mail → 6-digit code + new password. */
export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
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
    setStep("code");
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    if (code.length !== 6) { setError("Enter the 6-digit code from the e-mail."); return; }
    if (form.get("password") !== form.get("password_confirmation")) { setError("The two passwords do not match."); return; }
    setBusy(true);
    const result = await postAuth("/api/auth/reset-password", { email: email.trim(), code, password: form.get("password"), password_confirmation: form.get("password_confirmation") });
    setBusy(false);
    if (!result.ok) { setError(firstError(result.data, "That code didn’t work. Request a new one.")); setCode(""); return; }
    router.push(`/login?reset=1&email=${encodeURIComponent(email.trim())}`);
  }

  return <AuthShell title={step === "email" ? "Forgot your password?" : "Choose a new password"}
    subtitle={step === "email" ? "Enter your e-mail and we’ll send you a 6-digit code." : <>Enter the code sent to <b>{email}</b> and your new password.</>}
    footer={<>Remembered it? <Link href="/login">Back to sign in</Link></>}>
    {step === "email" ? <form className="kb-auth-form" onSubmit={sendCode}>
      <label className="kb-auth-field"><span>E-mail</span><input type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Sending…" : "Send code"}</button>
    </form> : <form className="kb-auth-form" onSubmit={reset}>
      {notice && <p className="kb-auth-notice" role="status">{notice}</p>}
      <div className="kb-auth-field"><span>6-digit code</span><OtpInput value={code} onChange={setCode} disabled={busy} /></div>
      <PasswordField name="password" label="New password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} />
      <StrengthMeter value={password} />
      <PasswordField name="password_confirmation" label="Confirm new password" autoComplete="new-password" minLength={8} />
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
      <div className="kb-auth-row">
        <button type="button" className="kb-auth-link" onClick={() => void sendCode()} disabled={wait > 0 || busy}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>
        <button type="button" className="kb-auth-link" onClick={() => { setStep("email"); setCode(""); setError(""); }}>Use a different e-mail</button>
      </div>
    </form>}
  </AuthShell>;
}
