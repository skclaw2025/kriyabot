"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ChangeEvent } from "react";
import { prepareBillFile, formatINR } from "@/lib/image";

/**
 * One place to add anything: type or say it in plain words ("Lunch 450 UPI", "Meet Rahul Friday 4pm",
 * "Pay rent every 5th"), or pick a tile. Photos of bills are read straight away.
 */
export function QuickAddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [scanning, setScanning] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    setError(""); setScanning("");
    const t = window.setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(t); document.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  function ask(detail: { text?: string; voice?: boolean }) {
    window.dispatchEvent(new CustomEvent("kriyabot:assistant", { detail }));
    setText(""); onClose();
  }
  function submit(event: FormEvent) { event.preventDefault(); if (text.trim()) ask({ text: text.trim() }); }

  async function scan(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(""); setScanning("Reading your bill…");
    try {
      const body = new FormData(); body.append("file", await prepareBillFile(file));
      const response = await fetch("/api/backend/finance/scan", { method: "POST", body });
      const data = await response.json().catch(() => ({})) as { id?: number; amount?: string; type?: string; message?: string; duplicate?: { id: number } };
      if (response.status === 409 && data.duplicate) { onClose(); router.push(`/app/finance?entry=${data.duplicate.id}`); return; }
      if (!response.ok || !data.id) throw new Error(data.message ?? "The bill couldn’t be read. Try a clearer photo.");
      setScanning(`Saved ${data.type === "income" ? "income" : "expense"} of ${formatINR(data.amount)} — opening it…`);
      onClose(); router.push(`/app/finance?entry=${data.id}`);
    } catch (cause) { setScanning(""); setError(cause instanceof Error ? cause.message : "Upload failed. Check your connection."); }
  }

  if (!open) return null;
  const tiles = [
    { label: "Task", hint: "To-do or reminder", href: "/app/tasks?new=1", icon: "✓", tone: "violet" },
    { label: "Meeting", hint: "Say who and when", action: () => { setText("Meeting with "); inputRef.current?.focus(); }, icon: "◷", tone: "orange" },
    { label: "Expense", hint: "Money paid", href: "/app/finance?add=expense", icon: "−", tone: "red" },
    { label: "Income", hint: "Money received", href: "/app/finance?add=income", icon: "+", tone: "green" },
  ];
  return <div className="kb-sheet-layer" role="presentation" onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="kb-sheet" role="dialog" aria-modal="true" aria-labelledby="kb-quick-title">
      <span className="kb-sheet-grip" aria-hidden="true" />
      <header><h2 id="kb-quick-title">Add anything</h2><button className="kb-icon-button" onClick={onClose} aria-label="Close">✕</button></header>
      <form className="kb-quick-input" onSubmit={submit}>
        <input ref={inputRef} value={text} onChange={event => setText(event.target.value)} placeholder="Lunch 450 UPI · Meet Rahul Fri 4pm · Pay rent every 5th" aria-label="Type what to add" />
        <button type="button" className="kb-quick-mic" onClick={() => ask({ voice: true })} aria-label="Speak instead">🎙</button>
        <button className="kb-button kb-button-primary" disabled={!text.trim()}>Add</button>
      </form>
      <p className="kb-hint">Kriyabot works out whether it’s a task, meeting, expense or income. Hindi works too: “कल 5 बजे डॉक्टर”.</p>
      <button className="kb-scan-tile" onClick={() => cameraRef.current?.click()} disabled={!!scanning}>
        <span aria-hidden="true">📷</span><span><b>{scanning || "Scan a bill or receipt"}</b><small>Photo or PDF · amount, date, bill no. and GST filled in for you</small></span>
      </button>
      <input ref={cameraRef} type="file" accept="image/*,application/pdf" capture="environment" hidden onChange={event => void scan(event)} />
      {error && <p className="kb-alert kb-alert-error" role="alert">{error}</p>}
      <div className="kb-quick-tiles">
        {tiles.map(tile => tile.href
          ? <Link key={tile.label} href={tile.href} className={`kb-quick-tile tone-${tile.tone}`} onClick={onClose}><i aria-hidden="true">{tile.icon}</i><b>{tile.label}</b><small>{tile.hint}</small></Link>
          : <button key={tile.label} className={`kb-quick-tile tone-${tile.tone}`} onClick={tile.action}><i aria-hidden="true">{tile.icon}</i><b>{tile.label}</b><small>{tile.hint}</small></button>)}
      </div>
    </section>
  </div>;
}

/** Phone navigation: four destinations and a big + in the middle, within thumb reach. */
export function MobileTabBar({ pathname, onAdd }: { pathname: string; onAdd: () => void }) {
  const items = [
    { href: "/app", label: "Home", d: "M3 11.5 12 4l9 7.5M5.5 10v10h13V10" },
    { href: "/app/tasks", label: "Tasks", d: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" },
    { href: "/app/finance", label: "Money", d: "M3 7h18v12H3zM3 11h18M16 15h2" },
    { href: "/app/calendar", label: "Calendar", d: "M4 6h16v14H4zM8 3v5M16 3v5M4 10h16" },
  ];
  const active = (href: string) => href === "/app" ? pathname === "/app" : pathname.startsWith(href);
  const link = (item: typeof items[number]) => <Link key={item.href} href={item.href} className={active(item.href) ? "is-active" : ""} aria-current={active(item.href) ? "page" : undefined}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={item.d} /></svg><span>{item.label}</span>
  </Link>;
  return <nav className="kb-tabbar" aria-label="Quick navigation">
    {items.slice(0, 2).map(link)}
    <button className="kb-tabbar-add" onClick={onAdd} aria-label="Add task, meeting, expense or scan a bill"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
    {items.slice(2).map(link)}
  </nav>;
}
