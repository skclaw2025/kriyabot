"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { getActiveTimezone } from "@/lib/datetime";

type Conflict = { title: string; source: string; starts_at: string; ends_at: string };

const DURATIONS = [{ value: 15, label: "15 minutes" }, { value: 30, label: "30 minutes" }, { value: 45, label: "45 minutes" }, { value: 60, label: "1 hour" }, { value: 90, label: "1½ hours" }, { value: 120, label: "2 hours" }, { value: 180, label: "3 hours" }];
const REMINDERS = [{ value: "", label: "Default (15 minutes before)" }, { value: "0", label: "At start time" }, { value: "5", label: "5 minutes before" }, { value: "10", label: "10 minutes before" }, { value: "30", label: "30 minutes before" }, { value: "60", label: "1 hour before" }, { value: "1440", label: "1 day before" }];

function addMinutes(date: string, time: string, minutes: number) {
  // Plain wall-clock arithmetic in the person's own day (the API reads bare times in their time zone).
  const [y, m, d] = date.split("-").map(Number); const [hh, mm] = time.split(":").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh, mm) + minutes * 60000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
}

function nextHalfHour() {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: getActiveTimezone() }));
  now.setMinutes(now.getMinutes() < 30 ? 30 : 60, 0, 0);
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** Book a meeting by hand: date, time, length, place and reminder. Warns before double-booking. */
export function MeetingDrawer({ day, onClose, onSaved }: { day: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [where, setWhere] = useState<"office" | "online" | "custom">("office");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<{ message: string; body: Record<string, unknown> } | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => { titleRef.current?.focus(); const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", onKey); return () => document.removeEventListener("keydown", onKey); }, [onClose]);

  async function send(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/backend/meetings", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({})) as { message?: string; conflicts?: Conflict[]; errors?: Record<string, string[]> };
      if (response.status === 409) { setConflict({ message: data.message ?? "This overlaps another meeting.", body }); return; }
      if (!response.ok) throw new Error(Object.values(data.errors ?? {})[0]?.[0] ?? data.message ?? "The meeting couldn’t be saved. Please try again.");
      onSaved(`Meeting “${String(body.title)}” saved${body.confirm_conflict ? " — it overlaps another meeting" : ""}. You’ll get a reminder.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The meeting couldn’t be saved."); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = String(form.get("date")); const time = String(form.get("time"));
    const minutes = Number(form.get("duration") || 60);
    const reminder = String(form.get("reminder") ?? "");
    const body: Record<string, unknown> = {
      title: String(form.get("title") ?? "").trim(),
      description: String(form.get("description") ?? "").trim() || null,
      attendee_name: String(form.get("attendee_name") ?? "").trim() || null,
      starts_at: `${date}T${time}`,
      ends_at: addMinutes(date, time, minutes),
      timezone: getActiveTimezone(),
      location_type: where,
      location_label: where === "online" ? "Online" : String(form.get("location_label") ?? "").trim() || null,
      online_url: where === "online" ? String(form.get("online_url") ?? "").trim() : null,
      ...(reminder === "" ? {} : { reminder_minutes: Number(reminder) }),
    };
    setConflict(null);
    void send(body);
  }

  return <div className="kb-drawer-layer" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="kb-drawer" role="dialog" aria-modal="true" aria-label="Schedule a meeting">
      <header className="kb-drawer-header">
        <div><p className="kb-overline">Schedule a meeting</p><p className="kb-drawer-due">Times are in your time zone ({getActiveTimezone() === "Asia/Kolkata" ? "India time" : getActiveTimezone()}).</p></div>
        <button type="button" className="kb-icon-button" aria-label="Close" onClick={onClose}>✕</button>
      </header>
      <form className="kb-drawer-body" onSubmit={submit}>
        <label className="kb-field kb-field-title"><span className="visually-hidden">Meeting title</span><input ref={titleRef} name="title" placeholder="Meeting title, e.g. Fee discussion with Mr Sharma" maxLength={240} required /></label>
        <div className="kb-field-grid">
          <label className="kb-field"><span>Date</span><input name="date" type="date" defaultValue={day} required /></label>
          <label className="kb-field"><span>Start time</span><input name="time" type="time" defaultValue={nextHalfHour()} required /></label>
          <label className="kb-field"><span>Length</span><select name="duration" defaultValue="60">{DURATIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></label>
          <label className="kb-field"><span>🔔 Remind me</span><select name="reminder" defaultValue="">{REMINDERS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        </div>
        <div className="kb-field"><span>Where</span>
          <div className="kb-segmented" role="radiogroup" aria-label="Meeting place">
            {([["office", "Office"], ["online", "Online"], ["custom", "Other place"]] as const).map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={where === value} className={where === value ? "is-active" : ""} onClick={() => setWhere(value)}>{label}</button>)}
          </div>
        </div>
        {where === "online"
          ? <label className="kb-field"><span>Meeting link</span><input name="online_url" type="url" placeholder="https://meet.google.com/… or Zoom / Teams link" required /></label>
          : <label className="kb-field"><span>{where === "office" ? "Office / room (optional)" : "Place"}</span><input name="location_label" placeholder={where === "office" ? "Office" : "e.g. Client office, Sector 44"} required={where === "custom"} maxLength={180} /></label>}
        <label className="kb-field"><span>With (optional)</span><input name="attendee_name" placeholder="Person or company" maxLength={180} /></label>
        <label className="kb-field"><span>Notes (optional)</span><textarea name="description" rows={3} placeholder="Agenda, documents to bring…" /></label>

        {conflict && <div className="kb-alert kb-alert-warn kb-conflict" role="alert">
          <p>⚠ {conflict.message}</p>
          <div><button type="button" className="kb-button kb-button-ghost kb-button-sm" onClick={() => setConflict(null)}>Pick another time</button><button type="button" className="kb-button kb-button-primary kb-button-sm" disabled={busy} onClick={() => void send({ ...conflict.body, confirm_conflict: true })}>Save anyway</button></div>
        </div>}
        {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}

        <footer className="kb-drawer-footer">
          <span />
          <div>
            <button type="button" className="kb-button kb-button-ghost" onClick={onClose}>Cancel</button>
            <button className="kb-button kb-button-primary" disabled={busy}>{busy ? "Saving…" : "Save meeting"}</button>
          </div>
        </footer>
      </form>
    </aside>
  </div>;
}
