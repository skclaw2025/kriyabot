"use client";

import { useEffect, useState } from "react";
import { assistantVoiceOptions, cloudVoices, deviceFallbackFor, isCloudVoice, playCloudVoice, resolveAssistantVoice, sampleLine, stopCloudVoice, type AssistantStyle } from "@/lib/assistant-voice";

type Props = {
  name: string; person: string;
  voice: string; onVoice: (id: string) => void;
  style: AssistantStyle; onStyle: (s: AssistantStyle) => void;
  pace: number; onPace: (p: number) => void;
};

const STYLES: Array<{ id: AssistantStyle; label: string; hint: string }> = [
  { id: "english", label: "English", hint: "Indian English replies" },
  { id: "hindi", label: "हिन्दी", hint: "Hindi replies (Devanagari)" },
  { id: "hinglish", label: "Hinglish", hint: "“Aaj aapki 2 meetings hain”" },
];

/** Settings → Your AI assistant: pick a clear Indian voice (male/female), the language style and speed, and hear samples. */
const properFirst = (n: string) => { const w = (n || "").trim().split(/\s+/)[0] ?? ""; return w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : ""; };

export function AssistantVoicePicker({ name, person, voice, onVoice, style, onStyle, pace, onPace }: Props) {
  const [cloud, setCloud] = useState<{ available: boolean; reason?: string | null } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    void fetch("/api/backend/assistant/voices", { cache: "no-store" }).then(r => r.json()).then(d => setCloud({ available: !!d.cloud_available, reason: d.cloud_reason })).catch(() => setCloud({ available: false, reason: "Couldn’t check voice availability." }));
    return () => { stopCloudVoice(); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } };
  }, []);

  function deviceSample(id: string, text: string) {
    if (!("speechSynthesis" in window)) { setNote("Your browser can’t play voices."); setPlaying(null); return; }
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    const chosen = resolveAssistantVoice(deviceFallbackFor(id), voices);
    const u = new SpeechSynthesisUtterance(text);
    const hindi = style === "hindi" ? voices.find(v => v.lang.toLowerCase().startsWith("hi")) : undefined;
    u.voice = hindi ?? chosen.voice ?? null; u.lang = hindi ? "hi-IN" : chosen.lang; u.rate = chosen.rate * pace; u.pitch = chosen.pitch;
    u.onend = () => setPlaying(null); u.onerror = () => setPlaying(null);
    window.speechSynthesis.speak(u);
  }

  async function sample(id: string) {
    if (playing === id) { stopCloudVoice(); window.speechSynthesis?.cancel(); setPlaying(null); return; }
    setPlaying(id); setNote("");
    const text = sampleLine(style, name || "Cutie", properFirst(person));
    if (isCloudVoice(id)) {
      const result = await playCloudVoice(text, { voice: id, style, pace });
      if (result.played) { setPlaying(null); return; }
      setNote(`${result.reason ?? "Clear voice unavailable."} Playing the closest device voice instead.`);
    }
    deviceSample(id, text);
  }

  const group = (gender: "female" | "male") => cloudVoices.filter(v => v.gender === gender).map(v => (
    <div key={v.id} className={`kb-voice-card ${voice === v.id ? "is-on" : ""}`}>
      <button type="button" className="kb-voice-pick" onClick={() => onVoice(v.id)} aria-pressed={voice === v.id}>
        <span className={`kb-voice-avatar g-${v.gender}`}>{v.name[0]}</span>
        <span><b>{v.name}</b><small>{v.note}</small></span>
      </button>
      <button type="button" className="kb-voice-play" onClick={() => void sample(v.id)} aria-label={`Play ${v.name} sample`}>{playing === v.id ? "■" : "▶"}</button>
    </div>
  ));

  return <div className="kb-voice-picker profile-field-wide">
    <div className="kb-voice-row">
      <span className="kb-voice-label">Language</span>
      <div className="kb-voice-styles" role="radiogroup" aria-label="Assistant language">
        {STYLES.map(s => <button type="button" key={s.id} role="radio" aria-checked={style === s.id} className={style === s.id ? "is-on" : ""} onClick={() => onStyle(s.id)}><b>{s.label}</b><small>{s.hint}</small></button>)}
      </div>
    </div>
    {cloud && !cloud.available && <p className="kb-voice-note">{cloud.reason ?? "Clear voices aren’t available on your account."} The ▶ samples below use the closest voice on this device.</p>}
    <div className="kb-voice-groups">
      <div><span className="kb-voice-label">Female voices</span><div className="kb-voice-grid">{group("female")}</div></div>
      <div><span className="kb-voice-label">Male voices</span><div className="kb-voice-grid">{group("male")}</div></div>
    </div>
    <details className="kb-voice-device">
      <summary>Use a free device voice instead</summary>
      <div className="kb-voice-grid">{assistantVoiceOptions.map(o => <div key={o.id} className={`kb-voice-card ${voice === o.id ? "is-on" : ""}`}><button type="button" className="kb-voice-pick" onClick={() => onVoice(o.id)} aria-pressed={voice === o.id}><span className="kb-voice-avatar">◌</span><span><b>{o.label.replace("Indian English · ", "")}</b><small>Device voice · free</small></span></button><button type="button" className="kb-voice-play" onClick={() => void sample(o.id)} aria-label={`Play ${o.label}`}>{playing === o.id ? "■" : "▶"}</button></div>)}</div>
      <small>Device voices depend on your phone or computer and may not sound Indian.</small>
    </details>
    <div className="kb-voice-row">
      <span className="kb-voice-label">Speaking speed</span>
      <div className="kb-voice-speed"><span>Slower</span><input type="range" min={0.8} max={1.25} step={0.05} value={pace} onChange={e => onPace(Number(e.target.value))} aria-label="Speaking speed" /><span>Faster</span><b>{pace.toFixed(2)}×</b></div>
    </div>
    {note && <p className="kb-voice-note" role="status">{note}</p>}
  </div>;
}
