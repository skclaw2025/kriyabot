"use client";
import { dayKey } from "@/lib/datetime";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { deviceFallbackFor, isCloudVoice, playCloudVoice, resolveAssistantVoice, stopCloudVoice, type AssistantStyle, type AssistantVoiceId } from "@/lib/assistant-voice";

type AgendaItem = { id: string; title: string; kind: string; phase?: string; start?: string; start_at?: string; detail?: string; status?: string; overdue?: boolean };
type Undo = { type: "task_reopen" | "meeting_restore" | "bill_unpay" | "delete_task" | "delete_meeting" | "delete_entry"; id: number; status?: string; entry_id?: number; due?: string };
type ReplyItem = { kind: string; id: number | string; title: string; time?: string | null; overdue?: boolean; url?: string };
type ChatMessage = { role: "user" | "assistant"; content: string; sources?: Array<{ url: string; title: string }>; link?: { href: string; label: string }; undo?: Undo; undone?: boolean; items?: ReplyItem[] };
type BrainPending = { intent: "complete_task" | "cancel_meeting" | "bill_paid"; ids: number[] };
type BrainReply = { pending?: BrainPending; kind: "answer" | "draft" | "none" | "undo"; text?: string; link?: { href: string; label: string }; items?: ReplyItem[]; undo?: Undo; expects_reply?: boolean; draft?: AssistantDraft; question?: boolean };
type Timer = { id: number; label: string; ends: number };

/** Short, friendly sounds for wake / done, made with Web Audio (no files to load). */
function chime(kind: "wake" | "done" | "error" | "timer") {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx(); const notes = kind === "wake" ? [660, 880] : kind === "done" ? [880, 660] : kind === "timer" ? [880, 880, 880, 1046] : [330, 262];
    notes.forEach((freq, i) => {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = "sine"; o.frequency.value = freq;
      const t = ctx.currentTime + i * (kind === "timer" ? 0.28 : 0.11);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.22);
    });
    window.setTimeout(() => void ctx.close(), 1600);
  } catch { /* audio blocked */ }
}

/** Does this sentence start with (or contain) the wake word? Tolerates how speech engines spell names. */
export function findWakeWord(heard: string, name: string): { index: number; length: number } | null {
  const text = heard.toLocaleLowerCase().replace(/[.,!?]/g, " ");
  const base = name.trim().toLocaleLowerCase();
  const names = new Set([base, "kriyabot", "kriya bot", "kriya"]);
  if (base === "cutie") ["qt", "cuti", "kuti", "kyuti", "cute", "cutey", "q t", "kyu ti"].forEach(n => names.add(n));
  if (base.split(/\s+/).length > 1) names.add(base.split(/\s+/)[0]);
  const words = text.split(/\s+/).filter(Boolean);
  for (const n of names) {
    if (!n) continue;
    const re = new RegExp(`(?:^|\\s)(?:(?:hey|hi|hello|ok|okay|oye|suno|sun)\\s+)?${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`);
    const m = re.exec(text);
    if (m) return { index: m.index, length: m[0].length };
  }
  // one-letter slip for longer names ("kirtika" ≈ "kritika")
  if (base.length >= 5) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i]; if (Math.abs(w.length - base.length) > 1) continue;
      let d = 0; const a = w, b = base; const dp = Array.from({ length: a.length + 1 }, (_, x) => [x, ...Array(b.length).fill(0)]);
      for (let y = 1; y <= b.length; y++) dp[0][y] = y;
      for (let x = 1; x <= a.length; x++) for (let y = 1; y <= b.length; y++) dp[x][y] = Math.min(dp[x - 1][y] + 1, dp[x][y - 1] + 1, dp[x - 1][y - 1] + (a[x - 1] === b[y - 1] ? 0 : 1));
      d = dp[a.length][b.length];
      if (d <= 1) { const index = text.indexOf(w); return { index, length: w.length }; }
    }
  }
  return null;
}

/** Local commands that must work instantly, even offline: stop, timers. */
export function localCommand(text: string): { type: "stop" } | { type: "timer"; seconds: number; label: string } | { type: "cancel_timers" } | null {
  const t = text.toLocaleLowerCase().trim().replace(/[.!?]+$/, "");
  if (/^(stop|bas|chup|ruko|ruk jao|band karo|shut up|quiet|enough|cancel|nevermind|never mind|rehne do|chhodo|thik hai bas)$/.test(t)) return { type: "stop" };
  if (/\b(cancel|stop|band)\b.*\btimer\b|\btimer\b.*\b(cancel|stop|band|hatao)\b/.test(t)) return { type: "cancel_timers" };
  const m = /(\d+(?:\.\d+)?|ek|do|teen|char|paanch|das|bees|aadha|aadhe|half an?|an?)\s*(second|seconds|sec|secs|minute|minutes|min|mins|minat|ghanta|ghante|hour|hours|hr|hrs)\b/.exec(t);
  if (/\b(timer|alarm|countdown)\b/.test(t) && m) {
    const words: Record<string, number> = { ek: 1, do: 2, teen: 3, char: 4, paanch: 5, das: 10, bees: 20, aadha: 0.5, aadhe: 0.5, "half a": 0.5, "half an": 0.5, a: 1, an: 1 };
    const n = /^\d/.test(m[1]) ? Number(m[1]) : words[m[1]] ?? 1;
    const unit = m[2].startsWith("s") ? 1 : m[2].startsWith("m") ? 60 : 3600;
    const seconds = Math.round(n * unit);
    if (seconds > 0 && seconds <= 24 * 3600) return { type: "timer", seconds, label: `${n} ${m[2].startsWith("s") ? "second" : m[2].startsWith("m") ? "minute" : "hour"}${n === 1 ? "" : "s"}` };
  }
  return null;
}
type AssistantDraft = { kind: "task" | "meeting" | "finance" | "clarification"; finance_type?: "income" | "expense" | null; amount?: number | null; entry_date?: string | null; party?: string | null; payment_method?: string | null; head_id?: number | null; head_name?: string | null; suggested_head?: string | null; title?: string; description?: string | null; project_name?: string | null; priority?: string; due_at?: string | null; starts_at?: string | null; ends_at?: string | null; attendee_name?: string | null; reminder_minutes?: number | null; location_type?: string | null; location_label?: string | null; online_url?: string | null; saved_place_id?: number | null; clarification?: string | null; reply?: string | null };
type ProjectOption = { id: number; name: string };
type PlaceOption = { id: number; name: string };
type Props = { userName: string; initialAssistantName?: string; initialAssistantLanguage?: "en-IN" | "hi-IN" };
type SpeechApi = EventTarget & { lang: string; interimResults: boolean; continuous?: boolean; onresult: ((event: { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string; isFinal?: boolean }>> }) => void) | null; onerror: ((event?: { error?: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };
type SpeechWindow = Window & { SpeechRecognition?: new () => SpeechApi; webkitSpeechRecognition?: new () => SpeechApi };

function isPlannerCommand(text: string) {
  const action = /\b(?:add|create|schedule|set(?:\s+up)?|remind|save|write\s+down|note\s+down|record|plan|book|assign)\b/i.test(text)
    || /(?:जोड़|बनाओ|शेड्यूल|रिमाइंडर|याद दिला|लिख लो|नोट कर|नोट लिख)/u.test(text);
  const item = /\b(?:task|to[- ]?do|meeting|appointment|reminder|deadline|event|note|project)\b/i.test(text)
    || /(?:काम|कार्य|मीटिंग|बैठक|नोट|कार्यक्रम|अपॉइंटमेंट)/u.test(text);
  return (action && item) || /^(?:remind me|note (?:this|down)|write this down)\b/i.test(text.trim());
}

const firstName = (n: string) => { const w = (n || "").trim().split(/\s+/)[0] ?? ""; return w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : "there"; };

function greetingFor(zone: string, language: "en-IN" | "hi-IN") {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  if (language === "hi-IN") {
    if (hour >= 5 && hour < 12) return "सुप्रभात";
    if (hour >= 12 && hour < 17) return "नमस्कार";
    if (hour >= 17 && hour < 21) return "शुभ संध्या";
    return "शुभ रात्रि";
  }
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";
  return "Good night";
}

function friendlyTime(value: string | undefined, zone: string) {
  if (!value) return "All day";
  const date = new Date(value);
  return !value.includes("T") || Number.isNaN(date.getTime()) ? "All day" : new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(date);
}

export function AssistantCorner({ userName, initialAssistantName, initialAssistantLanguage }: Props) {
  // Opens by itself once per browser session (Home only); after that it stays where the person left it.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      // Only on Home and only on wide screens, so it never covers the calendar, tasks or money pages.
      if (window.location.pathname === "/app" && !sessionStorage.getItem("kriyabot:assistant-auto-opened")) {
        sessionStorage.setItem("kriyabot:assistant-auto-opened", "1");
        if (window.matchMedia("(min-width: 1280px)").matches) setOpen(true);
      }
    } catch { /* storage blocked: stay closed */ }
  }, []);
  const [portalReady, setPortalReady] = useState(false);
  const [assistantName, setAssistantName] = useState(initialAssistantName || "Kriyabot Assistant");
  const [inputLanguage, setInputLanguage] = useState<"en-IN" | "hi-IN">(initialAssistantLanguage || "en-IN");
  const voiceRef = useRef<AssistantVoiceId | string>("india_female_warm");
  const styleRef = useRef<AssistantStyle>("english");
  const paceRef = useRef(1);
  const [timezone, setTimezone] = useState("UTC");
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [agendaLoading, setAgendaLoading] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [places, setPlaces] = useState<PlaceOption[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceMode, setVoiceMode] = useState<"off" | "wake" | "command">("off");
  const [voiceText, setVoiceText] = useState("");
  const chatEnd = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechApi | null>(null);
  const microphoneRef = useRef<MediaStream | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const voiceBufferRef = useRef("");
  const voiceModeRef = useRef<"off" | "wake" | "command">("off");
  const voiceReplyRef = useRef(false);
  const wakeSessionRef = useRef(false);
  const pendingClashRef = useRef<{ title: string; body: Record<string, unknown> } | null>(null);
  const pendingVoiceCommandRef = useRef("");
  const wakeGreetingRef = useRef(false);
  const [wakeEnabled, setWakeEnabled] = useState(false);
  const wakeEnabledRef = useRef(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceStage, setVoiceStage] = useState<"listening" | "thinking" | "speaking">("listening");
  const [timers, setTimers] = useState<Timer[]>([]);
  const [, setTick] = useState(0);
  const lastUndoRef = useRef<{ undo: Undo; index: number } | null>(null);
  const followUpRef = useRef(false);
  const brainPendingRef = useRef<BrainPending | null>(null);

  useEffect(() => { setPortalReady(true); }, []);

  useEffect(() => () => {
    if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
    recognitionRef.current?.stop();
    microphoneRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const contextResponse = await fetch("/api/backend/assistant/context", { cache: "no-store" });
        const context = await contextResponse.json();
        if (!contextResponse.ok) throw new Error(context.message ?? "Could not load your assistant.");
        if (!alive) return;
        const zone = context.timezone || "UTC";
        const language: "en-IN" | "hi-IN" = context.assistant_language || initialAssistantLanguage || "en-IN";
        const name = context.assistant_name || "Kriyabot Assistant";
        voiceRef.current = context.assistant_voice || "india_female_warm"; styleRef.current = context.assistant_style || "english"; paceRef.current = Number(context.assistant_voice_pace) || 1;
        setTimezone(zone); setAssistantName(name); setInputLanguage(language);
        setProjects(context.projects ?? []); setPlaces(context.places ?? []);
        const planned = (context.today_schedule ?? []).filter((item: AgendaItem) => item.phase !== "completed");
        if (!alive) return;
        setAgenda(planned);
        const meetingCount = planned.filter((item: AgendaItem) => item.kind === "meeting").length;
        const otherCount = planned.length - meetingCount;
        const scheduleSummary = language === "hi-IN"
          ? planned.length ? `${meetingCount ? `आज आपकी ${meetingCount} मीटिंग${meetingCount === 1 ? "" : "ें"}` : "आज आपकी कोई मीटिंग तय नहीं है"}${otherCount ? ` और ${otherCount} अन्य काम` : ""} हैं। पूरी सूची नीचे है।` : "आज आपके लिए कोई विशेष कार्यक्रम तय नहीं है। आप चाहें तो अभी कुछ काम तय कर सकते हैं।"
          : planned.length ? `${meetingCount ? `You have ${meetingCount} meeting${meetingCount === 1 ? "" : "s"}` : "You have no meetings scheduled"}${otherCount ? ` and ${otherCount} other item${otherCount === 1 ? "" : "s"} on your schedule` : " on your schedule"} today. I’ve listed everything below.` : "You have no special schedule saved for today. Enjoy a free day, or tell me what you’d like to plan.";
        const welcome = language === "hi-IN" ? `${greetingFor(zone, language)}, ${context.user_name || userName}. मैं ${name} हूँ। ${scheduleSummary}` : `${greetingFor(zone, language)}, ${context.user_name || userName}. I’m ${name}. ${scheduleSummary}`;
        setMessages([{ role: "assistant", content: welcome }]);
        try {
          const spokenKey = `taskflow:assistant-greeting:${context.user_name || userName}:${language}`;
          if (!sessionStorage.getItem(spokenKey) && "speechSynthesis" in window) {
            sessionStorage.setItem(spokenKey, "1");
            speak(welcome, language);
          }
        } catch { /* Keep the on-screen greeting available when browser audio is restricted. */ }
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Could not load today's schedule.");
      } finally { if (alive) setAgendaLoading(false); }
    }
    void load();
    return () => { alive = false; };
  }, [userName, initialAssistantLanguage]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, busy, open]);

  async function refreshAgenda() {
    setAgendaLoading(true);
    try {
      const response = await fetch("/api/backend/assistant/context", { cache: "no-store" });
      const context = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(context.message ?? "Could not refresh today's schedule.");
      setTimezone(context.timezone || "UTC");
      setAssistantName(context.assistant_name || "Kriyabot Assistant");
      setInputLanguage(context.assistant_language || initialAssistantLanguage || "en-IN");
      voiceRef.current = context.assistant_voice || "india_female_warm"; styleRef.current = context.assistant_style || "english"; paceRef.current = Number(context.assistant_voice_pace) || 1;
      setAgenda((context.today_schedule ?? []).filter((item: AgendaItem) => item.phase !== "completed"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not refresh today's schedule."); }
    finally { setAgendaLoading(false); }
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    await respond(question, false);
  }

  /**
   * One sentence in, one answer out — typed or spoken (Siri-style).
   * 1) instant local commands (stop, timers)  2) the server "brain": answers about your own data, actions,
   * instant drafts  3) the AI: chat for questions, parse for requests. Returns what to say and whether to listen again.
   */
  async function respond(text: string, viaVoice: boolean): Promise<{ answer: string; expects: boolean }> {
    const local = localCommand(text);
    if (local?.type === "stop") { stopSpeaking(); return { answer: "", expects: false }; }
    if (local?.type === "cancel_timers") {
      const n = timers.length; setTimers([]);
      const answer = n ? (inputLanguage === "hi-IN" ? "टाइमर बंद कर दिया।" : `Cancelled ${n === 1 ? "the timer" : `${n} timers`}.`) : (inputLanguage === "hi-IN" ? "कोई टाइमर नहीं चल रहा।" : "There’s no timer running.");
      setMessages(m => [...m, { role: "user", content: text }, { role: "assistant", content: answer }]);
      return { answer, expects: false };
    }
    if (local?.type === "timer") {
      setTimers(list => [...list, { id: Date.now(), label: local.label, ends: Date.now() + local.seconds * 1000 }]);
      try { if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission(); } catch { /* ignore */ }
      const answer = inputLanguage === "hi-IN" ? `${local.label} का टाइमर शुरू।` : `${local.label} timer, starting now.`;
      setMessages(m => [...m, { role: "user", content: text }, { role: "assistant", content: answer }]);
      return { answer, expects: false };
    }
    if (/^(undo|wapas lo|wapas le lo|undo that|galti ho gayi|galat ho gaya)$/i.test(text.trim()) && lastUndoRef.current) {
      setMessages(m => [...m, { role: "user", content: text }]);
      const answer = await runUndo(lastUndoRef.current.index);
      return { answer, expects: false };
    }
    // A follow-up to a question I asked (clarification / which one / clash) goes back to the same flow.
    if (pendingVoiceCommandRef.current || pendingClashRef.current) { const answer = await executeVoiceCommand(text); return { answer, expects: !!pendingVoiceCommandRef.current || !!pendingClashRef.current }; }
    let reply: BrainReply | null = null;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/backend/assistant/command", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ text, input_language: inputLanguage, pending: brainPendingRef.current }) });
      reply = r.ok ? await r.json() : null;
      brainPendingRef.current = reply?.pending ?? null;   // remember "which one?" for the next answer
    } catch { reply = null; }
    setBusy(false);
    if (reply?.kind === "answer" || reply?.kind === "undo") {
      const index = messages.length + 1;
      setMessages(m => [...m, { role: "user", content: text }, { role: "assistant", content: reply!.text ?? "", link: reply!.link, items: reply!.items, undo: reply!.undo }]);
      if (reply.undo) lastUndoRef.current = { undo: reply.undo, index };
      if (reply.kind === "undo" && lastUndoRef.current) { const answer = await runUndo(lastUndoRef.current.index); return { answer, expects: false }; }
      if (reply.link?.href.startsWith("/app/tasks") || reply.undo) void refreshAgenda();
      return { answer: reply.text ?? "", expects: !!reply.expects_reply };
    }
    if (reply?.kind === "draft" && reply.draft) { const answer = await executeVoiceCommand(text, reply.draft); return { answer, expects: !!pendingVoiceCommandRef.current || !!pendingClashRef.current }; }
    // The AI: questions get a chat answer, requests become a draft.
    if (reply?.question || (!reply && !isPlannerCommand(text) && /\?$/.test(text.trim()))) { const answer = await sendQuestion(text); return { answer, expects: false }; }
    const answer = await executeVoiceCommand(text);
    return { answer, expects: !!pendingVoiceCommandRef.current || !!pendingClashRef.current };
  }

  async function runUndo(index: number): Promise<string> {
    const target = messages[index]?.undo ?? lastUndoRef.current?.undo;
    if (!target) return "";
    setBusy(true);
    let answer = "";
    try {
      const r = await fetch("/api/backend/assistant/undo", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(target) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message ?? "I couldn’t undo that.");
      answer = d.text ?? "Done — I undid that.";
      setMessages(m => m.map((msg, i) => i === index || msg.undo === target ? { ...msg, undone: true } : msg).concat({ role: "assistant", content: answer }));
      lastUndoRef.current = null; void refreshAgenda();
    } catch (cause) { answer = cause instanceof Error ? cause.message : "I couldn’t undo that."; setMessages(m => [...m, { role: "assistant", content: answer }]); }
    finally { setBusy(false); }
    return answer;
  }

  function stopSpeaking() { stopCloudVoice(); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } setSpeaking(false); }

  // Timers: tick every second while any is running; announce when one finishes.
  useEffect(() => {
    if (!timers.length) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const done = timers.filter(t => t.ends <= now);
      if (done.length) {
        setTimers(list => list.filter(t => t.ends > now));
        done.forEach(t => {
          chime("timer");
          const text = inputLanguage === "hi-IN" ? `${t.label} का टाइमर पूरा हुआ।` : `Your ${t.label} timer is done.`;
          setMessages(m => [...m, { role: "assistant", content: `⏰ ${text}` }]);
          window.setTimeout(() => speak(text), 900);
          try { if ("Notification" in window && Notification.permission === "granted") new Notification("Timer done", { body: text, icon: "/kriyabot-icon.png" }); } catch { /* ignore */ }
        });
      }
      setTick(x => x + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timers, inputLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopVoiceMode() {
    voiceModeRef.current = "off"; setVoiceMode("off"); setListening(false);
    if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
    const r = recognitionRef.current; recognitionRef.current = null;
    try { r?.stop(); } catch { /* already stopped */ }
    microphoneRef.current?.getTracks().forEach(track => track.stop()); microphoneRef.current = null;
  }

  /** Back to "Hey <name>" listening if the person turned that on; otherwise stay quiet. */
  function resumeWake() {
    if (wakeEnabledRef.current) window.setTimeout(() => { if (voiceModeRef.current === "off" && !window.speechSynthesis?.speaking) void startVoiceMode(true); }, 350);
  }

  function closeAssistant() { const keepWake = wakeEnabledRef.current; stopVoiceMode(); stopSpeaking(); setOpen(false); if (keepWake) resumeWake(); }

  function toggleWake() {
    const next = !wakeEnabledRef.current;
    wakeEnabledRef.current = next; setWakeEnabled(next);
    try { localStorage.setItem("kriyabot:wake", next ? "1" : "0"); } catch { /* ignore */ }
    if (next) { void startVoiceMode(true); }
    else if (voiceModeRef.current === "wake") stopVoiceMode();
  }

  // Remember "Hey <name>" across visits: start listening again when the page opens (only if the mic was already allowed).
  useEffect(() => {
    let wanted = false;
    try { wanted = localStorage.getItem("kriyabot:wake") === "1"; } catch { /* ignore */ }
    if (!wanted) return;
    wakeEnabledRef.current = true; setWakeEnabled(true);
    const begin = () => { if (voiceModeRef.current === "off") void startVoiceMode(true, true); };
    try {
      void navigator.permissions?.query({ name: "microphone" as PermissionName }).then(p => { if (p.state === "granted") window.setTimeout(begin, 1200); }).catch(() => undefined);
    } catch { /* permissions API missing */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** What happens after a spoken request: think → answer out loud → listen again (follow-up) or go back to the wake word. */
  async function handleSpoken(command: string) {
    stopVoiceMode();
    setOpen(true);
    setVoiceStage("thinking"); setVoiceText(command);
    const { answer, expects } = await respond(command, true);
    if (!answer) { setVoiceStage("listening"); resumeWake(); return; }
    setVoiceStage("speaking");
    speak(answer, inputLanguage, () => {
      setVoiceStage("listening");
      if (expects) { followUpRef.current = true; void startVoiceMode(false); }   // I asked something: listen for the answer, no wake word needed
      else resumeWake();
    });
  }

  function finishVoiceCommand() {
    const command = voiceBufferRef.current.trim();
    if (command) void handleSpoken(command);
    else { stopVoiceMode(); resumeWake(); }
  }

  async function startVoiceMode(wakeWord = false, quiet = false) {
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition || !navigator.mediaDevices?.getUserMedia) { if (!quiet) setError("Voice needs Chrome or Edge on a computer or Android phone. On iPhone, type your request — or use the 🎙 on the keyboard."); return; }
    stopVoiceMode(); setError(""); setVoiceText(""); voiceBufferRef.current = ""; wakeGreetingRef.current = false;
    if (!wakeWord) { setVoiceStage("listening"); if (!followUpRef.current) chime("wake"); }
    const isFollowUp = followUpRef.current; followUpRef.current = false;
    try {
      microphoneRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recognition = new Recognition(); recognition.lang = inputLanguage; recognition.interimResults = true; recognition.continuous = true;
      recognitionRef.current = recognition;
      const mode = wakeWord ? "wake" : "command";
      voiceModeRef.current = mode; setVoiceMode(mode); setListening(true);
      let heardAnything = false;
      // In a follow-up, give up quietly after 7 s of silence.
      if (isFollowUp) silenceTimerRef.current = window.setTimeout(() => { if (!heardAnything && voiceModeRef.current === "command") { stopVoiceMode(); resumeWake(); } }, 7000);
      recognition.onresult = (event) => {
        let heard = "", finalText = "";
        for (let index = event.resultIndex ?? 0; index < event.results.length; index++) {
          const transcript = event.results[index][0]?.transcript?.trim() ?? "";
          heard += `${transcript} `;
          if (event.results[index][0]?.isFinal) finalText += `${transcript} `;
        }
        heard = heard.trim(); finalText = finalText.trim();
        if (!heard) return;
        heardAnything = true;
        if (voiceModeRef.current === "wake") {
          // React to the name as soon as it is heard (interim results), like "Hey Siri".
          const hit = findWakeWord(heard, assistantName);
          if (!hit) return;
          chime("wake");
          const rest = heard.slice(hit.index + hit.length).replace(/^[:,.\s-]+/, "").trim();
          voiceModeRef.current = "command"; setVoiceMode("command"); setVoiceStage("listening"); setOpen(true);
          voiceBufferRef.current = finalText ? finalText.slice(Math.max(0, findWakeWord(finalText, assistantName)?.index ?? 0) + (findWakeWord(finalText, assistantName)?.length ?? 0)).replace(/^[:,.\s-]+/, "").trim() : "";
          setVoiceText(rest);
          wakeGreetingRef.current = !rest;
          if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
          // "Hey Cutie" alone → wait for the request; "Hey Cutie, aaj ka schedule" → finish after a short pause.
          silenceTimerRef.current = window.setTimeout(() => {
            const command = (voiceBufferRef.current || rest).trim();
            if (command) void handleSpoken(command);
            else { wakeGreetingRef.current = false; stopVoiceMode(); resumeWake(); }   // said the name, then nothing
          }, rest ? 1500 : 7000);
          return;
        }
        // The same breath may still contain "Hey Cutie …": never send the name itself.
        const dropWake = (x: string) => { const hit = findWakeWord(x, assistantName); return hit && hit.index <= 2 ? x.slice(hit.index + hit.length).replace(/^[:,.\s-]+/, "").trim() : x; };
        finalText = dropWake(finalText); heard = dropWake(heard);
        if (heard || finalText) wakeGreetingRef.current = false;
        const pending = `${voiceBufferRef.current} ${finalText ? "" : heard}`.trim();
        setVoiceText(finalText ? `${voiceBufferRef.current} ${finalText}`.trim() : pending);
        if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
        if (finalText) voiceBufferRef.current = `${voiceBufferRef.current} ${finalText}`.trim();
        // Stop when the person pauses (1.4 s after the last words).
        silenceTimerRef.current = window.setTimeout(() => {
          const command = (voiceBufferRef.current || heard).trim();
          if (command && voiceModeRef.current === "command") void handleSpoken(command);
        }, finalText ? 1200 : 2200);
      };
      recognition.onerror = (event) => {
        const code = event?.error ?? "";
        if (["no-speech", "aborted", "network", "audio-capture"].includes(code) && voiceModeRef.current === "wake") return; // onend restarts wake listening
        if (code === "no-speech" && voiceModeRef.current === "command") { stopVoiceMode(); setVoiceText(""); if (!isFollowUp) setError(inputLanguage === "hi-IN" ? "मुझे कुछ सुनाई नहीं दिया। फिर से बोलिए।" : "I didn’t hear anything. Tap 🎙 and try again."); resumeWake(); return; }
        if (code === "aborted") return;
        if (code === "not-allowed" || code === "service-not-allowed") { wakeEnabledRef.current = false; setWakeEnabled(false); try { localStorage.setItem("kriyabot:wake", "0"); } catch { /* ignore */ } setError("Microphone access is blocked. Allow it for this site in your browser settings (🔒 in the address bar)."); stopVoiceMode(); return; }
        if (voiceModeRef.current !== "off") setError(inputLanguage === "hi-IN" ? "आवाज़ साफ़ नहीं आई। माइक्रोफ़ोन देखें और फिर कोशिश करें।" : "I couldn't hear that clearly. Check your microphone and try again.");
        stopVoiceMode(); resumeWake();
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return; // replaced or stopped on purpose
        const modeNow = voiceModeRef.current;
        // Browsers end recognition every ~60 s or after silence: keep the wake word alive.
        if (modeNow === "wake") { window.setTimeout(() => { if (voiceModeRef.current === "wake" && recognitionRef.current === recognition) { try { recognition.start(); } catch { /* still closing */ } } }, 300); return; }
        if (modeNow === "command") {
          const command = voiceBufferRef.current.trim();
          if (command) void handleSpoken(command);
          else if (wakeGreetingRef.current) { try { recognition.start(); } catch { stopVoiceMode(); resumeWake(); } }
        }
      };
      recognition.start();
    } catch {
      stopVoiceMode();
      if (!quiet) setError("Allow microphone access to use voice. You can change the permission in your browser settings.");
    }
  }

  async function sendQuestion(question: string): Promise<string> {
    if (!question) return "";
    const next = [...messages, { role: "user" as const, content: question }];
    setMessages(next); setDraft(""); setBusy(true); setError("");
    try {
      const response = await fetch("/api/backend/assistant/ask", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ message: question, input_language: inputLanguage, history: next.slice(-9, -1).map(({ role, content }) => ({ role, content: content.slice(0, 2000) })) }) });
      const data = await response.json().catch(() => ({ message: response.status === 429 ? "You are asking very quickly. Please wait a few seconds." : "The assistant is not reachable right now. Please try again." }));
      if (!response.ok) throw new Error(data.message ?? "I could not answer that just now.");
      const answer = data.answer ?? "I don't have an answer for that yet.";
      setMessages((current) => [...current, { role: "assistant", content: answer, sources: data.sources ?? [] }]);
      return answer;
    } catch (cause) { const message = cause instanceof Error ? cause.message : "I could not answer that just now."; setMessages(current => [...current, { role: "assistant", content: message }]); return message; }
    finally { setBusy(false); voiceReplyRef.current = false; }
  }

  async function executeVoiceCommand(command: string, readyDraft?: AssistantDraft): Promise<string> {
    let createdUndo: Undo | undefined;
    const conversation = [...messages, { role: "user" as const, content: command }];
    setMessages(conversation); setBusy(true); setError("");
    let answer = "";
    let savedLink: { href: string; label: string } | null = null;
    const clashDraft = pendingClashRef.current;
    if (clashDraft) {
      pendingClashRef.current = null;
      if (/\b(save anyway|yes|ok(ay)?|keep both|haan|ha|theek)\b/i.test(command)) {
        try {
          const response = await fetch("/api/backend/meetings", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ ...clashDraft.body, confirm_conflict: true }) });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.message ?? "I couldn't save that meeting.");
          await refreshAgenda();
          answer = `Saved “${clashDraft.title}” even though it overlaps. I’ll remind you before both.`;
          savedLink = { href: `/app/calendar?date=${data.starts_at ? dayKey(data.starts_at) : dayKey(new Date())}`, label: "Open in calendar" };
        } catch (cause) { answer = cause instanceof Error ? cause.message : "I couldn't save that meeting."; }
        setBusy(false);
        setMessages(current => [...current, { role: "assistant", content: answer, ...(savedLink ? { link: savedLink } : {}) }]);
        return answer;
      }
    }
    try {
      const parseCommand = pendingVoiceCommandRef.current ? `Continue the same request. Original request: ${pendingVoiceCommandRef.current}. The user is answering your clarification: ${command}. Update and return the original task or meeting.` : command;
      let draft: AssistantDraft;
      if (readyDraft) draft = readyDraft;
      else {
        const parsedResponse = await fetch("/api/backend/assistant/parse", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ command: parseCommand, input_language: inputLanguage }) });
        const parsedData = await parsedResponse.json();
        if (!parsedResponse.ok) throw new Error(parsedData.message ?? "I couldn't understand that request.");
        draft = parsedData.draft;
      }
      if (draft.kind === "clarification" || (draft.kind === "finance" ? !(Number(draft.amount) > 0) : !draft.title?.trim())) {
        pendingVoiceCommandRef.current = pendingVoiceCommandRef.current || command;
        answer = draft.clarification || draft.reply || (inputLanguage === "hi-IN" ? "कृपया थोड़ा और विवरण बताइए।" : "I need one more detail before I can save that. Please tell me more.");
      } else if (draft.kind === "finance") {
        const response = await fetch("/api/backend/finance/entries", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ type: draft.finance_type === "income" ? "income" : "expense", amount: Number(draft.amount), entry_date: draft.entry_date, head_id: draft.head_id ?? null, party: draft.party ?? null, payment_method: draft.payment_method ?? null, description: draft.title || draft.description || null, source: "assistant" }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message ?? "I couldn't save that entry.");
        savedLink = { href: `/app/finance?entry=${data.id}`, label: "Open entry" }; if (data.id) createdUndo = { type: "delete_entry", id: data.id };
        pendingVoiceCommandRef.current = "";
        const amountText = `₹${Number(draft.amount).toLocaleString("en-IN")}`;
        answer = inputLanguage === "hi-IN"
          ? `${amountText} का ${draft.finance_type === "income" ? "आय" : "खर्च"} दर्ज कर दिया${data.head ? `, हेड ${data.head.name}` : ""}।`
          : `Recorded ${draft.finance_type === "income" ? "income" : "an expense"} of ${amountText}${data.head ? ` under ${data.head.name}` : draft.suggested_head ? `. Tip: create a “${draft.suggested_head}” head in Finance` : ""}.`;
      } else if (draft.kind === "task") {
        const project = projects.find(item => item.name.toLocaleLowerCase() === (draft.project_name ?? "").toLocaleLowerCase());
        if (draft.project_name && !project) throw new Error(`I couldn't find “${draft.project_name}” in your projects. Open the assistant planner to choose the right project.`);
        const response = await fetch("/api/backend/tasks", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ title: draft.title, description: draft.description, priority: draft.priority ?? "normal", due_at: draft.due_at ? new Date(draft.due_at).toISOString() : null, project_id: project?.id ?? null, reminder_minutes: draft.reminder_minutes ?? null }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message ?? "I couldn't save that task.");
        if (data.id) { savedLink = { href: `/app/tasks?task=${data.id}`, label: "Open task" }; createdUndo = { type: "delete_task", id: data.id }; }
        pendingVoiceCommandRef.current = "";
        await refreshAgenda();
        answer = inputLanguage === "hi-IN" ? `काम “${draft.title}” सेव कर दिया${project ? ` और ${project.name} प्रोजेक्ट में जोड़ दिया` : ""}।` : `Done. I saved “${draft.title}”${project ? ` in ${project.name}` : ""}${draft.due_at ? ` for ${new Intl.DateTimeFormat(undefined, { timeZone: timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(draft.due_at))}` : ""}.`;
      } else {
        const place = draft.saved_place_id ? places.find(item => item.id === draft.saved_place_id) : places.find(item => item.name.toLocaleLowerCase() === (draft.location_label ?? "").toLocaleLowerCase());
        const locationType = draft.location_type ?? "custom";
        const locationLabel = locationType === "office" ? (draft.location_label || "Office") : draft.location_label;
        // A place is optional ("doctor appointment" is fine without one); only an online meeting needs its link.
        const missingLocation = locationType === "saved_place" ? !place : locationType === "online" ? !draft.online_url : false;
        if (!draft.starts_at || !draft.ends_at || missingLocation) {
          pendingVoiceCommandRef.current = pendingVoiceCommandRef.current || command;
          answer = draft.clarification || (inputLanguage === "hi-IN" ? "मीटिंग सेव करने से पहले समय और स्थान बताइए।" : "Please tell me the meeting time and location before I save it.");
        } else {
          const meetingBody = { title: draft.title, description: draft.description, attendee_name: draft.attendee_name, starts_at: draft.starts_at, ends_at: draft.ends_at, timezone, location_type: locationType, location_label: place?.name ?? locationLabel, online_url: draft.online_url, saved_place_id: place?.id ?? null, reminder_minutes: draft.reminder_minutes ?? 60 };
          const response = await fetch("/api/backend/meetings", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(meetingBody) });
          const data = await response.json().catch(() => ({}));
          if (response.status === 409) {
            pendingClashRef.current = { title: draft.title ?? "Meeting", body: meetingBody };
            pendingVoiceCommandRef.current = "";
            answer = `${data.message ?? "That overlaps another meeting."} Say “save anyway” to keep both, or tell me a new time.`;
            setBusy(false);
            setMessages(current => [...current, { role: "assistant", content: answer }]);
            return answer;
          }
          if (!response.ok) throw new Error(data.message ?? "I couldn't save that meeting.");
          savedLink = { href: `/app/calendar?date=${data.starts_at ? dayKey(data.starts_at) : dayKey(new Date())}`, label: "Open in calendar" };
          if (data.id) createdUndo = { type: "delete_meeting", id: data.id };
          pendingVoiceCommandRef.current = "";
          await refreshAgenda();
          answer = inputLanguage === "hi-IN" ? `मीटिंग “${draft.title}” कैलेंडर में सेव कर दी है${place ? `, स्थान ${place.name}` : ""}। रिमाइंडर भी सेट है।` : `Done. I added “${draft.title}”${draft.attendee_name ? ` with ${draft.attendee_name}` : ""} to your calendar${place ? ` at ${place.name}` : locationLabel ? ` (${locationLabel})` : ""}, with a reminder.`;
        }
      }
    } catch (cause) { answer = cause instanceof Error ? cause.message : "I couldn't save that request."; }
    finally { setBusy(false); }
    setMessages(current => { if (createdUndo) lastUndoRef.current = { undo: createdUndo, index: current.length }; return [...current, { role: "assistant", content: answer, ...(savedLink ? { link: savedLink } : {}), ...(createdUndo ? { undo: createdUndo } : {}) }]; });
    return answer;
  }

  function dictate() { if (voiceModeRef.current !== "off") stopVoiceMode(); else void startVoiceMode(false); }

  function speak(text: string, language: "en-IN" | "hi-IN" = inputLanguage, onComplete?: () => void) {
    if (!text) { onComplete?.(); return; }
    // Clear Indian cloud voice first (paid plans / testers); the device voice is the free fallback.
    if (isCloudVoice(String(voiceRef.current))) {
      setSpeaking(true);
      const style: AssistantStyle = language === "hi-IN" || /[\u0900-\u097F]/.test(text) ? "hindi" : styleRef.current;
      void playCloudVoice(text, { voice: String(voiceRef.current), style, pace: paceRef.current }).then(result => {
        if (result.played) { setSpeaking(false); onComplete?.(); }
        else deviceSpeak(text, language, onComplete);
      });
      return;
    }
    deviceSpeak(text, language, onComplete);
  }

  function deviceSpeak(text: string, language: "en-IN" | "hi-IN", onComplete?: () => void) {
    if (!("speechSynthesis" in window) || !text) { setSpeaking(false); onComplete?.(); return; }
    window.speechSynthesis.cancel();
    // Read numbers and symbols the way a person would say them.
    const spoken = text.replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_, n) => `${n} rupees`).replace(/[“”"]/g, "").replace(/\s·\s/g, ", ").replace(/https?:\/\/\S+/g, "");
    const utterance = new SpeechSynthesisUtterance(spoken);
    const voices = window.speechSynthesis.getVoices();
    const selected = resolveAssistantVoice(deviceFallbackFor(String(voiceRef.current)), voices);
    const devanagari = /[\u0900-\u097F]/.test(spoken);
    const hindiVoice = language === "hi-IN" || devanagari ? voices.find((voice) => voice.lang.toLowerCase().replaceAll("_", "-").startsWith("hi")) : undefined;
    utterance.voice = hindiVoice ?? selected.voice ?? null; utterance.lang = hindiVoice || devanagari ? "hi-IN" : selected.lang; utterance.rate = selected.rate * paceRef.current; utterance.pitch = selected.pitch; utterance.volume = 0.95;
    let finished = false;
    const done = () => { if (finished) return; finished = true; setSpeaking(false); onComplete?.(); };
    utterance.onend = done; utterance.onerror = done;
    // Some browsers never fire onend for long text: finish after a generous estimate.
    window.setTimeout(done, Math.min(60000, 2500 + spoken.length * 95));
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  // Quick add (bottom bar, + button) opens the assistant with a command or straight into voice.
  const commandRef = useRef(respond); commandRef.current = respond;
  const voiceStartRef = useRef(startVoiceMode); voiceStartRef.current = startVoiceMode;
  useEffect(() => {
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; voice?: boolean }>).detail ?? {};
      setOpen(true);
      if (detail.text?.trim()) void commandRef.current(detail.text.trim(), false);
      else if (detail.voice) void voiceStartRef.current(false);
    };
    window.addEventListener("kriyabot:assistant", onRequest);
    return () => window.removeEventListener("kriyabot:assistant", onRequest);
  }, []);

  return <div className="assistant-corner">
    <button className={`assistant-corner-trigger ${open ? "assistant-corner-trigger-open" : ""}`} aria-label={`${assistantName} assistant`} aria-expanded={open} onClick={() => { if (open) { closeAssistant(); return; } setOpen(true); void refreshAgenda(); }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8v3M5.6 5.6l2.1 2.1M2.8 12h3M18.2 12h3M16.3 7.7l2.1-2.1"/><path d="M8 14a4 4 0 1 1 8 0c0 2-1 2-1 4H9c0-2-1-2-1-4ZM9.5 21h5"/></svg>
      <span className="assistant-corner-label">{assistantName}</span><i aria-hidden="true" />{wakeEnabled && voiceMode === "wake" && <em className="assistant-wake-dot" title={`Listening for “Hey ${assistantName}”`} />}
    </button>
    {open && portalReady && createPortal(<section className="assistant-corner-panel" aria-label={`${assistantName} chat`}>
      <header className="assistant-corner-header"><span className="assistant-corner-avatar">✦</span><div><b>{assistantName}</b><small>Your personal assistant{agendaLoading ? "" : ` · ${timezone.replace("Asia/Kolkata", "India time").replace("Asia/Calcutta", "India time")}`}</small></div><button className={`assistant-wake-toggle ${wakeEnabled ? "is-on" : ""}`} onClick={toggleWake} aria-pressed={wakeEnabled} title={wakeEnabled ? `Say “Hey ${assistantName}” any time while Kriyabot is open. Click to turn off.` : `Turn on hands-free: say “Hey ${assistantName}” any time`}>{wakeEnabled ? `● Hey ${assistantName}` : `Hey ${assistantName}: off`}</button><button aria-label="Close assistant" onClick={closeAssistant}>×</button></header>
      <div className="assistant-corner-agenda"><b>Today’s schedule</b>{agendaLoading ? <small>Checking your calendar…</small> : agenda.length ? <ul>{agenda.slice(0, 5).map((item) => <li key={item.id}><time className={item.overdue ? "agenda-overdue" : undefined}>{item.overdue ? "Overdue" : friendlyTime(item.start_at, timezone)}</time><span><b>{item.title}</b><small>{item.kind === "meeting" ? "Meeting" : item.detail || "Task"}{item.detail && item.kind === "meeting" ? ` · ${item.detail}` : ""}</small></span></li>)}</ul> : <p>No special schedule saved today. Enjoy your free day, or ask me to plan something.</p>}</div>
      <div className="assistant-corner-messages" aria-live="polite">
        {messages.map((item, index) => <article key={`${item.role}-${index}`} className={`assistant-corner-message assistant-corner-${item.role}`}><p>{item.content}</p>{item.items?.length ? <ul className="assistant-reply-items">{item.items.map(it => <li key={`${it.kind}-${it.id}`} className={it.overdue ? "is-overdue" : ""}>{it.url ? <Link href={it.url}><span>{it.title}</span>{it.time && <small>{it.time}</small>}</Link> : <><span>{it.title}</span>{it.time && <small>{it.time}</small>}</>}</li>)}</ul> : null}{item.link && <Link className="assistant-corner-link" href={item.link.href}>{item.link.label} →</Link>}{item.undo && !item.undone && <button className="assistant-undo" onClick={() => void runUndo(index)}>↶ Undo</button>}{item.undone && <small className="assistant-undone">Undone</small>}{item.sources?.length ? <div className="assistant-corner-sources"><b>Sources</b>{item.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title} ↗</a>)}</div> : null}{item.role === "assistant" && <button className="assistant-read-aloud" onClick={() => speak(item.content)} aria-label="Read this answer aloud">▶ Listen</button>}</article>)}
        {busy && <div className="assistant-corner-thinking"><span/><span/><span/> Searching and thinking…</div>}
        <div ref={chatEnd}/>
      </div>
      {timers.length > 0 && <div className="assistant-timers">{timers.map(t => { const left = Math.max(0, Math.round((t.ends - Date.now()) / 1000)); return <span key={t.id} className="assistant-timer">⏱ {t.label} · {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}<button onClick={() => setTimers(list => list.filter(x => x.id !== t.id))} aria-label={`Cancel ${t.label} timer`}>×</button></span>; })}</div>}
      {error && <p className="assistant-corner-error" role="alert">{error}</p>}
      <form className="assistant-corner-compose" onSubmit={(event) => void send(event)}><textarea aria-label="Ask the assistant" rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} placeholder={inputLanguage === "hi-IN" ? "हिन्दी में पूछें… जैसे “आज का शेड्यूल”" : "Try “aaj ka schedule”, “kal 5 baje doctor appointment”, “5 minute timer”…"}/><div><button type="button" className="assistant-language-toggle" onClick={() => setInputLanguage(language => language === "en-IN" ? "hi-IN" : "en-IN")} aria-label="Change assistant language">{inputLanguage === "hi-IN" ? "हिन्दी" : "EN"}</button><button type="button" className={`assistant-corner-mic ${listening ? "is-listening" : ""}`} onClick={dictate} aria-label={listening ? "Stop voice input" : "Speak a question"}>{listening ? "Stop" : "🎙 Speak"}</button><button type="submit" disabled={!draft.trim() || busy} aria-label="Send question">{busy ? "…" : "↑"}</button></div></form>
      <footer className="assistant-corner-footer"><span>{speaking ? <button className="assistant-stop-speaking" onClick={stopSpeaking}>■ Stop speaking</button> : "Say “help” to hear what I can do"}</span><Link href="/app/assistant" onClick={closeAssistant}>Plan a task or meeting →</Link></footer>
      {(voiceMode === "command" || (voiceStage !== "listening" && voiceMode === "off" && (busy || speaking))) && <div className={`assistant-voice-stage stage-${voiceMode === "command" ? "listening" : voiceStage}`} role="status" aria-live="assertive">
        <button className="assistant-voice-close" onClick={() => { stopVoiceMode(); stopSpeaking(); setVoiceStage("listening"); resumeWake(); }} aria-label="Stop">×</button>
        <div className="assistant-voice-orb" onClick={() => { if (speaking) stopSpeaking(); }}><span>✦</span></div>
        <p className="assistant-voice-name">{assistantName}</p>
        <h2>{voiceMode === "command" ? (wakeGreetingRef.current ? (inputLanguage === "hi-IN" ? `जी, ${firstName(userName)}?` : `Yes, ${firstName(userName)}?`) : (inputLanguage === "hi-IN" ? "सुन रही हूँ…" : "Listening…")) : voiceStage === "thinking" ? (inputLanguage === "hi-IN" ? "सोच रही हूँ…" : "Thinking…") : (inputLanguage === "hi-IN" ? "बोल रही हूँ" : "Speaking")}</h2>
        <p>{voiceText || (inputLanguage === "hi-IN" ? "बोलिए — जैसे “आज का शेड्यूल”" : "Say something like “aaj ka schedule” or “petrol 500 diya UPI se”")}</p>
        {voiceStage === "speaking" && voiceMode === "off" && messages.length > 0 && <p className="assistant-voice-answer">{messages[messages.length - 1].content}</p>}
        <div className="assistant-voice-bars" aria-hidden="true"><i/><i/><i/><i/><i/></div>
        {voiceMode === "command" ? <button className="assistant-voice-stop" onClick={finishVoiceCommand}>Done — send it</button> : <button className="assistant-voice-stop" onClick={() => { stopSpeaking(); setVoiceStage("listening"); resumeWake(); }}>■ Stop</button>}
        <small>Tip: say “stop” or tap the orb to interrupt. Voice uses your browser’s speech service.</small>
      </div>}
    </section>, document.body)}
  </div>;
}
