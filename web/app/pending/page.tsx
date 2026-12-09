import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthKit";

export default function PendingPage() {
  return <AuthShell title="Almost there" subtitle="Your e-mail is verified. Your account is waiting for approval." footer={<Link href="/login">Back to sign in</Link>}>
    <div className="kb-auth-state">
      <span aria-hidden="true">⏳</span>
      <p>We review new accounts quickly. You’ll get an e-mail as soon as yours is approved — then just sign in.</p>
    </div>
  </AuthShell>;
}
