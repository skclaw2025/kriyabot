"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { AssistantCorner } from "@/components/AssistantCorner";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { MobileTabBar, QuickAddSheet } from "@/components/QuickAdd";
import { formatDateTime, setActiveTimezone } from "@/lib/datetime";

type Theme = { mode?: "light" | "dark" | "system"; font_family?: string; font_size?: number; colors?: Record<string, string> };
type Props = { user: { onboarded_at?: string | null; plan?: string; name?: string; email?: string; timezone?: string | null; workspace?: { name?: string } | null; role_assignments?: Array<{ role?: { name?: string } }>; preferences?: { theme?: Theme; notify_browser?: boolean; assistant_name?: string; assistant_language?: "en-IN" | "hi-IN"; avatar?: string | null } } };
const primaryLinks = [
  { href: "/app", label: "Home", icon: "overview" },
  { href: "/app/tasks", label: "My tasks", icon: "work" },
  { href: "/app/calendar", label: "Calendar", icon: "calendar" },
  { href: "/app/finance", label: "Finance", icon: "finance" },
  { href: "/app/projects", label: "Projects", icon: "projects" },
  { href: "/app/assistant", label: "AI assistant", icon: "assistant" },
];
const teamLinks = [
  { href: "/app/people", label: "People", icon: "people" },
  { href: "/app/messages", label: "Messages", icon: "messages" },
  { href: "/app/files", label: "Files", icon: "files" },
];
const moreLinks = [
  { href: "/app/account", label: "Plan & privacy", icon: "shield" },
  { href: "/app/trash", label: "Trash", icon: "trash" },
  { href: "/app/profile", label: "Settings", icon: "profile" },
];
const adminLinks = [{ href: "/admin", label: "Users", icon: "people" }, { href: "/admin/ai", label: "AI usage", icon: "assistant" }];

function Icon({ name }: { name: string }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<string, React.ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></>,
    work: <><path d="M8 5h11a2 2 0 0 1 2 2v13H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h1"/><path d="M8 3h8v4H8zM8 12h9M8 16h6"/><path d="m3 11 1.5 1.5L7 10"/></>,
    projects: <><path d="M3 7.5h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7V5a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3"/></>,
    people: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7.5" r="4"/><path d="M17 11a4 4 0 0 0 0-7.8M21 20v-1.5a4 4 0 0 0-3-3.9"/></>,
    messages: <><path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 21 11.5Z"/><path d="M8 11h8M8 14h5"/></>,
    files: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"/><path d="M13 3v7h7M8 14h8M8 17h6"/></>,
    profile: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0M19 5l1 1 2-2"/></>,
    trash: <><path d="M4 7h16M10 11v6M14 11v6"/><path d="m5 7 1 13h12l1-13M9 7V4h6v3"/></>,
    assistant: <><path d="M12 3v3M5.6 5.6l2.1 2.1M3 12h3M18 12h3M16.2 7.7l2.1-2.1"/><path d="M8 14a4 4 0 1 1 8 0c0 2-1 2-1 4h-6c0-2-1-2-1-4ZM9 21h6"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    finance: <><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 14.5h2"/><path d="M6 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    shield: <><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></>,
    moon: <><path d="M20 14.5A8 8 0 0 1 9.5 4 7 7 0 1 0 20 14.5Z"/></>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

export function TaskFlowShell({ children, user }: React.PropsWithChildren<Props>) {
  // Every date in the app is shown in the person's timezone (India time by default).
  setActiveTimezone(user.timezone);
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const closeQuick = useCallback(() => setQuickOpen(false), []);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  // New accounts (and accounts from before consent screens) finish a 1-minute setup first.
  const needsOnboarding = !user.onboarded_at && pathname !== "/app/welcome";
  useEffect(() => { if (needsOnboarding) router.replace("/app/welcome"); }, [needsOnboarding, router]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable]");
      if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "n") { event.preventDefault(); setQuickOpen(true); }
    };
    const onOpen = () => setQuickOpen(true);
    document.addEventListener("keydown", onKey); window.addEventListener("kriyabot:quick-add", onOpen);
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener("kriyabot:quick-add", onOpen); };
  }, []);
  const isSuperAdmin = user.role_assignments?.some(assignment => assignment.role?.name === "super_admin") ?? false;
  const [theme, setTheme] = useState<Theme>(user.preferences?.theme ?? {});
  useEffect(() => {
    const preview = (event: Event) => setTheme((event as CustomEvent<Theme>).detail ?? {});
    window.addEventListener("taskflow:theme-preview", preview);
    return () => window.removeEventListener("taskflow:theme-preview", preview);
  }, []);
  const fontFamilies: Record<string, string> = { system: 'var(--font-inter), "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif', Aptos: '"Aptos", "Segoe UI Variable", "Segoe UI", sans-serif', Tahoma: 'Tahoma, "Segoe UI", sans-serif', Georgia: 'Georgia, serif', Verdana: 'Verdana, sans-serif' };
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(query.matches); sync();
    query.addEventListener("change", sync); return () => query.removeEventListener("change", sync);
  }, []);
  const dark = theme.mode === "dark" || (theme.mode === "system" && systemDark);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#12131a" : "#ffffff"); }, [dark]);
  async function toggleDark() {
    const next: Theme = { ...theme, mode: dark ? "light" : "dark" };
    setTheme(next);
    try { await fetch("/api/backend/me", { method: "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ preferences: { theme: next } }) }); } catch { /* kept for this session */ }
  }
  // Custom colours apply to the light theme; dark mode keeps only the accent so text stays readable.
  const themeStyle = {
    "--tf-accent": theme.colors?.accent ?? "#5b3fd6",
    ...(dark ? {} : {
      "--tf-heading": theme.colors?.heading ?? "#1c1d29",
      "--tf-text": theme.colors?.text ?? "#3f4254",
      "--tf-background": theme.colors?.background ?? "#f6f6f9",
      "--tf-surface": theme.colors?.surface ?? "#ffffff",
    }),
    "--tf-font-family": fontFamilies[theme.font_family ?? "system"] ?? fontFamilies.system,
    "--tf-font-scale": String((theme.font_size ?? 16) / 16),
  } as CSSProperties;
  const workspaceName = user.workspace?.name?.trim() || "My workspace";
  const pageTitle = titleFor(pathname);
  const isActive = (href: string) => href === "/app" || href === "/admin" ? pathname === href : pathname.startsWith(href);
  const navItem = (item: { href: string; label: string; icon: string }) => <Link key={item.href} href={item.href} className={`kb-nav-item ${isActive(item.href) ? "is-active" : ""}`} aria-current={isActive(item.href) ? "page" : undefined}><Icon name={item.icon}/><span>{item.label}</span></Link>;

  if (needsOnboarding) return <div className="kb-app kb-app-blank" data-theme={dark ? "dark" : "light"} style={themeStyle}><div className="kb-boot"><img src="/kriyabot-logo.png" alt="Kriyabot" /><span className="kb-spinner" /></div></div>;
  if (pathname === "/app/welcome") return <div className="kb-app kb-app-blank" data-theme={dark ? "dark" : "light"} style={themeStyle}>{children}</div>;

  return <div className="kb-app" data-theme={dark ? "dark" : "light"} style={themeStyle}>
    {mobileOpen && <button className="kb-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`kb-sidebar ${mobileOpen ? "is-open" : ""}`} aria-label="Main navigation">
      <Link className="kb-brand" href="/app" aria-label="Kriyabot home"><img src="/kriyabot-logo.png" alt="Kriyabot" /></Link>
      <button className="kb-new-button" onClick={() => setQuickOpen(true)}><Icon name="plus"/> Add anything <kbd>N</kbd></button>
      <div className="kb-sidebar-scroll">
        <nav className="kb-nav">{primaryLinks.map(navItem)}</nav>
        <p className="kb-nav-heading">Team</p>
        <nav className="kb-nav">{teamLinks.map(navItem)}</nav>
        {isSuperAdmin && <><p className="kb-nav-heading">Super Admin</p><nav className="kb-nav">{adminLinks.map(navItem)}</nav></>}
        <p className="kb-nav-heading">More</p>
        <nav className="kb-nav">{moreLinks.map(navItem)}</nav>
      </div>
      <Link href="/app/profile" className="kb-sidebar-user">
        <ProfileAvatar value={user.preferences?.avatar} name={user.name} className="kb-sidebar-avatar" />
        <span><b>{user.name ?? "Your account"}</b><small title={user.email ?? workspaceName}>{user.email ?? workspaceName}</small></span>
      </Link>
    </aside>
    <div className="kb-main">
      <header className="kb-topbar">
        <button className="kb-menu-button" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Icon name="menu"/></button>
        <h2 className="kb-topbar-title">{pageTitle}</h2>
        <GlobalSearch />
        <div className="kb-topbar-actions">
          <button className="kb-theme-toggle" onClick={() => void toggleDark()} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}><Icon name={dark ? "sun" : "moon"}/></button>
          <AssistantCorner userName={user.name ?? "there"} initialAssistantName={user.preferences?.assistant_name} initialAssistantLanguage={user.preferences?.assistant_language}/>
          <NotificationBell enabled={!!user.preferences?.notify_browser}/>
          <AccountMenu name={user.name} email={user.email} avatar={user.preferences?.avatar}/>
        </div>
      </header>
      <main className="kb-content">{children}</main>
      <InstallHint />
    </div>
    <MobileTabBar pathname={pathname} onAdd={() => setQuickOpen(true)} />
    <QuickAddSheet open={quickOpen} onClose={closeQuick} />
  </div>;
}

/** Offer "Install app" on phones once (PWA), so Kriyabot opens full-screen from the home screen. */
function InstallHint() {
  type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
  const [promptEvent, setPromptEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    let dismissed = false;
    try { dismissed = localStorage.getItem("kriyabot:install-dismissed") === "1"; } catch { /* ignore */ }
    const onPrompt = (event: Event) => { event.preventDefault(); if (!dismissed) setPromptEvent(event as InstallEvent); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  if (!promptEvent) return null;
  const dismiss = () => { try { localStorage.setItem("kriyabot:install-dismissed", "1"); } catch { /* ignore */ } setPromptEvent(null); };
  return <div className="kb-install" role="status"><img src="/kriyabot-icon.png" alt="" /><span><b>Install Kriyabot</b><small>Open it from your home screen like an app.</small></span>
    <button className="kb-button kb-button-primary kb-button-sm" onClick={() => { void promptEvent.prompt(); void promptEvent.userChoice.finally(dismiss); }}>Install</button>
    <button className="kb-icon-button" onClick={dismiss} aria-label="Not now">✕</button></div>;
}

function titleFor(pathname: string) {
  if (pathname === "/app") return "Home";
  if (pathname.startsWith("/app/profile")) return "Profile & settings";
  if (pathname.startsWith("/app/account")) return "Plan & privacy";
  if (pathname.startsWith("/admin/ai")) return "AI usage";
  if (pathname.startsWith("/admin")) return "Users";
  return [...primaryLinks, ...teamLinks, ...moreLinks].find(item => item.href !== "/app" && pathname.startsWith(item.href))?.label ?? "Kriyabot";
}

/** Ctrl+K search across tasks, projects and people — every result opens the exact item. */
function GlobalSearch() {
  type Result = { kind: "Task" | "Project" | "Person"; id: number; title: string; meta: string; href: string };
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState<Result[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const loadIndex = useCallback(async () => {
    if (index) return;
    try {
      const [t, p, m] = await Promise.all(["/api/backend/tasks", "/api/backend/projects", "/api/backend/workspace/members"].map(url => fetch(url, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null)));
      const tasks = (t?.data ?? []) as Array<{ id: number; title: string; status: string; due_at?: string | null; project?: { name: string } | null }>;
      const projects = (p?.data ?? []) as Array<{ id: number; name: string; status: string }>;
      const people = (Array.isArray(m) ? m : []) as Array<{ id: number; name: string; email?: string }>;
      setIndex([
        ...tasks.map(task => ({ kind: "Task" as const, id: task.id, title: task.title, meta: `${task.project?.name ?? "Personal"} · ${task.due_at ? formatDateTime(task.due_at) : "No due date"}`, href: `/app/tasks?task=${task.id}` })),
        ...projects.map(project => ({ kind: "Project" as const, id: project.id, title: project.name, meta: project.status.replaceAll("_", " "), href: `/app/projects/${project.id}` })),
        ...people.map(person => ({ kind: "Person" as const, id: person.id, title: person.name, meta: person.email ?? "Workspace member", href: `/app/people?q=${encodeURIComponent(person.name)}` })),
      ]);
    } catch { setIndex([]); }
  }, [index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); inputRef.current?.focus(); setOpen(true); void loadIndex(); }
    };
    const onPointer = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey); document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer); };
  }, [loadIndex]);

  const q = query.trim().toLowerCase();
  const results = q && index ? index.filter(item => item.title.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q)).slice(0, 8) : [];
  const go = (item: Result) => { setOpen(false); setQuery(""); inputRef.current?.blur(); router.push(item.href); };

  return <div className="kb-search" ref={rootRef}>
    <Icon name="search"/>
    <input ref={inputRef} value={query} placeholder="Search tasks, projects, people…" aria-label="Search Kriyabot"
      onFocus={() => { setOpen(true); void loadIndex(); }}
      onChange={event => { setQuery(event.target.value); setCursor(0); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === "ArrowDown") { event.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
        if (event.key === "Enter" && results[cursor]) go(results[cursor]);
        if (event.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
      }} />
    <kbd>Ctrl K</kbd>
    {open && q && <div className="kb-search-results" role="listbox">
      {!index ? <p>Searching…</p> : results.length ? results.map((item, i) => <button key={`${item.kind}-${item.id}`} role="option" aria-selected={i === cursor} className={i === cursor ? "is-active" : ""} onMouseEnter={() => setCursor(i)} onClick={() => go(item)}>
        <span className={`kb-search-kind kind-${item.kind.toLowerCase()}`}>{item.kind}</span><span><b>{item.title}</b><small>{item.meta}</small></span>
      </button>) : <p>No matches for “{query}”.</p>}
    </div>}
  </div>;
}

function NotificationBell({enabled}:{enabled:boolean}) {
  type Item={id:number;title:string;body:string;data?:{url?:string;item_id?:number};read_at?:string|null};
  const [items,setItems]=useState<Item[]>([]),[open,setOpen]=useState(false),[portalReady,setPortalReady]=useState(false),[browserEnabled,setBrowserEnabled]=useState(enabled),[pushSubscribed,setPushSubscribed]=useState(false),[pushStatus,setPushStatus]=useState("");
  const known=useRef(new Set<number>()),initialized=useRef(false),popoverRef=useRef<HTMLDivElement>(null),popoverPanelRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{setPortalReady(true)},[]);
  useEffect(()=>{if(!open)return;const closeOutside=(event:PointerEvent)=>{const target=event.target as Node;if(!popoverRef.current?.contains(target)&&!popoverPanelRef.current?.contains(target))setOpen(false)};const closeEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false)};document.addEventListener('pointerdown',closeOutside);document.addEventListener('keydown',closeEscape);return()=>{document.removeEventListener('pointerdown',closeOutside);document.removeEventListener('keydown',closeEscape)}},[open]);
  const subscribeForPush=useCallback(async():Promise<boolean>=>{
    if(!('serviceWorker'in navigator)||!('Notification'in window))return false;
    try{
      const registration=await navigator.serviceWorker.register('/sw.js');
      if(!registration.pushManager)return false;
      const keyResponse=await fetch('/api/backend/notifications/push/key',{cache:'no-store'});const keyData=await keyResponse.json();
      if(!keyResponse.ok||!keyData.configured||!keyData.public_key)return false;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeVapidKey(keyData.public_key)});
      const response=await fetch('/api/backend/notifications/push/subscriptions',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(subscription.toJSON())});
      if(!response.ok)throw new Error('Your device could not be registered for background alerts.');
      setPushSubscribed(true);return true;
    }catch(error){setPushStatus(error instanceof Error?error.message:'Background alerts could not be enabled.');return false;}
  },[]);
  useEffect(()=>{setBrowserEnabled(enabled);if(enabled&&'Notification'in window&&Notification.permission==='granted')void subscribeForPush().then(ok=>{if(!ok)setPushStatus('Background push is not configured yet. Alerts will appear while Kriyabot is open.');});},[enabled,subscribeForPush]);
  const refreshRef=useRef<()=>Promise<void>>(async()=>{});
  useEffect(()=>{let active=true;const refresh=async()=>{try{const response=await fetch('/api/backend/notifications',{cache:'no-store'});if(!response.ok)return;const data=await response.json();const next=Array.isArray(data)?data as Item[]:[];if(initialized.current&&browserEnabled&&!pushSubscribed&&'Notification'in window&&Notification.permission==='granted')for(const item of next){if(!known.current.has(item.id)&&!item.read_at){const registration=await navigator.serviceWorker?.getRegistration();if(registration)await registration.showNotification(item.title,{body:item.body,tag:`taskflow-${item.id}`,data:{url:item.data?.url??'/app'}});else new Notification(item.title,{body:item.body});}}known.current=new Set(next.map(item=>item.id));initialized.current=true;if(active)setItems(next);}catch{}};refreshRef.current=refresh;void refresh();const timer=window.setInterval(refresh,30000);const onFocus=()=>{if(document.visibilityState==='visible')void refresh();};document.addEventListener('visibilitychange',onFocus);window.addEventListener('kriyabot:data-changed',refresh);return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',onFocus);window.removeEventListener('kriyabot:data-changed',refresh)}},[browserEnabled,pushSubscribed]);
  useEffect(()=>{if(open)void refreshRef.current();},[open]);
  async function markAllRead(){setItems(current=>current.map(item=>({...item,read_at:item.read_at??new Date().toISOString()})));try{await fetch('/api/backend/notifications/read-all',{method:'POST',headers:{Accept:'application/json'}});}catch{}}
  async function removeItem(id:number){setItems(current=>current.filter(item=>item.id!==id));try{await fetch(`/api/backend/notifications/${id}`,{method:'DELETE',headers:{Accept:'application/json'}});}catch{}}
  async function clearAll(){setItems([]);try{await fetch('/api/backend/notifications',{method:'DELETE',headers:{Accept:'application/json'}});}catch{}}
  async function enableBrowserAlerts(){
    if(!('Notification'in window)){setPushStatus('This browser does not support system notifications.');return;}
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted'){setPushStatus('Allow notifications for Kriyabot in your browser settings, then try again.');return;}
    setBrowserEnabled(true);
    const response=await fetch('/api/backend/me',{method:'PATCH',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({preferences:{notify_browser:true}})});
    if(!response.ok){setBrowserEnabled(false);setPushStatus('The browser allowed notifications, but Kriyabot could not save your preference.');return;}
    const subscribed=await subscribeForPush();
    setPushStatus(subscribed?'Background alerts are enabled on this device.':"On-screen alerts are enabled while Kriyabot is open. Background delivery needs HTTPS and server push keys.");
  }
  async function disableBrowserAlerts(){
    try{const registration=await navigator.serviceWorker?.getRegistration();const subscription=await registration?.pushManager.getSubscription();if(subscription){await fetch('/api/backend/notifications/push/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:subscription.endpoint})});await subscription.unsubscribe();}}catch{}
    const response=await fetch('/api/backend/me',{method:'PATCH',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({preferences:{notify_browser:false}})});
    if(response.ok){setBrowserEnabled(false);setPushSubscribed(false);setPushStatus('Browser alerts are off.');}
  }
  const unread=items.filter(item=>!item.read_at).length;
  const alertAction=()=>browserEnabled&&pushSubscribed?disableBrowserAlerts():enableBrowserAlerts();
  const alertLabel=!browserEnabled?'Enable alerts':pushSubscribed?'Turn alerts off':'Set up this device';
  return <div className="notification-bell-wrap" ref={popoverRef}><button className={`notification-bell ${unread?'notification-bell-unread':'notification-bell-clear'}`} aria-label={unread?`${unread} unread notifications`:'No unread notifications'} aria-expanded={open} onClick={()=>setOpen(value=>!value)}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>{unread>0&&<i>{unread>9?'9+':unread}</i>}</button>{open&&portalReady&&createPortal(<div ref={popoverPanelRef} className="notification-popover" role="dialog" aria-label="Reminders and alerts"><header><b>Reminders & alerts</b><span className="kb-notif-head-actions">{unread>0&&<button onClick={()=>void markAllRead()}>Mark all read</button>}<button onClick={alertAction}>{alertLabel}</button></span></header>{pushStatus&&<p className="notification-status">{pushStatus}</p>}{items.length?<>{items.slice(0,12).map(item=><div key={item.id} className={`kb-notif-row ${!item.read_at?'notification-unread':''}`}><a href={item.data?.url==='/app/tasks'&&item.data?.item_id?`/app/tasks?task=${item.data.item_id}`:item.data?.url??'/app'} onClick={()=>{void fetch(`/api/backend/notifications/${item.id}/read`,{method:'POST'});setItems(old=>old.map(row=>row.id===item.id?{...row,read_at:new Date().toISOString()}:row));setOpen(false)}}><b>{item.title}</b><span>{item.body}</span></a><button className="kb-notif-remove" aria-label={`Remove “${item.title}”`} title="Remove" onClick={()=>void removeItem(item.id)}>×</button></div>)}<footer className="kb-notif-foot"><button onClick={()=>void clearAll()}>Clear all</button></footer></>:<p>You’re all caught up. Upcoming task deadlines and meeting alerts will appear here.</p>}</div>,document.body)}</div>
}

function decodeVapidKey(value:string):ArrayBuffer{const padding='='.repeat((4-value.length%4)%4);const base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/');const raw=window.atob(base64);const bytes=Uint8Array.from(raw,character=>character.charCodeAt(0));return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;}
