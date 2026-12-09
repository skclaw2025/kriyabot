import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";

/**
 * Frame for the Super Admin area.
 * Desktop: dark sidebar + content. Phone: a slim top bar (logo, back to app, account) and full-width content.
 */
export function AdminChrome({ user, children }: { user: { name?: string; email?: string; preferences?: { avatar?: string | null } }; children: ReactNode }) {
  return <div className="kb-admin-shell">
    <aside className="kb-admin-side">
      <Link className="kb-admin-brand" href="/app"><img src="/kriyabot-logo.png" alt="Kriyabot" /><small>SUPER ADMIN</small></Link>
      <p className="kb-admin-side-label">ACCESS CONTROL</p>
      <nav className="kb-admin-side-nav"><Link href="/admin" className="is-active"><span aria-hidden="true">♧</span><span>Users<small>Accounts, approvals & access</small></span></Link></nav>
      <Link className="kb-admin-side-back" href="/app"><span aria-hidden="true">←</span><span>Back to Kriyabot<small>Open the workspace screens</small></span></Link>
      <div className="kb-admin-side-note"><b>Protected area</b><small>Only Super Admins can manage accounts. Every action is logged.</small></div>
    </aside>
    <div className="kb-admin-body">
      <header className="kb-admin-topbar">
        <Link className="kb-admin-topbar-brand" href="/app"><img src="/kriyabot-logo.png" alt="Kriyabot" /><span>Super Admin</span></Link>
        <span className="kb-admin-topbar-title">Super Admin workspace</span>
        <Link className="kb-admin-topbar-back" href="/app">← App</Link>
        <AccountMenu name={user.name} email={user.email} avatar={user.preferences?.avatar} />
      </header>
      <main className="kb-admin-content">{children}</main>
    </div>
  </div>;
}
