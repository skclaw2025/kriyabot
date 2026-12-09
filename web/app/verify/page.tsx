"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { AuthShell, OtpInput, readParam, useCountdown } from "@/components/auth/AuthKit";
import { firstError, postAuth } from "@/lib/auth-fetch";

/** Enter the 6-digit code from the e-mail. A correct code verifies, approves and signs the person in. */
export default function VerifyPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useCountdown(0);

  useEffect(() => {
    const e = readParam("email"); setEmail(e); if (!e) setEditing(true);
    if (readParam("failed") === "1") setError("Your account is created, but we couldn’t send the code. Tap “Send a new code”.");
    else if (readParam("sent") === "1") { setNotice(`We’ve sent a 6-digit code to ${e}. It may take a minute — check Spam or Promotions too.`); setWait(Number(readParam("wait") || 60)); }
  }, [setWait]);

  async function verify(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true); setError("");
    const result = await postAuth("/api/auth/verify-code", { email, code: value });
    if (result.ok) { router.replace(result.data.is_admin ? "/admin" : "/app"); router.refresh(); return; }
    setBusy(false); setCode("");
    if (result.data.code === "approval_pending") { router.replace("/pending"); return; }
    if (result.data.code === "already_verified") { router.replace(`/login?verified=1&email=${encodeURIComponent(email)}`); return; }
    setError(firstError(result.data, "That code didn’t work. Try again."));
  }

  async function resend() {
    setError(""); setNotice("");
    const result = await postAuth("/api/auth/resend-code", { email, purpose: "verify" });
    setWait(Number(result.data.retry_after ?? 60));
    if (!result.ok) { setError(firstError(result.data, "We couldn’t send a new code. Try again shortly.")); return; }
    setNotice(`A new code is on its way to ${email}.`);
  }

  function changeEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!next) return;
    setEmail(next); setEditing(false); setCode(""); setError("");
    router.replace(`/verify?email=${encodeURIComponent(next)}`);
  }

  return <AuthShell title="Verify your e-mail" subtitle={editing ? <>Enter the e-mail you signed up with. Typed it wrong when signing up? <Link href="/register">Create the account again</Link>.</> : <>Enter the 6-digit code we sent to <b>{email}</b>.</>}
    footer={<>Already verified? <Link href="/login">Sign in</Link></>}>
    {editing ? <form className="kb-auth-form" onSubmit={changeEmail}>
      <label className="kb-auth-field"><span>E-mail</span><input name="email" type="email" required defaultValue={email} autoComplete="email" /></label>
      <button className="kb-auth-submit">Continue</button>
    </form> : <form className="kb-auth-form" onSubmit={event => { event.preventDefault(); void verify(); }}>
      {notice && <p className="kb-auth-notice" role="status">{notice}</p>}
      <OtpInput value={code} onChange={setCode} onComplete={value => void verify(value)} disabled={busy} />
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify and continue"}</button>
      <div className="kb-auth-row">
        <button type="button" className="kb-auth-link" onClick={() => void resend()} disabled={wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>
        <button type="button" className="kb-auth-link" onClick={() => setEditing(true)}>Wrong e-mail?</button>
      </div>
    </form>}
  </AuthShell>;
}
