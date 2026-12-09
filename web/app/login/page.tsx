"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { AuthShell, PasswordField, readParam } from "@/components/auth/AuthKit";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    setEmail(readParam("email"));
    if (readParam("verified") === "1") setNotice("Your e-mail is verified. Sign in to continue.");
    if (readParam("reset") === "1") setNotice("Your password was changed. Sign in with the new password.");
    if (readParam("deleted") === "1") setNotice("Your account and data have been deleted.");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const body = { email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? ""), remember };
    try {
      const result = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      const data = await result.json().catch(() => ({})) as { message?: string; code?: string; is_admin?: boolean; email?: string; retry_after?: number };
      if (result.ok) { router.push(data.is_admin ? "/admin" : "/app"); router.refresh(); return; }
      if (data.code === "email_unverified") { router.push(`/verify?email=${encodeURIComponent(data.email ?? body.email)}&sent=1${data.retry_after ? `&wait=${data.retry_after}` : ""}`); return; }
      setError(result.status === 429 ? "Too many sign-in attempts. Please wait a minute and try again." : data.message ?? "Unable to sign in right now. Please try again.");
    } catch {
      setError("Kriyabot could not be reached. Check your internet connection and try again.");
    } finally { setBusy(false); }
  }

  return <AuthShell title="Welcome back" subtitle="Sign in to your Kriyabot account." footer={<>New to Kriyabot? <Link href="/register">Create a free account</Link></>}>
    {notice && <p className="kb-auth-notice" role="status">{notice}</p>}
    <form className="kb-auth-form" onSubmit={submit}>
      <label className="kb-auth-field"><span>E-mail</span><input name="email" type="email" required autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></label>
      <PasswordField name="password" label="Password" autoComplete="current-password" />
      <div className="kb-auth-row">
        <label className="kb-auth-check"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Keep me signed in</label>
        <Link href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}>Forgot password?</Link>
      </div>
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  </AuthShell>;
}
