"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { AuthShell, LegalLink, PasswordField, StrengthMeter } from "@/components/auth/AuthKit";
import { firstError, postAuth } from "@/lib/auth-fetch";

export default function RegisterPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    const body: Record<string, unknown> = Object.fromEntries(form);
    if (body.password !== body.password_confirmation) { setError("The two passwords do not match."); return; }
    if (!form.get("accept_terms")) { setError("Please accept the Terms and Privacy Policy to continue."); return; }
    body.accept_terms = true;
    body.email = String(body.email ?? "").trim();
    // Save the person's real timezone so reminders and "tomorrow at 4pm" resolve correctly.
    body.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    body.locale = navigator.language?.toLowerCase().startsWith("hi") ? "hi" : "en";
    setBusy(true);
    const result = await postAuth("/api/auth/register", body);
    setBusy(false);
    if (!result.ok) { setError(firstError(result.data, "Please check your details and try again.")); return; }
    const wait = Number(result.data.retry_after ?? 60);
    router.push(`/verify?email=${encodeURIComponent(String(body.email))}${result.data.code_sent === false ? "&failed=1" : `&sent=1&wait=${wait}`}`);
  }

  return <AuthShell legal={false} title="Create your account" subtitle="Free to start. Takes less than a minute." footer={<>Already have an account? <Link href="/login">Sign in</Link></>}>
    <form className="kb-auth-form" onSubmit={submit}>
      <label className="kb-auth-field"><span>Full name</span><input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Your name" /></label>
      <label className="kb-auth-field"><span>E-mail</span><input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /><small className="kb-auth-hint">We’ll send a 6-digit code to verify it.</small></label>
      <label className="kb-auth-field"><span>Mobile <em>(optional)</em></span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" /></label>
      <PasswordField name="password" label="Password" autoComplete="new-password" minLength={8} value={password} onChange={setPassword} />
      <StrengthMeter value={password} />
      <PasswordField name="password_confirmation" label="Confirm password" autoComplete="new-password" minLength={8} />
      <label className="kb-auth-check kb-auth-terms"><input type="checkbox" name="accept_terms" value="1" required /> <span>I agree to Kriyabot’s <LegalLink kind="terms" /> and <LegalLink kind="privacy" />.</span></label>
      {error && <p className="kb-auth-error" role="alert">{error}</p>}
      <button className="kb-auth-submit" disabled={busy}>{busy ? "Creating your account…" : "Create account"}</button>
    </form>
  </AuthShell>;
}
