"use client";

import { useEffect, useState } from "react";

type Rules = Record<string, unknown> & { morning_briefing?: boolean; briefing_hour?: number; evening_briefing?: boolean; evening_hour?: number };
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? "am" : "pm"}`;

/** Morning check-in and evening wrap-up: on/off and the time each one arrives. Saved on its own. */
export function BriefingSettings() {
  const [rules, setRules] = useState<Rules | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    void fetch("/api/backend/me", { cache: "no-store" }).then(r => r.json()).then(d => setRules((d?.preferences?.notification_rules as Rules) ?? {})).catch(() => setRules({}));
  }, []);
  if (!rules) return null;
  const morningOn = rules.morning_briefing !== false, eveningOn = rules.evening_briefing !== false;
  const morning = Number(rules.briefing_hour ?? 8), evening = Number(rules.evening_hour ?? 20);
  const set = (patch: Rules) => { setRules(r => ({ ...(r ?? {}), ...patch })); setNote(""); };
  async function save() {
    setBusy(true); setNote("");
    const r = await fetch("/api/backend/me", { method: "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ preferences: { notification_rules: rules } }) }).catch(() => null);
    setBusy(false); setNote(r?.ok ? "Saved." : "Couldn’t save. Please try again.");
  }
  return <div className="kb-briefing-settings">
    <h3>Daily briefings</h3>
    <p>A short summary of your day — tasks, meetings, money and bills — as a notification (and e-mail if that’s on). Tap ▶ Listen on Home to hear it.</p>
    <div className="kb-briefing-row">
      <label className="kb-briefing-toggle"><input type="checkbox" checked={morningOn} onChange={e => set({ morning_briefing: e.target.checked })} /><span><b>Morning check-in</b><small>Today’s plan, bills due, budget warnings</small></span></label>
      <select className="kb-input" value={morning} disabled={!morningOn} onChange={e => set({ briefing_hour: Number(e.target.value) })} aria-label="Morning check-in time">{[6, 7, 8, 9, 10, 11].map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}</select>
    </div>
    <div className="kb-briefing-row">
      <label className="kb-briefing-toggle"><input type="checkbox" checked={eveningOn} onChange={e => set({ evening_briefing: e.target.checked })} /><span><b>Evening wrap-up</b><small>What got done, money logged, tomorrow’s first meeting</small></span></label>
      <select className="kb-input" value={evening} disabled={!eveningOn} onChange={e => set({ evening_hour: Number(e.target.value) })} aria-label="Evening wrap-up time">{[17, 18, 19, 20, 21, 22].map(h => <option key={h} value={h}>{hourLabel(h)}</option>)}</select>
    </div>
    <div className="kb-briefing-save"><button type="button" className="button-secondary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save briefing times"}</button>{note && <small role="status">{note}</small>}</div>
  </div>;
}
