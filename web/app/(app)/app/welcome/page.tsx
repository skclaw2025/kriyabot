"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type AccountType = "household" | "office" | "personal";
const kinds: Array<{ value: AccountType; title: string; text: string; icon: string; heads: string }> = [
  { value: "household", title: "My home", text: "Family expenses, bills, school fees and daily plans", icon: "🏠", heads: "Groceries, Rent / EMI, Electricity, School & Fees, Medical…" },
  { value: "office", title: "My office or shop", text: "Office spends, sales, meetings and team tasks", icon: "🏢", heads: "Office rent, Salaries, Travel, Software, Sales, Service fees…" },
  { value: "personal", title: "Just me", text: "My own work, money and schedule", icon: "🙋", heads: "Food, Travel, Bills, Shopping, Salary, Freelance…" },
];
const consentItems = [
  { key: "ai_processing", title: "Use AI to understand what I type or say", text: "Your words are sent to Claude (Anthropic) to create tasks, meetings and entries. Not used to train AI models.", required: true },
  { key: "bill_scanning", title: "Read photos of my bills", text: "Bill images are read by Claude and stored privately in your account.", required: false },
  { key: "calendar_import", title: "Import my other calendars", text: "Only when you add an Outlook, Google or phone calendar link.", required: false },
  { key: "product_updates", title: "Send me tips and product updates", text: "Occasional e-mails. Turn off any time.", required: false },
];

export default function WelcomePage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<AccountType>("household");
  const [language, setLanguage] = useState<"en-IN" | "hi-IN">("en-IN");
  const [starterHeads, setStarterHeads] = useState(true);
  const [consents, setConsents] = useState<Record<string, boolean>>({ ai_processing: true, bill_scanning: true, calendar_import: true, product_updates: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function finish() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/backend/me/onboarding", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ account_type: kind, starter_heads: starterHeads, assistant_language: language, consents }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? "Setup couldn’t be saved. Please try again.");
      router.replace("/app?welcome=1"); router.refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Setup couldn’t be saved."); setBusy(false); }
  }

  const chosen = kinds.find(k => k.value === kind)!;
  return <main className="kb-welcome">
    <div className="kb-welcome-card">
      <header className="kb-welcome-head">
        <img src="/kriyabot-logo.png" alt="Kriyabot" />
        <ol className="kb-progress-dots" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map(i => <li key={i} className={i <= step ? "is-done" : ""} />)}</ol>
      </header>

      {step === 0 && <section>
        <h1>Namaste! Who is Kriyabot for?</h1>
        <p className="kb-welcome-lead">We’ll set up money heads and suggestions to match. You can change everything later.</p>
        <div className="kb-choice-grid">{kinds.map(k => <button key={k.value} className={`kb-choice ${kind === k.value ? "is-selected" : ""}`} onClick={() => setKind(k.value)} aria-pressed={kind === k.value}>
          <span className="kb-choice-icon" aria-hidden="true">{k.icon}</span><b>{k.title}</b><small>{k.text}</small></button>)}</div>
        <footer><span /><button className="kb-button kb-button-primary kb-button-lg" onClick={() => setStep(1)}>Continue</button></footer>
      </section>}

      {step === 1 && <section>
        <h1>How should Kriyabot talk to you?</h1>
        <p className="kb-welcome-lead">Speak or type in either language — this sets replies and the voice.</p>
        <div className="kb-segmented kb-segmented-lg" role="radiogroup" aria-label="Language">
          <button role="radio" aria-checked={language === "en-IN"} className={language === "en-IN" ? "is-active" : ""} onClick={() => setLanguage("en-IN")}>English</button>
          <button role="radio" aria-checked={language === "hi-IN"} className={language === "hi-IN" ? "is-active" : ""} onClick={() => setLanguage("hi-IN")}>हिन्दी</button>
        </div>
        <label className="kb-toggle-row">
          <input type="checkbox" checked={starterHeads} onChange={event => setStarterHeads(event.target.checked)} />
          <span><b>Add starter money heads</b><small>{chosen.heads}</small></span>
        </label>
        <div className="kb-welcome-tips">
          <p><b>Try saying</b></p>
          <ul><li>“Lunch 450 UPI”</li><li>“Meeting with Rahul tomorrow 4 pm”</li><li>“हर महीने 5 तारीख को किराया देना है”</li></ul>
        </div>
        <footer><button className="kb-button kb-button-ghost kb-button-lg" onClick={() => setStep(0)}>Back</button><button className="kb-button kb-button-primary kb-button-lg" onClick={() => setStep(2)}>Continue</button></footer>
      </section>}

      {step === 2 && <section>
        <h1>Your data, your choice</h1>
        <p className="kb-welcome-lead">Kriyabot never sends e-mail or WhatsApp messages without your tap, and never sells your data. You can change these in <b>Plan & privacy</b>.</p>
        <div className="kb-consents">{consentItems.map(item => <label key={item.key} className="kb-toggle-row">
          <input type="checkbox" checked={!!consents[item.key]} onChange={event => setConsents(current => ({ ...current, [item.key]: event.target.checked }))} />
          <span><b>{item.title}{item.required && <em> · needed for the assistant</em>}</b><small>{item.text}</small></span>
        </label>)}</div>
        {!consents.ai_processing && <p className="kb-alert kb-alert-warn">Without AI, you can still add tasks, meetings and entries by hand.</p>}
        {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
        <footer><button className="kb-button kb-button-ghost kb-button-lg" onClick={() => setStep(1)}>Back</button><button className="kb-button kb-button-primary kb-button-lg" onClick={() => void finish()} disabled={busy}>{busy ? "Setting up…" : "Start using Kriyabot"}</button></footer>
      </section>}
    </div>
  </main>;
}
