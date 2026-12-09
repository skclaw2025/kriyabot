"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", icon: "♧", label: "Users", hint: "Accounts, approvals & access" },
  { href: "/admin/ai", icon: "✦", label: "AI usage", hint: "Who can use AI, limits & cost" },
];

/** Sidebar links (desktop) and a tab strip (phone) for the Super Admin area. */
export function AdminNav({ variant }: { variant: "side" | "tabs" }) {
  const path = usePathname();
  const active = (href: string) => href === "/admin" ? path === "/admin" : path.startsWith(href);
  if (variant === "tabs") return <nav className="kb-admin-tabs" aria-label="Super Admin sections">{ITEMS.map(i => <Link key={i.href} href={i.href} className={active(i.href) ? "is-active" : ""} aria-current={active(i.href) ? "page" : undefined}>{i.icon} {i.label}</Link>)}</nav>;
  return <nav className="kb-admin-side-nav">{ITEMS.map(i => <Link key={i.href} href={i.href} className={active(i.href) ? "is-active" : ""} aria-current={active(i.href) ? "page" : undefined}><span aria-hidden="true">{i.icon}</span><span>{i.label}<small>{i.hint}</small></span></Link>)}</nav>;
}
